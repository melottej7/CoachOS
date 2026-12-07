import { z } from 'zod';
import {
  COACH_GESTURES, isGestureMethod, MAX_REFERENCE_MINUTES, MAX_SAMPLE_SECONDS, parseWith, summarizeTime, timeWindows,
  type CoachGesture, type GestureMethod, type TimeReferences, type TimeSample, type TimeSummary,
} from '@coachos/domain';
import { commandAs, readAs } from '../db/client';
import { invalid } from '../errors';
import { overLimit, rateLimited } from '../rate-limit';
import { idempotent, type StoredResponse } from './idempotency';
import { requireCoach } from './portfolio';

/**
 * D-264 · Mon temps (plan D-200, étape 3). Le navigateur du coach envoie le temps actif d’un geste terminé ; le coach
 * donne une fois le temps que ce geste lui prenait sans CoachOS. Ni élève, ni contenu, ni IA : une mesure n’a qu’un geste,
 * une façon, une durée. Le coach relit ses chiffres, lui seul ; le fondateur lit des médianes sans nom.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

const parse = <T>(schema: Parameters<typeof parseWith>[0], body: unknown): T => {
  const p = parseWith(schema, body);
  if (!p.ok) throw invalid(p.fields);
  return p.value as T;
};

const gesture = z.enum(COACH_GESTURES);
const sampleSchema = z.object({
  gesture,
  method: z.enum(['hand', 'template', 'ai', 'import', 'method']),
  seconds: z.number().int().min(1).max(MAX_SAMPLE_SECONDS),
}).strict().refine((v) => isGestureMethod(v.gesture, v.method), { path: ['method'], message: 'Façon inconnue pour ce geste' });

/** recordCoachTime · CA : une mesure de temps actif, pour un geste terminé. */
export async function recordCoachTime(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ gesture: CoachGesture; method: GestureMethod; seconds: number }>(sampleSchema, body);
  const wait = await overLimit('time.user', meta.actorId);
  if (wait) throw rateLimited(wait);
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, meta.workspaceId);
    return idempotent(tx, { workspaceId: meta.workspaceId, actorId: meta.actorId, action: 'coach_time.record', key: meta.idempotencyKey, body: v }, async () => {
      await tx.query(
        `insert into public.coach_time_samples (workspace_id, coach_id, gesture, method, seconds) values ($1, auth.uid(), $2, $3, $4)`,
        [meta.workspaceId, v.gesture, v.method, v.seconds],
      );
      return { status: 201, body: { recorded: true } };
    });
  });
}

const referenceSchema = z.object({
  gesture,
  minutes: z.number().int().min(1, 'Au moins 1 minute').max(MAX_REFERENCE_MINUTES, `${MAX_REFERENCE_MINUTES} minutes au plus`).nullable(),
}).strict();

/** setCoachTimeReference · CA : le temps que le geste prenait au coach sans CoachOS ; null l’efface. */
export async function setCoachTimeReference(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ gesture: CoachGesture; minutes: number | null }>(referenceSchema, body);
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, meta.workspaceId);
    return idempotent(tx, { workspaceId: meta.workspaceId, actorId: meta.actorId, action: 'coach_time.reference', key: meta.idempotencyKey, body: v }, async () => {
      if (v.minutes === null) {
        await tx.query('delete from public.coach_time_references where workspace_id = $1 and coach_id = auth.uid() and gesture = $2', [meta.workspaceId, v.gesture]);
      } else {
        await tx.query(
          `insert into public.coach_time_references (workspace_id, coach_id, gesture, minutes) values ($1, auth.uid(), $2, $3)
           on conflict (workspace_id, coach_id, gesture) do update set minutes = excluded.minutes, updated_at = now()`,
          [meta.workspaceId, v.gesture, v.minutes],
        );
      }
      return { status: 200, body: { gesture: v.gesture, minutes: v.minutes } };
    });
  });
}

export interface CoachTime { week: TimeSummary; month: TimeSummary; recent: TimeSummary; references: TimeReferences }

/** Ce que le coach a mesuré : semaine, mois, 90 derniers jours. Lu sous ses droits : ses lignes seulement. */
export async function readCoachTime(actorId: string, wid: string, timeZone: string, now = new Date()): Promise<CoachTime> {
  const w = timeWindows(now, timeZone);
  const since = new Date(Math.min(w.week, w.month, w.recent));
  const { samples, references } = await readAs(actorId, async (tx) => {
    const s = await tx.query<{ gesture: CoachGesture; method: GestureMethod; seconds: number; created_at: Date | string }>(
      `select gesture, method, seconds, created_at from public.coach_time_samples
       where workspace_id = $1 and coach_id = auth.uid() and created_at >= $2 order by created_at`,
      [wid, since],
    );
    const r = await tx.query<{ gesture: CoachGesture; minutes: number }>(
      'select gesture, minutes from public.coach_time_references where workspace_id = $1 and coach_id = auth.uid()',
      [wid],
    );
    return {
      samples: s.rows.map((x): TimeSample => ({ gesture: x.gesture, method: x.method, seconds: Number(x.seconds), at: new Date(x.created_at).getTime() })),
      references: Object.fromEntries(r.rows.map((x) => [x.gesture, Number(x.minutes)])) as TimeReferences,
    };
  });
  return {
    week: summarizeTime(samples, references, w.week),
    month: summarizeTime(samples, references, w.month),
    recent: summarizeTime(samples, references, w.recent),
    references,
  };
}

export interface FounderTimeRow { gesture: CoachGesture; method: GestureMethod; coaches: number; samples: number; medianSeconds: number }
export interface FounderTimeRef { gesture: CoachGesture; coaches: number; medianMinutes: number }

/**
 * Pour le fondateur seul (page réservée) : médianes sur 30 jours, tous coachs confondus, sans nom ni espace. Le rôle de
 * fondateur est vérifié par la page avant l’appel.
 */
export async function founderCoachTime(actorId: string): Promise<{ rows: FounderTimeRow[]; refs: FounderTimeRef[] }> {
  return commandAs(actorId, async (tx) => {
    const r = await tx.query<{ gesture: CoachGesture; method: GestureMethod; coaches: number; samples: number; median: number }>(
      `select gesture, method, count(distinct coach_id)::int as coaches, count(*)::int as samples,
              round(percentile_cont(0.5) within group (order by seconds))::int as median
       from public.coach_time_samples where created_at >= now() - interval '30 days'
       group by gesture, method order by gesture, method`,
    );
    const f = await tx.query<{ gesture: CoachGesture; coaches: number; median: number }>(
      `select gesture, count(*)::int as coaches, round(percentile_cont(0.5) within group (order by minutes))::int as median
       from public.coach_time_references group by gesture order by gesture`,
    );
    return {
      rows: r.rows.map((x) => ({ gesture: x.gesture, method: x.method, coaches: x.coaches, samples: x.samples, medianSeconds: Number(x.median) })),
      refs: f.rows.map((x) => ({ gesture: x.gesture, coaches: x.coaches, medianMinutes: Number(x.median) })),
    };
  });
}
