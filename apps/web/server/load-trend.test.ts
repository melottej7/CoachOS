import { randomUUID } from 'node:crypto';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { athleteStats } from './repo/stats';

// Forme et fatigue (analyse concurrentielle du 8 décembre 2026) : lue par le coach affecté et l’élève, par personne d’autre.

const today = todayIn(TIME_ZONE);
const to = addDays(weekStart(today), 6);
const stats = (user: string, weeks = 4) => athleteStats(user, WORKSPACE_A, ATHLETES.noah, addDays(weekStart(today), -7 * (weeks - 1)), to, today);

/** Une séance publiée et faite il y a `ago` jours par Noah : une heure, à l’effort donné. */
async function done(ago: number, rpe: number) {
  const meta = () => ({ actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah });
  const r = await createWorkout(meta(), { data: { localDate: addDays(today, -ago), timeZone: TIME_ZONE, sport: 'cycling', title: `Sortie J-${ago}`, durationSeconds: 3600, intervals: [] } });
  const id = (r.body as { id: string }).id;
  await publishWorkouts(meta() as never, { changes: [{ id, revision: 1 }] });
  const db = await getDb();
  const res = await db.query<{ id: string }>(
    `insert into public.workout_results(workspace_id, athlete_id, workout_id, workout_revision, state, duration_seconds, source)
     values ($1, $2, $3, 1, 'completed', 3600, 'manual') returning id`, [WORKSPACE_A, ATHLETES.noah, id]);
  await db.query('insert into public.feedbacks(workspace_id, athlete_id, result_id, rpe) values ($1, $2, $3, $4)', [WORKSPACE_A, ATHLETES.noah, res.rows[0]!.id, rpe]);
}

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('forme et fatigue d’un élève', () => {
  it('rien tant qu’il manque des retours avec effort noté', async () => {
    expect((await stats(USERS.marine))!.trend).toBeNull();
  });

  it('charge des 7 derniers jours contre la moyenne des 28, la même pour le coach et pour l’élève', async () => {
    for (const ago of [9, 11, 16, 18, 23, 25]) await done(ago, 5); // 600 points par semaine sur trois semaines
    for (const ago of [1, 2, 3, 4]) await done(ago, 10); // 2 400 points sur les 7 derniers jours
    const coach = (await stats(USERS.marine))!.trend;
    expect(coach).toEqual({ acute: 2400, weekly: 1050, ratio: 2.29, pct: 129, level: 'spike' });
    expect((await stats(USERS.noah))!.trend).toEqual(coach);
    // La période affichée (4, 8 ou 12 semaines) ne change pas le repère.
    expect((await stats(USERS.marine, 12))!.trend).toEqual(coach);
  });

  it('fermée aux autres : autre élève, coach d’un autre espace', async () => {
    expect(await stats(USERS.camille)).toBeNull();
    expect(await stats(USERS.hugo)).toBeNull();
    expect(await stats(USERS.lea)).toBeNull();
  });

  it('pas de repère sur une lecture qui ne couvre pas les 28 derniers jours', async () => {
    const short = await athleteStats(USERS.marine, WORKSPACE_A, ATHLETES.noah, weekStart(today), to, today);
    expect(short!.trend).toBeNull();
  });
});
