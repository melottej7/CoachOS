import { createHash } from 'node:crypto';
import { addDays, ATHLETE_MOVE_AHEAD_DAYS, ATHLETE_MOVE_PAST_DAYS, athleteMoveSchema, athleteSeenSchema, athleteSessionSchema, ATHLETE_SESSION_PAST_DAYS, parseWith, SPORT_LABELS, todayIn, type AthleteSessionInput, type Block, type Sport, type WorkoutInput } from '@coachos/domain';
import { commandAs } from '../db/client';
import { conflict, invalid, notVisible } from '../errors';
import { assertActivitiesFree, saveFeedback } from './feedback';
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
    // Décision 2026-12-10-seance-libre-strava : une activité déjà rattachée ailleurs est refusée avant de créer la séance.
    await assertActivitiesFree(tx, wid, a.id, null, v.activities);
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
    publishedRevision: 1, state: 'completed', durationSeconds: v.durationMinutes * 60, distanceM: v.distanceKm ? Math.round(v.distanceKm * 1000) : null, comment: v.comment, rpe: v.rpe,
    activities: v.activities, measureFile: v.activities.length ? v.measureFile : null,
  });
  return { status: 201, body: { id } };
}

/**
 * moveMyWorkout · A (D-258) : l’élève déplace une de ses séances publiées. Nouvelle révision à la nouvelle date, publiée
 * aussitôt par une publication à son nom (c’est elle qui dit au coach « Déplacée par l’élève »). Refusé si le coach a des
 * changements en attente sur cette séance, si elle est annulée ou si l’élève a déjà envoyé son retour.
 */
export async function moveMyWorkout(meta: Meta & { workoutId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(athleteMoveSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const { publishedRevision, localDate } = p.value;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const a = (await tx.query<{ id: string; time_zone: string }>(
      `select id, time_zone from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid])).rows[0];
    if (!a) throw notVisible();
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'athlete.workout.move', key: meta.idempotencyKey, body: { id: meta.workoutId, publishedRevision, localDate } }, async () => {
      const row = (await tx.query<{
        working_revision: number; published_revision: number | null; local_date: string; sort_order: number; time_zone: string; sport_code: Sport;
        title: string; instructions: string | null; duration_seconds: number | null; distance_m: number | null; intervals: Block[]; canceled: boolean; has_result: boolean;
      }>(
        `select w.working_revision, w.published_revision, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sort_order, r.time_zone,
                r.sport_code, r.title, r.instructions, r.duration_seconds, r.distance_m, r.intervals, r.canceled,
                exists (select 1 from public.workout_results x where x.workspace_id = w.workspace_id and x.athlete_id = w.athlete_id and x.workout_id = w.id) as has_result
           from public.workouts w
           join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
          where w.workspace_id = $1 and w.athlete_id = $2 and w.id = $3
          for update of w`, [wid, a.id, meta.workoutId])).rows[0];
      if (!row) throw notVisible();
      if (row.published_revision !== publishedRevision) throw conflict('Ton coach vient de modifier cette séance. Recharge la page.');
      if (row.working_revision !== row.published_revision) throw conflict('Ton coach est en train de modifier cette séance : demande-lui de la déplacer.');
      if (row.canceled) throw conflict('Cette séance est annulée.');
      if (row.has_result) throw conflict('Tu as déjà envoyé ton retour : elle reste à sa date.');
      if (row.local_date === localDate) throw invalid([{ path: 'localDate', rule: 'La séance est déjà ce jour-là' }]);
      const today = todayIn(a.time_zone);
      if (localDate < addDays(today, -ATHLETE_MOVE_PAST_DAYS)) throw invalid([{ path: 'localDate', rule: `${ATHLETE_MOVE_PAST_DAYS} jours en arrière au plus` }]);
      if (localDate > addDays(today, ATHLETE_MOVE_AHEAD_DAYS)) throw invalid([{ path: 'localDate', rule: `${ATHLETE_MOVE_AHEAD_DAYS} jours devant au plus` }]);
      const next = row.working_revision + 1;
      await insertRevision(tx, wid, a.id, meta.workoutId, next, {
        localDate, timeZone: row.time_zone, sortOrder: row.sort_order, sport: row.sport_code, title: row.title, instructions: row.instructions || null,
        durationSeconds: row.duration_seconds, distanceM: row.distance_m, intervals: (Array.isArray(row.intervals) ? row.intervals : []) as WorkoutInput['intervals'],
      });
      await tx.query('update public.workouts set working_revision = $4, published_revision = $4, moved_by_athlete = true where workspace_id = $1 and athlete_id = $2 and id = $3', [wid, a.id, meta.workoutId, next]);
      const pub = await tx.query<{ id: string }>(
        `insert into public.publications(workspace_id, athlete_id, actor_id, kind) values ($1, $2, auth.uid(), 'publish') returning id`, [wid, a.id]);
      await tx.query('insert into public.publication_items(workspace_id, athlete_id, publication_id, workout_id, number) values ($1, $2, $3, $4, $5)',
        [wid, a.id, pub.rows[0]!.id, meta.workoutId, next]);
      await audit(tx, wid, meta.actorId, 'athlete.workout.move', meta.workoutId, meta.requestId);
      return { status: 200, body: { id: meta.workoutId, publishedRevision: next, previousDate: row.local_date } };
    });
  });
}

/**
 * markWorkoutSeen · A (décision 2026-12-08-vue-par-eleve) : l’élève a ouvert sa séance publiée, sur Aujourd’hui ou sur
 * sa page. Retient la version vue ; ne revient jamais en arrière. Sans effet sur une version qui n’est plus la publiée.
 */
export async function markWorkoutSeen(meta: Meta & { workoutId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(athleteSeenSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const { publishedRevision } = p.value;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const a = (await tx.query<{ id: string }>(
      `select id from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid])).rows[0];
    if (!a) throw notVisible();
    const w = (await tx.query<{ published_revision: number | null; athlete_seen_revision: number | null }>(
      'select published_revision, athlete_seen_revision from public.workouts where workspace_id = $1 and athlete_id = $2 and id = $3',
      [wid, a.id, meta.workoutId])).rows[0];
    if (!w || w.published_revision === null) throw notVisible();
    if (w.published_revision !== publishedRevision || (w.athlete_seen_revision ?? 0) >= publishedRevision) {
      return { status: 200, body: { seen: (w.athlete_seen_revision ?? 0) >= w.published_revision } };
    }
    await tx.query('update public.workouts set athlete_seen_revision = $4, athlete_seen_at = now() where workspace_id = $1 and athlete_id = $2 and id = $3',
      [wid, a.id, meta.workoutId, publishedRevision]);
    return { status: 200, body: { seen: true } };
  });
}
