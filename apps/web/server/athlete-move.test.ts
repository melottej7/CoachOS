import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { moveMyWorkout } from './commands/athlete-session';
import { saveFeedback } from './commands/feedback';
import { moveWorkout } from './commands/workout-moves';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { coachWeek } from './repo/coach';
import { athleteSchedule } from './repo/athlete';

// D-258 : l’élève déplace lui-même une séance publiée ; son coach la voit « Déplacée par l’élève » jusqu’à sa republication.

const today = todayIn(TIME_ZONE);
const d = (n: number) => addDays(today, n);
const coach = (aid = ATHLETES.noah) => ({ actorId: USERS.marine, workspaceId: WORKSPACE_A, athleteId: aid, idempotencyKey: randomUUID(), requestId: randomUUID() });
const mine = (actorId: string, workoutId: string, wid = WORKSPACE_A) => ({ actorId, workspaceId: wid, workoutId, idempotencyKey: randomUUID(), requestId: randomUUID() });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
/** Séance publiée par le coach pour Noah, au jour `n`. */
async function published(n: number, title = 'Footing') {
  const w = await createWorkout(coach() as never, { data: { localDate: d(n), timeZone: TIME_ZONE, sport: 'running', title, durationSeconds: 1800, instructions: null, intervals: [] } });
  const id = ((w.body as { item?: { id: string }; id?: string }).item?.id ?? (w.body as { id: string }).id);
  await publishWorkouts(coach() as never, { changes: [{ id, revision: 1 }] });
  return id;
}
const coachCard = async (id: string, from: number, to: number) => (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.noah, d(from), d(to))).find((w) => w.id === id);

beforeAll(async () => { setDb(await openDatabase()); });

describe('séance déplacée par l’élève (D-258)', () => {
  it('publiée au nouveau jour pour lui ; le coach la voit marquée ; « Annuler » la remet ; republiée, la marque s’efface', async () => {
    const id = await published(3, 'Sortie longue');
    const key = randomUUID();
    const r = await moveMyWorkout({ ...mine(USERS.noah, id), idempotencyKey: key }, { publishedRevision: 1, localDate: d(5) });
    expect(r.body).toMatchObject({ id, publishedRevision: 2, previousDate: d(3) });
    await moveMyWorkout({ ...mine(USERS.noah, id), idempotencyKey: key }, { publishedRevision: 1, localDate: d(5) }); // reprise : rien en double
    const seen = (await athleteSchedule(USERS.noah, WORKSPACE_A, ATHLETES.noah, d(0), d(7))).filter((w) => w.id === id);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ localDate: d(5), revision: 2, title: 'Sortie longue' });
    expect(await coachCard(id, 0, 7)).toMatchObject({ localDate: d(5), status: 'published', movedByAthlete: true });

    // « Annuler » : le même geste vers l’ancienne date.
    await moveMyWorkout(mine(USERS.noah, id), { publishedRevision: 2, localDate: d(3) });
    expect(await coachCard(id, 0, 7)).toMatchObject({ localDate: d(3), workingRevision: 3, movedByAthlete: true });

    // Le coach la déplace et la republie : elle redevient la sienne.
    await moveWorkout({ ...coach(), workoutId: id } as never, { expectedRevision: 3, localDate: d(4) });
    expect((await coachCard(id, 0, 7))?.movedByAthlete).toBe(false);
    await publishWorkouts(coach() as never, { changes: [{ id, revision: 4 }] });
    expect(await coachCard(id, 0, 7)).toMatchObject({ localDate: d(4), status: 'published', movedByAthlete: false });
  });

  it('refusée : changements du coach en attente, retour déjà envoyé, version dépassée, trop loin, même jour', async () => {
    const pending = await published(2);
    await moveWorkout({ ...coach(), workoutId: pending } as never, { expectedRevision: 1, localDate: d(6) });
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, pending), { publishedRevision: 1, localDate: d(4) }))).toBe('CONFLICT_OR_QUOTA');

    const done = await published(-1);
    await saveFeedback({ actorId: USERS.noah, workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah, workoutId: done, idempotencyKey: randomUUID(), requestId: randomUUID() } as never,
      { publishedRevision: 1, expectedRevision: null, state: 'completed' });
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, done), { publishedRevision: 1, localDate: d(1) }))).toBe('CONFLICT_OR_QUOTA');

    const free = await published(1);
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, free), { publishedRevision: 2, localDate: d(2) }))).toBe('CONFLICT_OR_QUOTA');
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, free), { publishedRevision: 1, localDate: d(-8) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, free), { publishedRevision: 1, localDate: d(61) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, free), { publishedRevision: 1, localDate: d(1) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, free), { publishedRevision: 1, localDate: d(-7) }))).toBe('OK');
  });

  it('droits : seulement ses propres séances publiées ; ni un autre élève, ni le coach, ni un autre espace, ni un brouillon', async () => {
    const id = await published(2);
    expect(await codeOf(moveMyWorkout(mine(USERS.camille, id), { publishedRevision: 1, localDate: d(3) }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(moveMyWorkout(mine(USERS.marine, id), { publishedRevision: 1, localDate: d(3) }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(moveMyWorkout(mine(USERS.lea, id, WORKSPACE_B), { publishedRevision: 1, localDate: d(3) }))).toBe('RESOURCE_NOT_VISIBLE');
    const draft = await createWorkout(coach() as never, { data: { localDate: d(2), timeZone: TIME_ZONE, sport: 'running', title: 'Brouillon', durationSeconds: 1800, instructions: null, intervals: [] } });
    const draftId = ((draft.body as { item?: { id: string }; id?: string }).item?.id ?? (draft.body as { id: string }).id);
    expect(await codeOf(moveMyWorkout(mine(USERS.noah, draftId), { publishedRevision: 1, localDate: d(3) }))).toBe('RESOURCE_NOT_VISIBLE');
  });
});
