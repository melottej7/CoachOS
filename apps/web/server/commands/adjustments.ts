import { createHash } from 'node:crypto';
import {
  addDays, adjustmentChanges, DEFAULT_AUTONOMY, adjustTriggers, levelOf, parseWith, todayIn, triggerKey, triggerText, weekStart,
  type AdjustTrigger, type AutonomyLevel, type Block, type References, type Sport, type WeekSession, type WorkoutInput,
} from '@coachos/domain';
import { z } from 'zod';
import { commandAs, readAs, type Tx } from '../db/client';
import { conflict, invalid } from '../errors';
import { portfolio } from '../repo/portfolio';
import { readAthleteReferences } from './athlete-references';
import { activeIn } from './coach-method';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { insertRevision, publishInTx, requireAssignedCoach } from './workouts';

/**
 * Décision 2026-12-08-ajustements-et-regles · Ajustements après retour, selon les règles d’autonomie du coach (Ma méthode).
 * Rien ne bouge seul : « me le signaler » ajoute une ligne à « À décider » ; « me le préparer » calcule l’ajustement, que
 * le coach applique d’un geste (journal de l’IA, annulable 7 jours) ou ignore. Publier ce qui était publié reste son geste.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

export interface AdjustmentChangeView { id: string; revision: number; localDate: string; title: string; beforeSeconds: number; afterSeconds: number | null }
export interface PendingAdjustment {
  athleteId: string; name: string; key: string; level: Exclude<AutonomyLevel, 'off'>; text: string;
  changes: AdjustmentChangeView[];
}

type Row = {
  id: string; working_revision: number; published_revision: number | null; local_date: string; sort_order: number; time_zone: string; sport_code: Sport; title: string;
  instructions: string | null; duration_seconds: number | null; distance_m: number | null; intervals: Block[] | null; canceled: boolean; done: boolean;
};

async function windowRows(tx: Tx, wid: string, aid: string, from: string, to: string): Promise<Row[]> {
  const r = await tx.query<Row>(
    `select w.id, w.working_revision, w.published_revision, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sort_order, r.time_zone, r.sport_code, r.title,
            r.instructions, r.duration_seconds, r.distance_m, r.intervals, r.canceled,
            exists (select 1 from public.workout_results res where res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id) as done
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
      where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date between $3::date and $4::date
      order by r.local_date, r.sort_order, w.created_at`,
    [wid, aid, from, to],
  );
  return r.rows;
}

const toSessions = (rows: Row[], today: string): WeekSession[] => rows.map((x) => ({
  id: x.id, revision: x.working_revision, localDate: x.local_date, title: x.title, sport: x.sport_code,
  blocks: Array.isArray(x.intervals) ? x.intervals : [], durationSeconds: x.duration_seconds,
  locked: x.canceled || x.done || x.local_date < today,
}));

/** Fenêtre lue pour un déclencheur : jusqu’à 7 jours devant (règle « retour dur ») ou la fin de la semaine. */
const windowOf = (t: AdjustTrigger, today: string) => [today, t.kind === 'hard' ? addDays(today, 7) : addDays(t.monday, 6)] as const;

async function changesFor(tx: Tx, wid: string, aid: string, t: AdjustTrigger, autonomy: Parameters<typeof adjustmentChanges>[1], today: string, refs: References) {
  const [from, to] = windowOf(t, today);
  const rows = await windowRows(tx, wid, aid, from, to);
  return { rows, changes: adjustmentChanges(t, autonomy, toSessions(rows, today), today, refs) };
}

/** Les ajustements en attente pour le coach connecté (ses règles, ses élèves actifs) ; vide si tout est éteint. */
export async function pendingAdjustments(userId: string, wid: string, tz: string, only?: string): Promise<PendingAdjustment[]> {
  const today = todayIn(tz);
  const monday = weekStart(today);
  const autonomy = (await readAs(userId, (tx) => activeIn(tx, wid))).method.autonomy ?? DEFAULT_AUTONOMY;
  if (autonomy.hard.level === 'off' && autonomy.missed.level === 'off') return [];
  const { roster } = await portfolio(userId, wid, tz);
  const active = roster.filter((a) => a.state === 'active' && (!only || a.id === only));
  if (!active.length) return [];
  const facts = await readAs(userId, async (tx) => {
    const hard = await tx.query<{ athlete_id: string; result_id: string; local_date: string; title: string; rpe: number }>(
      `select res.athlete_id, res.id as result_id, to_char(rv.local_date, 'YYYY-MM-DD') as local_date, rv.title, f.rpe
         from public.workout_results res
         join public.feedbacks f on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
         join public.workout_revisions rv on rv.workspace_id = res.workspace_id and rv.athlete_id = res.athlete_id and rv.workout_id = res.workout_id and rv.number = res.workout_revision
        where res.workspace_id = $1 and res.athlete_id = any($2::uuid[]) and res.state in ('completed','partial') and f.rpe >= 7
          and rv.local_date between $3::date and $4::date`,
      [wid, active.map((a) => a.id), addDays(today, -3), today],
    );
    const done = await tx.query<{ output: { trigger?: string } }>(
      `select output from public.ai_suggestions where workspace_id = $1 and module = 'adaptation' and output ? 'trigger' and created_at > now() - interval '21 days'`, [wid],
    );
    return { hard: hard.rows, handled: new Set(done.rows.map((r) => r.output.trigger).filter(Boolean)) };
  });
  const out: PendingAdjustment[] = [];
  for (const a of active) {
    const missedThisWeek = a.week.days.filter((d) => d.state === 'missed' || d.state === 'silent').length;
    const triggers = adjustTriggers(autonomy, {
      // Un retour déjà traité (appliqué ou ignoré) ne masque pas un nouveau retour très dur de la même fenêtre.
      hard: facts.hard.filter((h) => h.athlete_id === a.id).map((h) => ({ resultId: h.result_id, localDate: h.local_date, title: h.title, rpe: Number(h.rpe) }))
        .filter((h) => !facts.handled.has(triggerKey(a.id, { kind: 'hard', ...h }))),
      missedThisWeek, monday,
    }).filter((t) => !facts.handled.has(triggerKey(a.id, t)));
    for (const t of triggers) {
      const level = levelOf(autonomy, t) as Exclude<AutonomyLevel, 'off'>;
      let changes: AdjustmentChangeView[] = [];
      if (level === 'prepare') {
        const refs = await readAthleteReferences(userId, wid, a.id);
        const c = await readAs(userId, (tx) => changesFor(tx, wid, a.id, t, autonomy, today, refs));
        changes = c.changes.map((x) => ({ id: x.id, revision: x.revision, localDate: x.localDate, title: x.before.title, beforeSeconds: x.before.seconds, afterSeconds: x.after ? x.after.seconds : null }));
        if (!changes.length) continue; // rien à ajuster dans la fenêtre
      }
      out.push({ athleteId: a.id, name: a.name, key: triggerKey(a.id, t), level, text: triggerText(t, autonomy), changes });
    }
  }
  return out;
}

const applySchema = z.object({
  athleteId: z.uuid(), key: z.string().min(1).max(120),
  seen: z.array(z.object({ id: z.uuid(), revision: z.number().int().min(1) }).strict()).max(40),
}).strict();
const dismissSchema = z.object({ athleteId: z.uuid(), key: z.string().min(1).max(120) }).strict();

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

async function journal(tx: Tx, wid: string, aid: string, state: 'accepted' | 'rejected', output: Record<string, unknown>) {
  await tx.query(
    `insert into public.ai_suggestions(workspace_id, athlete_id, coach_id, module, state, model_id, prompt_version, evidence_hash, evidence_refs, output)
     values ($1, $2, auth.uid(), 'adaptation', $3, 'regles-du-coach', 'adjust-v1', $4, '[]'::jsonb, $5::jsonb)`,
    [wid, aid, state, hash(String(output.trigger)), JSON.stringify(output)],
  );
}

/**
 * applyAdjustment · C : applique l’ajustement préparé, tel que vu (409 si une séance a changé ou si l’ajustement n’est
 * plus d’actualité). Les séances déjà publiées sont republiées (l’élève est prévenu une fois). Écrit au journal de l’IA.
 */
export async function applyAdjustment(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(applySchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as z.output<typeof applySchema>;
  const wid = meta.workspaceId;
  const tz = await commandAs(meta.actorId, async (tx) => {
    await requireAssignedCoach(tx, wid, v.athleteId);
    return (await tx.query<{ time_zone: string }>('select time_zone from public.workspaces where id = $1', [wid])).rows[0]!.time_zone;
  });
  const pending = (await pendingAdjustments(meta.actorId, wid, tz, v.athleteId)).find((x) => x.key === v.key);
  const refs = await readAthleteReferences(meta.actorId, wid, v.athleteId);
  return commandAs(meta.actorId, async (tx) => {
    await requireAssignedCoach(tx, wid, v.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'adjustment.apply', key: meta.idempotencyKey, body: v }, async () => {
      if (!pending || pending.level !== 'prepare') throw conflict('Cet ajustement n’est plus d’actualité. Recharge la page.');
      const seen = new Map(v.seen.map((x) => [x.id, x.revision]));
      if (pending.changes.length !== v.seen.length || pending.changes.some((c) => seen.get(c.id) !== c.revision)) throw conflict('Une séance a changé depuis l’aperçu. Recharge la page.');
      const today = todayIn(tz);
      const autonomy = (await activeIn(tx, wid)).method.autonomy ?? DEFAULT_AUTONOMY;
      const t = keyToTrigger(pending.key);
      const { rows, changes } = await changesFor(tx, wid, v.athleteId, t, autonomy, today, refs);
      await tx.query('select 1 from public.workouts where workspace_id = $1 and id = any($2::uuid[]) for update', [wid, rows.map((r) => r.id)]);
      const byId = new Map(rows.map((r) => [r.id, r]));
      const applied: { athleteId: string; workoutId: string; before: number; after: number }[] = [];
      const republish: { id: string; revision: number }[] = [];
      for (const c of changes) {
        const r = byId.get(c.id)!;
        if (r.working_revision !== seen.get(c.id)) throw conflict('Une séance a changé depuis l’aperçu. Recharge la page.');
        const n = r.working_revision + 1;
        const base = { localDate: r.local_date, timeZone: r.time_zone, sortOrder: r.sort_order, sport: r.sport_code, instructions: r.instructions || null };
        if (c.after) await insertRevision(tx, wid, v.athleteId, r.id, n, { ...base, title: c.after.title, durationSeconds: c.after.durationSeconds, distanceM: null, intervals: c.after.blocks as WorkoutInput['intervals'] });
        else await insertRevision(tx, wid, v.athleteId, r.id, n, { ...base, title: r.title, durationSeconds: r.duration_seconds, distanceM: r.distance_m, intervals: (Array.isArray(r.intervals) ? r.intervals : []) as WorkoutInput['intervals'] }, 'Retirée : reprise en douceur');
        await tx.query('update public.workouts set working_revision = $4 where workspace_id = $1 and athlete_id = $2 and id = $3', [wid, v.athleteId, r.id, n]);
        applied.push({ athleteId: v.athleteId, workoutId: r.id, before: r.working_revision, after: n });
        if (r.published_revision === r.working_revision) republish.push({ id: r.id, revision: n });
      }
      if (republish.length) await publishInTx(tx, { workspaceId: wid, athleteId: v.athleteId, actorId: meta.actorId, requestId: meta.requestId }, republish);
      await journal(tx, wid, v.athleteId, 'accepted', { kind: 'adjustment', label: 'Ajustement selon tes règles', trigger: pending.key, text: pending.text, applied });
      await audit(tx, wid, meta.actorId, 'adjustment.apply', v.athleteId, meta.requestId);
      return { status: 200, body: { updated: applied.length, republished: republish.length } };
    });
  });
}

/**
 * Le déclencheur retrouvé depuis sa clé : `pendingAdjustments` vient de confirmer qu’il est d’actualité ; le calcul des
 * changements n’utilise que la règle (retour dur) ou le lundi (semaine manquée).
 */
function keyToTrigger(key: string): AdjustTrigger {
  const [kind, , ref] = key.split(':');
  if (kind === 'hard') return { kind: 'hard', resultId: ref!, localDate: '', title: '', rpe: 10 };
  return { kind: 'missed', monday: ref!, count: 0 };
}

/** dismissAdjustment · C : « Ignorer » ; le même déclencheur ne revient pas. */
export async function dismissAdjustment(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(dismissSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as z.output<typeof dismissSchema>;
  if (!new RegExp(`^(hard|missed):${v.athleteId}:[0-9a-f-]+$`).test(v.key)) throw invalid([{ path: 'key', rule: 'Ajustement inconnu' }]);
  return commandAs(meta.actorId, async (tx) => {
    await requireAssignedCoach(tx, meta.workspaceId, v.athleteId);
    return idempotent(tx, { workspaceId: meta.workspaceId, actorId: meta.actorId, action: 'adjustment.dismiss', key: meta.idempotencyKey, body: v }, async () => {
      await journal(tx, meta.workspaceId, v.athleteId, 'rejected', { kind: 'adjustment', trigger: v.key });
      await audit(tx, meta.workspaceId, meta.actorId, 'adjustment.dismiss', v.athleteId, meta.requestId);
      return { status: 200, body: { dismissed: true } };
    });
  });
}

