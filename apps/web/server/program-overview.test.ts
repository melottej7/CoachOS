import { beforeAll, describe, expect, it } from 'vitest';
import { addDays, programOverview, todayIn, weekStart } from '@coachos/domain';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { coachWeek } from './repo/coach';
import { programSessions } from './repo/program-overview';

// Décision 2026-12-30-programme-vue-ensemble : tout le programme d’un élève, lu sous les droits de la base.

const today = todayIn(TIME_ZONE);
const from = addDays(weekStart(today), -28);
const to = addDays(weekStart(today), 7 * 53 - 1);
const read = (user: string, wid = WORKSPACE_A, aid: string = ATHLETES.camille, a = from, b = to) => programSessions(user, wid, aid, a, b);

beforeAll(async () => { setDb(await openDatabase()); });

describe('programme d’un élève, vue d’ensemble', () => {
  it('le coach lit les mêmes séances qu’au calendrier, brouillons compris, sans les annulées, dans l’ordre des jours', async () => {
    const { sessions } = await read(USERS.marine);
    const week = (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, from, to)).filter((w) => !w.canceled);
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.map((x) => [x.id, x.localDate, x.title, x.status])).toEqual(week.map((w) => [w.id, w.localDate, w.title, w.status]));
    expect(sessions.every((x) => x.published === (x.status === 'published'))).toBe(true);
    expect(programOverview(sessions).reduce((n, w) => n + w.sessions.length, 0)).toBe(sessions.length);
  });

  it('dit s’il existe des séances avant la période affichée', async () => {
    const { sessions } = await read(USERS.marine);
    const first = sessions[0]!.localDate;
    expect((await read(USERS.marine, WORKSPACE_A, ATHLETES.camille, addDays(sessions.at(-1)!.localDate, 1))).earlier).toBe(true);
    expect((await read(USERS.marine, WORKSPACE_A, ATHLETES.camille, addDays(first, -4000), addDays(first, -3990))).earlier).toBe(false);
  });

  it('le coach d’un autre espace et un autre élève ne lisent rien ; l’élève ne lit jamais un brouillon', async () => {
    expect(await read(USERS.hugo)).toEqual({ sessions: [], earlier: false });
    expect(await read(USERS.hugo, WORKSPACE_B)).toEqual({ sessions: [], earlier: false });
    expect(await read(USERS.noah)).toEqual({ sessions: [], earlier: false });
    expect(await read(USERS.lea)).toEqual({ sessions: [], earlier: false });
    expect((await read(USERS.camille)).sessions.filter((x) => x.status === 'draft')).toEqual([]);
  });
});
