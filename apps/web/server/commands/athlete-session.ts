import { createHash } from 'node:crypto';
import { addDays, athleteSessionSchema, ATHLETE_SESSION_PAST_DAYS, parseWith, SPORT_LABELS, todayIn, type AthleteSessionInput } from '@coachos/domain';
import { commandAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { saveFeedback } from './feedback';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { insertRevision } from './workouts';

type Meta = { actorId: string; workspaceId: string; idempotencyKey: string; requestId: string };

/** Clé d’idempotence dérivée pour le retour qui suit la séance : reprendre l’envoi ne crée rien en double. */
const derivedKey = (key: string) => {
  const h = createHash('sha256').update(`${key}:feedback`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * addAthleteSession · A (D-255) : l’élève ajoute une activité faite hors programme. Une séance publiée à son nom,
 * marquée « ajoutée par l’élève », puis son retour « Faite » (durée, distance, mot) par la voie habituelle : son
 * coach la voit dans son calendrier et dans ses retours. Seulement pour soi, aujourd’hui ou dans les 60 derniers jours.
 */
export async function addAthleteSession(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(athleteSessionSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as AthleteSessionInput;
  const wid = meta.workspaceId;
  const made = await commandAs(meta.actorId, async (tx) => {
    const a = (await tx.query<{ id: string; time_zone: string }>(
      `select id, time_zone from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid])).rows[0];
    if (!a) throw notVisible();
    const today = todayIn(a.time_zone);
    if (v.localDate > today) throw invalid([{ path: 'localDate', rule: 'Une séance faite : aujourd’hui ou avant' }]);
    if (v.localDate < addDays(today, -ATHLETE_SESSION_PAST_DAYS)) throw invalid([{ path: 'localDate', rule: `${ATHLETE_SESSION_PAST_DAYS} jours en arrière au plus` }]);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'athlete.session.add', key: meta.idempotencyKey, body: v }, async () => {
      const order = (await tx.query<{ n: number }>(
        `select coalesce(max(r.sort_order) + 1, 0)::int as n from public.workouts w
         join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
         where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date = $3::date`, [wid, a.id, v.localDate])).rows[0]!.n;
      const w = await tx.query<{ id: string }>(
        `insert into public.workouts(workspace_id, athlete_id, working_revision, published_revision, added_by_athlete) values ($1, $2, 1, 1, true) returning id`,
        [wid, a.id],
      );
      const id = w.rows[0]!.id;
      await insertRevision(tx, wid, a.id, id, 1, {
        localDate: v.localDate, timeZone: a.time_zone, sortOrder: Math.min(10, order), sport: v.sport, title: v.title ?? SPORT_LABELS[v.sport],
        instructions: null, durationSeconds: v.durationMinutes * 60, distanceM: v.distanceKm ? Math.round(v.distanceKm * 1000) : null, intervals: [],
      });
      await audit(tx, wid, meta.actorId, 'athlete.session.add', id, meta.requestId);
      return { status: 201, body: { id, athleteId: a.id } };
    });
  });
  const { id, athleteId } = made.body as { id: string; athleteId: string };
  await saveFeedback({ actorId: meta.actorId, workspaceId: wid, athleteId, workoutId: id, idempotencyKey: derivedKey(meta.idempotencyKey), requestId: meta.requestId }, {
    publishedRevision: 1, state: 'completed', durationSeconds: v.durationMinutes * 60, distanceM: v.distanceKm ? Math.round(v.distanceKm * 1000) : null, comment: v.comment,
  });
  return { status: 201, body: { id } };
}
