import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { createGoal, updateGoal } from './commands/portfolio';
import { weekRaces } from './repo/coach';

// D-257 : une course ajoutée au calendrier est un objectif daté ; elle s’affiche sur son jour, pour le coach qui suit l’élève.

const meta = (actorId: string, athleteId: string, wid = WORKSPACE_A) => ({ actorId, athleteId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const day = addDays(todayIn(TIME_ZONE), 20);

beforeAll(async () => { setDb(await openDatabase()); });

describe('courses au calendrier (D-257)', () => {
  it('sur son jour, pour le coach ; atteinte reste visible, abandonnée disparaît', async () => {
    const r = await createGoal(meta(USERS.marine, ATHLETES.noah), { title: '10 km de Namur en moins de 50 min', sport: 'running', targetDate: day });
    expect(r.status).toBe(201);
    const id = (r.body as { item: { id: string } }).item.id;
    const week = await weekRaces(USERS.marine, WORKSPACE_A, ATHLETES.noah, addDays(day, -3), addDays(day, 3));
    expect(week).toContainEqual({ id, title: '10 km de Namur en moins de 50 min', sport: 'running', localDate: day, achieved: false });
    // Hors de la semaine demandée : rien.
    expect((await weekRaces(USERS.marine, WORKSPACE_A, ATHLETES.noah, addDays(day, 1), addDays(day, 7))).some((x) => x.id === id)).toBe(false);

    await updateGoal({ ...meta(USERS.marine, ATHLETES.noah), goalId: id }, { state: 'achieved' });
    expect((await weekRaces(USERS.marine, WORKSPACE_A, ATHLETES.noah, day, day)).find((x) => x.id === id)?.achieved).toBe(true);
    await updateGoal({ ...meta(USERS.marine, ATHLETES.noah), goalId: id }, { state: 'canceled' });
    expect((await weekRaces(USERS.marine, WORKSPACE_A, ATHLETES.noah, day, day)).some((x) => x.id === id)).toBe(false);
  });

  it('droits : ni un coach d’un autre espace, ni l’élève pour un autre élève', async () => {
    await createGoal(meta(USERS.marine, ATHLETES.camille), { title: 'Semi de Bruxelles', sport: 'running', targetDate: day });
    expect(await weekRaces(USERS.hugo, WORKSPACE_A, ATHLETES.camille, day, day)).toEqual([]);
    expect(await weekRaces(USERS.noah, WORKSPACE_A, ATHLETES.camille, day, day)).toEqual([]);
    expect(await codeOf(createGoal(meta(USERS.hugo, ATHLETES.camille, WORKSPACE_B), { title: 'Intrus', sport: 'running', targetDate: day }))).not.toBe('OK');
    expect(await codeOf(createGoal(meta(USERS.camille, ATHLETES.camille), { title: 'Moi-même', sport: 'running', targetDate: day }))).not.toBe('OK');
  });
});
