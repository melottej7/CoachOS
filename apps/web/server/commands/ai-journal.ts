import {
  AI_CHANGE_LABELS, AI_JOURNAL_DAYS, aiChangeItems, aiChangeKind, canUndoAt, parseWith, undoDecision,
  type AiChangeItem, type AiChangeKind, type Block, type Sport, type WorkoutInput,
} from '@coachos/domain';
import { z } from 'zod';
import { commandAs, type Tx } from '../db/client';
import { conflict, invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { insertRevision, publishInTx, requireAssignedCoach } from './workouts';

/**
 * Décision 2026-12-08-journal-ia · Journal des changements faits avec l’IA dans le calendrier d’un élève (30 jours) et
 * annulation (7 jours). Lu dans ai_suggestions (programme enregistré : `saved` ; ajustement : `applied`) ; l’annulation
 * crée des révisions (rien n’est effacé), republie ce qui était publié, et garde les séances faites ou modifiées depuis.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

export interface AiJournalEntry {
  id: string; at: string; kind: AiChangeKind; label: string;
  sessions: { workoutId: string; title: string; localDate: string; canceled: boolean }[];
  undoable: boolean;
  undone: { at: string; undone: number; kept: number } | null;
}

type SugRow = { id: string; module: string; output: Record<string, unknown>; created_at: Date };

async function entriesFor(tx: Tx, wid: string, aid: string): Promise<SugRow[]> {
  const r = await tx.query<SugRow>(
    `select id, module, output, created_at from public.ai_suggestions
      where workspace_id = $1 and state = 'accepted' and created_at > now() - make_interval(days => $3)
        and (output->'saved' @> jsonb_build_array(jsonb_build_object('athleteId', $2::text))
          or output->'applied' @> jsonb_build_array(jsonb_build_object('athleteId', $2::text)))
      order by created_at desc limit 20`,
    [wid, aid, AI_JOURNAL_DAYS],
  );
  return r.rows;
}

/** Journal d’un élève : coach affecté seulement (404 uniforme sinon). */
export async function aiJournal(userId: string, wid: string, aid: string): Promise<AiJournalEntry[]> {
  return commandAs(userId, async (tx) => {
    await requireAssignedCoach(tx, wid, aid);
    const rows = await entriesFor(tx, wid, aid);
    const now = new Date();
    const out: AiJournalEntry[] = [];
    for (const r of rows) {
      const items = aiChangeItems(r.module, r.output, aid);
      if (!items.length) continue;
      const s = await tx.query<{ id: string; title: string; local_date: string; canceled: boolean }>(
        `select w.id, rv.title, to_char(rv.local_date, 'YYYY-MM-DD') as local_date, rv.canceled from public.workouts w
           join public.workout_revisions rv on rv.workspace_id = w.workspace_id and rv.athlete_id = w.athlete_id and rv.workout_id = w.id and rv.number = w.working_revision
          where w.workspace_id = $1 and w.athlete_id = $2 and w.id = any($3::uuid[]) order by rv.local_date, rv.sort_order`,
        [wid, aid, items.map((i) => i.workoutId)],
      );
      const undone = (r.output.undone as Record<string, { at: string; undone: number; kept: number }> | undefined)?.[aid] ?? null;
      const kind = aiChangeKind(r.module, r.output);
      out.push({
        id: r.id, at: r.created_at.toISOString(), kind, label: typeof r.output.label === 'string' ? r.output.label : AI_CHANGE_LABELS[kind],
        sessions: s.rows.map((x) => ({ workoutId: x.id, title: x.title, localDate: x.local_date, canceled: x.canceled })),
        undoable: !undone && canUndoAt(r.created_at, now), undone,
      });
    }
    return out;
  });
}

interface Working {
  working_revision: number; published_revision: number | null; has_result: boolean;
  local_date: string; sort_order: number; time_zone: string; sport_code: Sport; title: string; instructions: string | null;
  duration_seconds: number | null; distance_m: number | null; intervals: Block[]; canceled: boolean; cancellation_reason: string | null;
}

async function revisionOf(tx: Tx, wid: string, aid: string, sid: string, number: number | 'working'): Promise<Working | null> {
  const r = await tx.query<Working>(
    `select w.working_revision, w.published_revision, to_char(rv.local_date, 'YYYY-MM-DD') as local_date, rv.sort_order, rv.time_zone,
            rv.sport_code, rv.title, rv.instructions, rv.duration_seconds, rv.distance_m, rv.intervals, rv.canceled, rv.cancellation_reason,
            exists (select 1 from public.workout_results x where x.workspace_id = w.workspace_id and x.athlete_id = w.athlete_id and x.workout_id = w.id) as has_result
       from public.workouts w
       join public.workout_revisions rv on rv.workspace_id = w.workspace_id and rv.athlete_id = w.athlete_id and rv.workout_id = w.id
        and rv.number = ${number === 'working' ? 'w.working_revision' : '$4'}
      where w.workspace_id = $1 and w.athlete_id = $2 and w.id = $3 for update of w`,
    number === 'working' ? [wid, aid, sid] : [wid, aid, sid, number],
  );
  return r.rows[0] ?? null;
}

const toInput = (r: Working): WorkoutInput => ({
  localDate: r.local_date, timeZone: r.time_zone, sortOrder: r.sort_order, sport: r.sport_code, title: r.title,
  instructions: r.instructions || null, durationSeconds: r.duration_seconds, distanceM: r.distance_m,
  intervals: (Array.isArray(r.intervals) ? r.intervals : []) as WorkoutInput['intervals'],
});

const undoSchema = z.object({}).strict();

/**
 * undoAiChange · C : annule, pour cet élève, un changement fait avec l’IA il y a moins de 7 jours. Séance créée : retirée
 * (révision d’annulation) ; séance modifiée : remise comme avant. Ce qui était publié est republié (l’élève est prévenu
 * une fois) ; une séance faite ou modifiée depuis est gardée.
 */
export async function undoAiChange(meta: Meta & { athleteId: string; changeId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(undoSchema, body ?? {});
  if (!p.ok) throw invalid(p.fields);
  const { workspaceId: wid, athleteId: aid } = meta;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssignedCoach(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.change.undo', key: meta.idempotencyKey, body: { aid, id: meta.changeId } }, async () => {
      const r = (await tx.query<SugRow>(`select id, module, output, created_at from public.ai_suggestions where workspace_id = $1 and id = $2 and state = 'accepted' for update`, [wid, meta.changeId])).rows[0];
      const items: AiChangeItem[] = r ? aiChangeItems(r.module, r.output, aid) : [];
      if (!r || !items.length) throw notVisible();
      if ((r.output.undone as Record<string, unknown> | undefined)?.[aid]) throw conflict('Ce changement est déjà annulé.');
      if (!canUndoAt(r.created_at, new Date())) throw conflict('Plus de 7 jours : ce changement ne s’annule plus d’ici. Modifie les séances une par une.');
      let undone = 0, kept = 0;
      const republish: { id: string; revision: number }[] = [];
      for (const item of items) {
        const cur = await revisionOf(tx, wid, aid, item.workoutId, 'working');
        if (!cur) { kept++; continue; }
        if (undoDecision(item, { workingRevision: cur.working_revision, hasResult: cur.has_result }) !== 'undo') { kept++; continue; }
        const next = cur.working_revision + 1;
        if (item.before === null) {
          if (cur.canceled) { kept++; continue; }
          await insertRevision(tx, wid, aid, item.workoutId, next, toInput(cur), 'Changement de l’IA annulé par le coach');
        } else {
          const prev = await revisionOf(tx, wid, aid, item.workoutId, item.before);
          if (!prev) { kept++; continue; }
          await insertRevision(tx, wid, aid, item.workoutId, next, toInput(prev), prev.canceled ? prev.cancellation_reason ?? 'Annulée' : null);
        }
        await tx.query('update public.workouts set working_revision = $4 where workspace_id = $1 and athlete_id = $2 and id = $3', [wid, aid, item.workoutId, next]);
        if (cur.published_revision === cur.working_revision) republish.push({ id: item.workoutId, revision: next });
        undone++;
      }
      if (republish.length) await publishInTx(tx, { workspaceId: wid, athleteId: aid, actorId: meta.actorId, requestId: meta.requestId }, republish);
      const mark = { at: new Date().toISOString(), undone, kept };
      await tx.query(
        `update public.ai_suggestions set output = jsonb_set(output, '{undone}', coalesce(output->'undone', '{}'::jsonb) || jsonb_build_object($3::text, $4::jsonb)), revision = revision + 1
          where workspace_id = $1 and id = $2`,
        [wid, meta.changeId, aid, JSON.stringify(mark)],
      );
      await audit(tx, wid, meta.actorId, 'ai.change.undo', meta.changeId, meta.requestId);
      return { status: 200, body: { undone, kept, republished: republish.length } };
    });
  });
}
