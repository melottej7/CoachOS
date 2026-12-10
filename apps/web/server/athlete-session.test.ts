import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { addAthleteSession } from './commands/athlete-session';
import { coachWeek, coachWorkout } from './repo/coach';
import { directThread } from './repo/messages';
import { athleteSchedule } from './repo/athlete';

// D-255 : l’élève ajoute une séance faite hors programme ; son coach la voit, avec son retour.

const meta = (actorId: string, wid = WORKSPACE_A, key = randomUUID()) => ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const today = todayIn(TIME_ZONE);
const yesterday = addDays(today, -1);

beforeAll(async () => { setDb(await openDatabase()); });

describe('séance ajoutée par l’élève (D-255)', () => {
  it('publiée à son nom avec son retour « Faite » ; le coach la voit marquée ; sans doublon à la reprise', async () => {
    const key = randomUUID();
    const body = { localDate: yesterday, sport: 'cycling', durationMinutes: 75, distanceKm: 32.5, comment: 'Sortie avec le club' };
    const r = await addAthleteSession(meta(USERS.camille, WORKSPACE_A, key), body);
    expect(r.status).toBe(201);
    const id = (r.body as { id: string }).id;
    await addAthleteSession(meta(USERS.camille, WORKSPACE_A, key), body); // reprise
    const mine = (await athleteSchedule(USERS.camille, WORKSPACE_A, ATHLETES.camille, yesterday, yesterday)).filter((w) => w.id === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: 'Cyclisme', sport: 'cycling', durationSeconds: 4500 });
    expect(mine[0]!.feedbackState).toBeTruthy();
    const coach = (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, yesterday, yesterday)).filter((w) => w.id === id);
    expect(coach).toHaveLength(1);
    expect(coach[0]).toMatchObject({ addedByAthlete: true, status: 'published', feedback: { state: 'completed', reviewed: false } });
    const res = (await commandAs(USERS.marine, (tx) => tx.query<{ distance_m: number; duration_seconds: number }>(
      'select distance_m, duration_seconds from public.workout_results where workspace_id = $1 and workout_id = $2', [WORKSPACE_A, id]))).rows;
    expect(res).toEqual([{ distance_m: 32500, duration_seconds: 4500 }]);
  });

  it('décision 2026-12-10-seance-libre-rapide : le ressenti part avec ; le coach la voit « hors programme », l’élève jamais le drapeau', async () => {
    const r = await addAthleteSession(meta(USERS.camille), { localDate: today, sport: 'running', durationMinutes: 45, rpe: 6 });
    const id = (r.body as { id: string }).id;
    const detail = await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, id);
    expect(detail).toMatchObject({ addedByAthlete: true, feedback: { rpe: 6, durationSeconds: 2700 } });
    const coachThread = await directThread(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(coachThread!.feedbacks.find((f) => f.workout.id === id)).toMatchObject({ unplanned: true, rpe: 6 });
    const athleteThread = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(athleteThread!.feedbacks.find((f) => f.workout.id === id)).toMatchObject({ unplanned: false, rpe: 6 });
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { localDate: today, sport: 'running', durationMinutes: 30, rpe: 11 }))).toBe('INVALID_FIELDS');
  });

  it('décision 2026-12-10-seance-libre-strava : l’activité Strava choisie part avec la séance ; le coach voit sa provenance', async () => {
    const act = { format: 'strava', sport: 'running', startedAt: `${yesterday}T07:30:00Z`, seconds: 2400, distanceM: 8000, elevationM: 40, externalId: '987654' };
    const r = await addAthleteSession(meta(USERS.camille), { localDate: yesterday, sport: 'running', durationMinutes: 40, distanceKm: 8, activities: [act], measureFile: 'strava' });
    const id = (r.body as { id: string }).id;
    const detail = await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, id);
    expect(detail!.feedback).toMatchObject({ measureFile: 'strava', durationSeconds: 2400, distanceM: 8000 });
    expect(detail!.feedback!.activities).toHaveLength(1);
    // La même activité une seconde fois : refusée, et aucune séance vide n’est créée.
    const before = (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, yesterday, yesterday)).length;
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { localDate: yesterday, sport: 'running', durationMinutes: 40, activities: [act] }))).toBe('CONFLICT_OR_QUOTA');
    expect((await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, yesterday, yesterday)).length).toBe(before);
  });

  it('jamais dans le futur ni plus de 60 jours en arrière ; ni le coach, ni un autre espace', async () => {
    const ok = { sport: 'running', durationMinutes: 30 };
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { ...ok, localDate: addDays(today, 1) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { ...ok, localDate: addDays(today, -61) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { ...ok, localDate: today, durationMinutes: 0 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(addAthleteSession(meta(USERS.marine), { ...ok, localDate: today }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(addAthleteSession(meta(USERS.camille, WORKSPACE_B), { ...ok, localDate: today }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(addAthleteSession(meta(USERS.camille), { ...ok, localDate: today, athleteId: ATHLETES.noah }))).toBe('INVALID_FIELDS');
  });
});
