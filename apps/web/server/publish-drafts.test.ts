import { randomUUID } from 'node:crypto';
import { addDays, PUBLISH_BATCH_MAX, todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb, type Db } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { createWorkout, publishWorkouts, updateWorkout } from './commands/workouts';
import { athleteDraftsFrom } from './repo/coach';

// D-269 · Publier une séance, une semaine ou tout le programme d’un élève : un lot atomique, l’élève prévenu une fois,
// coach de l’espace seulement.

let db: Db;
const today = todayIn(TIME_ZONE);
// Loin dans le futur : rien d’autre de la base de démonstration dans ces semaines.
const start = addDays(weekStart(today), 7 * 60);
const coach = (actorId: string = USERS.marine, wid: string = WORKSPACE_A, aid: string = ATHLETES.noah, key = randomUUID()) =>
  ({ actorId, workspaceId: wid, athleteId: aid, idempotencyKey: key, requestId: randomUUID() });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
async function draft(n: number, title = `Séance ${n}`) {
  const w = await createWorkout(coach() as never, { data: { localDate: addDays(start, n), timeZone: TIME_ZONE, sport: 'running', title, durationSeconds: 1800, instructions: null, intervals: [] } });
  return ((w.body as { item?: { id: string }; id?: string }).item?.id ?? (w.body as { id: string }).id);
}
/** Notifications « séances publiées » non lues de Noah : une ligne par lot, avec le nombre de séances. */
const unread = async () => (await db.query<{ item_count: number }>(
  `select item_count from public.notifications where user_id = $1 and kind = 'workouts_published' and read_at is null`, [USERS.noah])).rows.map((r) => r.item_count);
/** Noah a lu ses notifications : le lot suivant en crée une nouvelle (sinon elle s’ajoute à celle qui n’est pas lue). */
const readAll = () => db.query(`update public.notifications set read_at = now() where user_id = $1 and read_at is null`, [USERS.noah]);
const pendingIn = async (from: string) => (await athleteDraftsFrom(USERS.marine, WORKSPACE_A, ATHLETES.noah, from)).filter((d) => d.localDate >= start);

beforeAll(async () => { db = await openDatabase(); setDb(db); });

describe('publier des brouillons (D-269)', () => {
  it('une séance, puis la semaine, puis tout le programme (plus de 50 séances) : une notification par lot', async () => {
    const ids = [];
    for (let n = 0; n < 70; n++) ids.push(await draft(n));
    const pending = await pendingIn(start);
    expect(pending).toHaveLength(70);
    expect(pending[0]).toMatchObject({ id: ids[0], revision: 1, changed: false, canceled: false, localDate: start });

    // Une séance.
    await readAll();
    await publishWorkouts(coach() as never, { changes: [{ id: ids[3]!, revision: 1 }] });
    expect(await unread()).toEqual([1]);

    // La semaine (les 6 autres brouillons des 7 premiers jours).
    const week = (await pendingIn(start)).filter((d) => d.localDate <= addDays(start, 6));
    expect(week).toHaveLength(6);
    await readAll();
    await publishWorkouts(coach() as never, { changes: week.map((d) => ({ id: d.id, revision: d.revision })) });
    expect(await unread()).toEqual([6]);

    // Tout le programme : 63 séances d’un coup, au-delà de l’ancienne limite de 50.
    const rest = await pendingIn(start);
    expect(rest).toHaveLength(63);
    const key = randomUUID();
    await readAll();
    const r = await publishWorkouts(coach(USERS.marine, WORKSPACE_A, ATHLETES.noah, key) as never, { changes: rest.map((d) => ({ id: d.id, revision: d.revision })) });
    expect((r.body as { items: unknown[] }).items).toHaveLength(63);
    expect(await unread()).toEqual([63]);
    expect(await pendingIn(start)).toHaveLength(0);
    // Même geste rejoué (double clic, réseau) : même réponse, pas de deuxième notification.
    const again = await publishWorkouts(coach(USERS.marine, WORKSPACE_A, ATHLETES.noah, key) as never, { changes: rest.map((d) => ({ id: d.id, revision: d.revision })) });
    expect(again.body).toEqual(r.body);
    expect(await unread()).toEqual([63]);
  });

  it('une modification d’une séance publiée attend aussi ; une séance changée entre-temps : rien n’est publié', async () => {
    const a = await draft(100, 'Seuil');
    const b = await draft(101, 'Footing');
    await publishWorkouts(coach() as never, { changes: [{ id: a, revision: 1 }] });
    await updateWorkout({ ...coach(), workoutId: a } as never, { expectedRevision: 1, data: { localDate: addDays(start, 100), timeZone: TIME_ZONE, sport: 'running', title: 'Seuil 5×3', durationSeconds: 2400, instructions: null, intervals: [] } });
    const pending = (await pendingIn(addDays(start, 100)));
    expect(pending.map((d) => [d.title, d.changed])).toEqual([['Seuil 5×3', true], ['Footing', false]]);
    // L’aperçu avait la révision 1 de « Seuil » : 409, et « Footing » n’est pas publiée non plus.
    expect(await codeOf(publishWorkouts(coach() as never, { changes: [{ id: b, revision: 1 }, { id: a, revision: 1 }] }))).toBe('CONFLICT_OR_QUOTA');
    expect(await pendingIn(addDays(start, 100))).toHaveLength(2);
    await publishWorkouts(coach() as never, { changes: pending.map((d) => ({ id: d.id, revision: d.revision })) });
    expect(await pendingIn(addDays(start, 100))).toHaveLength(0);
  });

  it('droits : l’élève, le coach d’un autre espace et une séance d’un autre élève sont refusés ; lot trop grand refusé', async () => {
    const id = await draft(200);
    const one = { changes: [{ id, revision: 1 }] };
    expect(await codeOf(publishWorkouts(coach(USERS.noah) as never, one))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(publishWorkouts(coach(USERS.hugo) as never, one))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(publishWorkouts(coach(USERS.hugo, WORKSPACE_B) as never, one))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(publishWorkouts(coach(USERS.hugo, WORKSPACE_B, ATHLETES.lea) as never, one))).toBe('INVALID_FIELDS');
    // La séance de Noah ne se publie pas au nom de Camille.
    expect(await codeOf(publishWorkouts(coach(USERS.marine, WORKSPACE_A, ATHLETES.camille) as never, one))).toBe('INVALID_FIELDS');
    const tooMany = { changes: Array.from({ length: PUBLISH_BATCH_MAX + 1 }, () => ({ id: randomUUID(), revision: 1 })) };
    expect(await codeOf(publishWorkouts(coach() as never, tooMany))).toBe('INVALID_FIELDS');
    // Lecture : l’élève et l’autre espace ne voient rien de ce qui attend.
    expect((await athleteDraftsFrom(USERS.noah, WORKSPACE_A, ATHLETES.noah, start)).length).toBe(0);
    expect((await athleteDraftsFrom(USERS.hugo, WORKSPACE_A, ATHLETES.noah, start)).length).toBe(0);
    expect((await pendingIn(addDays(start, 200))).map((d) => d.id)).toEqual([id]);
  });
});
