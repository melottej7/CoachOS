import {
  ASSISTANT_CHANGE_LABELS, parseWith, shorter, todayIn,
  type AssistantChangeAction, type Block, type References, type Sport, type WeekSession, type WorkoutInput,
} from '@coachos/domain';
import { z } from 'zod';
import { commandAs, readAs, type Tx } from '../db/client';
import { conflict, invalid, notVisible } from '../errors';
import type { AssistantScope } from '../ai/assistant-tools';
import { readAthleteReferences } from './athlete-references';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { insertRevision, publishInTx, requireAssignedCoach } from './workouts';

/**
 * Décision 2026-12-08-assistant-qui-agit · L’assistant propose (« décale… », « allège… », « retire… ») ; le serveur relit
 * chaque séance et calcule l’avant et l’après ; le coach valide d’un geste. Appliqué : nouvelles révisions, séances déjà
 * publiées republiées, écrit au journal de l’IA (annulable 7 jours). Une séance faite, passée ou annulée ne change pas.
 */

/** Ce qui est gardé au journal de la demande (identifiants, jamais de nom). */
export interface ResolvedChange {
  athleteId: string; workoutId: string; revision: number; action: AssistantChangeAction; title: string;
  before: { date: string; seconds: number }; after: { date: string; seconds: number } | null;
  date: string | null; pct: number | null;
}

type Row = {
  id: string; athlete_id: string; working_revision: number; published_revision: number | null; local_date: string; sort_order: number; time_zone: string;
  sport_code: Sport; title: string; instructions: string | null; duration_seconds: number | null; distance_m: number | null; intervals: Block[] | null; canceled: boolean; done: boolean;
};

async function rowsOf(tx: Tx, wid: string, ids: string[], lock = false): Promise<Row[]> {
  const r = await tx.query<Row>(
    `select w.id, w.athlete_id, w.working_revision, w.published_revision, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sort_order, r.time_zone,
            r.sport_code, r.title, r.instructions, r.duration_seconds, r.distance_m, r.intervals, r.canceled,
            exists (select 1 from public.workout_results res where res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id) as done
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
      where w.workspace_id = $1 and w.id = any($2::uuid[])${lock ? ' for update of w' : ''}`,
    [wid, ids],
  );
  return r.rows;
}

const asSession = (x: Row): WeekSession => ({
  id: x.id, revision: x.working_revision, localDate: x.local_date, title: x.title, sport: x.sport_code,
  blocks: Array.isArray(x.intervals) ? x.intervals : [], durationSeconds: x.duration_seconds, locked: false,
});

function compute(x: Row, c: { action: AssistantChangeAction; date: string | null; pct: number | null }, refs: References) {
  const s = asSession(x);
  const before = { date: x.local_date, seconds: shorter(s, 1, refs).seconds };
  if (c.action === 'retirer') return { before, after: null, scaled: null };
  if (c.action === 'decaler') return { before, after: { date: c.date!, seconds: before.seconds }, scaled: null };
  const scaled = shorter(s, 1 - (c.pct ?? 0) / 100, refs);
  return { before, after: { date: x.local_date, seconds: scaled.seconds }, scaled };
}

/** Relit les séances proposées par l’assistant (droits du coach) : seules les séances ouvertes restent. */
export async function resolveChanges(scope: AssistantScope): Promise<ResolvedChange[]> {
  const wanted = scope.drafts.changes.map((c) => ({ c, hit: scope.seances.get(c.seance) })).filter((x) => x.hit);
  if (!wanted.length) return [];
  const today = todayIn(scope.timeZone);
  const rows = await readAs(scope.actorId, (tx) => rowsOf(tx, scope.workspaceId, wanted.map((x) => x.hit!.workoutId)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: ResolvedChange[] = [];
  const refsBy = new Map<string, References>();
  for (const { c, hit } of wanted) {
    const x = byId.get(hit!.workoutId);
    if (!x || x.canceled || x.done || x.local_date < today) continue;
    if (c.action === 'decaler' && (c.date! < today || c.date === x.local_date)) continue;
    if (!refsBy.has(x.athlete_id)) refsBy.set(x.athlete_id, await readAthleteReferences(scope.actorId, scope.workspaceId, x.athlete_id));
    const { before, after } = compute(x, c, refsBy.get(x.athlete_id)!);
    out.push({ athleteId: x.athlete_id, workoutId: x.id, revision: x.working_revision, action: c.action, title: x.title, before, after, date: c.date, pct: c.pct });
  }
  return out;
}

const applySchema = z.object({ suggestionId: z.uuid(), workoutIds: z.array(z.uuid()).min(1).max(10) }).strict();

/** applyAssistantChanges · C : applique les changements proposés et choisis, tels que vus (409 si une séance a changé). */
export async function applyAssistantChanges(meta: { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(applySchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as z.output<typeof applySchema>;
  const wid = meta.workspaceId;
  const proposed = await commandAs(meta.actorId, async (tx) => (await tx.query<{ state: string; output: { changes?: ResolvedChange[] } }>(
    `select state, output from public.ai_suggestions where workspace_id = $1 and id = $2 and module = 'summary' and coach_id = auth.uid()`, [wid, v.suggestionId])).rows[0]);
  if (!proposed) throw notVisible();
  const chosen = (proposed.output.changes ?? []).filter((c) => v.workoutIds.includes(c.workoutId));
  if (chosen.length !== new Set(v.workoutIds).size) throw invalid([{ path: 'workoutIds', rule: 'Changement non proposé par l’assistant' }]);
  const refs = new Map<string, References>();
  for (const c of chosen) if (!refs.has(c.athleteId)) refs.set(c.athleteId, await readAthleteReferences(meta.actorId, wid, c.athleteId));
  return commandAs(meta.actorId, async (tx) => {
    for (const aid of refs.keys()) await requireAssignedCoach(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.assistant.apply', key: meta.idempotencyKey, body: v }, async () => {
      if (proposed.state === 'accepted') throw conflict('Ces changements sont déjà appliqués.');
      const rows = new Map((await rowsOf(tx, wid, chosen.map((c) => c.workoutId), true)).map((r) => [r.id, r]));
      const applied: { athleteId: string; workoutId: string; before: number; after: number }[] = [];
      const republish = new Map<string, { id: string; revision: number }[]>();
      for (const c of chosen) {
        const x = rows.get(c.workoutId);
        if (!x || x.working_revision !== c.revision || x.done || x.canceled) throw conflict(`« ${x?.title ?? c.title} » a changé depuis la proposition : rien n’a été modifié. Redemande à l’assistant.`);
        const n = x.working_revision + 1;
        const base: WorkoutInput = { localDate: x.local_date, timeZone: x.time_zone, sortOrder: x.sort_order, sport: x.sport_code, title: x.title, instructions: x.instructions || null,
          durationSeconds: x.duration_seconds, distanceM: x.distance_m, intervals: (Array.isArray(x.intervals) ? x.intervals : []) as WorkoutInput['intervals'] };
        const { scaled } = compute(x, c, refs.get(c.athleteId)!);
        if (c.action === 'retirer') await insertRevision(tx, wid, c.athleteId, x.id, n, base, 'Retirée : demandé à l’assistant');
        else if (c.action === 'decaler') await insertRevision(tx, wid, c.athleteId, x.id, n, { ...base, localDate: c.date! });
        else await insertRevision(tx, wid, c.athleteId, x.id, n, { ...base, durationSeconds: scaled!.durationSeconds, distanceM: null, intervals: scaled!.blocks as WorkoutInput['intervals'] });
        await tx.query('update public.workouts set working_revision = $4 where workspace_id = $1 and athlete_id = $2 and id = $3', [wid, c.athleteId, x.id, n]);
        applied.push({ athleteId: c.athleteId, workoutId: x.id, before: x.working_revision, after: n });
        if (x.published_revision === x.working_revision) republish.set(c.athleteId, [...(republish.get(c.athleteId) ?? []), { id: x.id, revision: n }]);
      }
      let republished = 0;
      for (const [aid, list] of republish) republished += await publishInTx(tx, { workspaceId: wid, athleteId: aid, actorId: meta.actorId, requestId: meta.requestId }, list);
      const label = [...new Set(chosen.map((c) => ASSISTANT_CHANGE_LABELS[c.action]))].join(', ');
      await tx.query(
        `update public.ai_suggestions set state = 'accepted', revision = revision + 1,
                output = output || jsonb_build_object('kind', 'assistant', 'label', $3::text, 'applied', $4::jsonb)
          where workspace_id = $1 and id = $2`,
        [wid, v.suggestionId, `Demandé à l’assistant : ${label.toLowerCase()}`, JSON.stringify(applied)],
      );
      await audit(tx, wid, meta.actorId, 'ai.assistant.apply', v.suggestionId, meta.requestId);
      return { status: 200, body: { updated: applied.length, republished } };
    });
  });
}
