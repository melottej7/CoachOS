import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, readAs, setDb, systemTx } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { createAppointment } from './commands/tasks';
import {
  athleteBusy, disconnectMyGoogleCalendar, finishGoogleConnect, googleCalendarStatus, myBusy, startGoogleConnect,
  syncGoogleCalendar, syncGoogleForAthlete, syncMyGoogleCalendar,
} from './commands/google-calendar';
import { fakeGoogle, fakeGoogleDelete, fakeGoogleMove, fakeGoogleState, GOOGLE_SCOPES, setGoogleApi } from './google/client';

// décision 2026-12-12-google-agenda · Google Agenda dans les deux sens : chacun relie son compte ; l’agenda « CoachOS » reçoit ce que la personne
// voit ; un déplacement fait dans Google revient selon les règles de l’écran, sinon il est remis ; tables fermées.

const ORIGIN = 'https://coachos.exemple';
const meta = (actorId: string, workspaceId: string = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const today = todayIn(TIME_ZONE);
const scope = GOOGLE_SCOPES.join(' ');

async function connect(userId: string, wid = WORKSPACE_A) {
  const url = new URL(await startGoogleConnect(userId, wid, ORIGIN));
  return finishGoogleConnect({ state: url.searchParams.get('state'), code: 'demo-ok', scope, error: null }, userId, ORIGIN, randomUUID());
}
const conn = (userId: string) => systemTx(async (tx) => (await tx.query<{ calendar_id: string; access_token: string; refresh_token: string; role: string }>(
  'select calendar_id, access_token, refresh_token, role from public.google_calendar_connections where workspace_id = $1 and user_id = $2', [WORKSPACE_A, userId])).rows[0]);
const eventsOf = (cal: string) => [...(fakeGoogleState().calendars.get(cal)?.events.values() ?? [])].filter((e) => e.status !== 'cancelled');
const linkOf = (userId: string, kind: string, id: string) => systemTx(async (tx) => (await tx.query<{ event_id: string; pushed_start: string }>(
  'select event_id, pushed_start from public.google_event_links where workspace_id = $1 and user_id = $2 and object_kind = $3 and object_id = $4', [WORKSPACE_A, userId, kind, id])).rows[0]);
const publishedDate = (id: string) => systemTx(async (tx) => (await tx.query<{ d: string }>(
  `select to_char(r.local_date, 'YYYY-MM-DD') as d from public.workouts w join public.workout_revisions r
     on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
   where w.workspace_id = $1 and w.id = $2`, [WORKSPACE_A, id])).rows[0]!.d);

beforeAll(async () => {
  setDb(await openDatabase());
});
afterAll(() => setGoogleApi(undefined));

describe('décision 2026-12-12-google-agenda · Google Agenda éteint', () => {
  it('sans clés : indisponible, rien ne part', async () => {
    setGoogleApi(null);
    expect(await googleCalendarStatus(USERS.camille, WORKSPACE_A)).toMatchObject({ available: false, connected: false });
    expect(await codeOf(startGoogleConnect(USERS.camille, WORKSPACE_A, ORIGIN))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toBeNull();
  });
});

describe('décision 2026-12-12-google-agenda · Google Agenda relié', () => {
  let camilleCal = '';
  let marineCal = '';

  beforeAll(() => setGoogleApi(fakeGoogle()));

  it('relier : élève et coach de l’espace seulement ; état à usage unique ; portée exigée', async () => {
    expect(await codeOf(startGoogleConnect(USERS.hugo, WORKSPACE_A, ORIGIN))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(startGoogleConnect(USERS.lea, WORKSPACE_A, ORIGIN))).toBe('RESOURCE_NOT_VISIBLE');
    // Portée décochée chez Google.
    let url = new URL(await startGoogleConnect(USERS.camille, WORKSPACE_A, ORIGIN));
    expect((await finishGoogleConnect({ state: url.searchParams.get('state'), code: 'demo-ok', scope: 'openid email', error: null }, USERS.camille, ORIGIN, randomUUID())).outcome).toBe('portee');
    // Session d’un autre compte dans ce navigateur.
    url = new URL(await startGoogleConnect(USERS.camille, WORKSPACE_A, ORIGIN));
    const state = url.searchParams.get('state');
    expect((await finishGoogleConnect({ state, code: 'demo-ok', scope, error: null }, USERS.noah, ORIGIN, randomUUID())).outcome).toBe('erreur');
    // L’état ne sert qu’une fois.
    expect((await finishGoogleConnect({ state, code: 'demo-ok', scope, error: null }, USERS.camille, ORIGIN, randomUUID())).outcome).toBe('expire');
    expect((await connect(USERS.camille)).outcome).toBe('ok');
    expect(await googleCalendarStatus(USERS.camille, WORKSPACE_A)).toMatchObject({ available: true, connected: true, account: 'demo@gmail.test', problem: null });
    expect(await googleCalendarStatus(USERS.noah, WORKSPACE_A)).toMatchObject({ available: true, connected: false });
  });

  it('jetons chiffrés ; tables fermées aux comptes', async () => {
    const c = (await conn(USERS.camille))!;
    expect(c.role).toBe('athlete');
    expect(c.access_token.startsWith('v1.')).toBe(true);
    expect(c.refresh_token).not.toContain('demo-refresh');
    camilleCal = c.calendar_id;
    for (const t of ['google_calendar_connections', 'google_event_links', 'google_oauth_states']) {
      await expect(readAs(USERS.camille, (tx) => tx.query(`select * from public.${t}`))).rejects.toThrow();
      await expect(readAs(USERS.marine, (tx) => tx.query(`select * from public.${t}`))).rejects.toThrow();
    }
  });

  it('vers Google : les séances publiées de l’élève, rien d’un autre élève', async () => {
    const evs = eventsOf(camilleCal);
    expect(evs.length).toBeGreaterThan(0);
    const ids = new Set(evs.map((e) => e.privateProps.coachosId));
    const others = await systemTx(async (tx) => (await tx.query<{ id: string }>('select id from public.workouts where workspace_id = $1 and athlete_id <> $2', [WORKSPACE_A, ATHLETES.camille])).rows);
    for (const o of others) expect(ids.has(o.id)).toBe(false);
    expect(evs.every((e) => e.start && 'date' in e.start)).toBe(true);
    // Une deuxième synchronisation sans changement n’écrit rien.
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toMatchObject({ pushed: 0, removed: 0, pulled: 0 });
    // Trop tôt sans « force » : rien.
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille)).toBeNull();
  });

  it('depuis Google : l’élève déplace sa séance, CoachOS suit ; trop loin, elle est remise', async () => {
    const free = await systemTx(async (tx) => (await tx.query<{ id: string }>(
      `select w.id from public.workouts w join public.workout_revisions r
         on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
       where w.workspace_id = $1 and w.athlete_id = $2 and w.working_revision = w.published_revision and not r.canceled and r.local_date >= $3::date
         and not exists (select 1 from public.workout_results x where x.workspace_id = w.workspace_id and x.workout_id = w.id)
       order by r.local_date limit 1`, [WORKSPACE_A, ATHLETES.camille, today])).rows[0]!.id);
    const before = await publishedDate(free);
    const link = (await linkOf(USERS.camille, 'workout', free))!;
    const target = addDays(before as never, 1);
    fakeGoogleMove(camilleCal, link.event_id, { date: target }, { date: addDays(target, 1) });
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toMatchObject({ pulled: 1 });
    expect(await publishedDate(free)).toBe(target);
    expect((await linkOf(USERS.camille, 'workout', free))!.pushed_start).toBe(target);
    // Le coach le voit comme un déplacement de l’élève (D-258).
    const moved = await systemTx(async (tx) => (await tx.query<{ moved_by_athlete: boolean }>('select moved_by_athlete from public.workouts where workspace_id = $1 and id = $2', [WORKSPACE_A, free])).rows[0]!);
    expect(moved.moved_by_athlete).toBe(true);

    // Au-delà de 60 jours : refusé, l’événement revient à sa date.
    const far = addDays(today, 90);
    const l2 = (await linkOf(USERS.camille, 'workout', free))!;
    fakeGoogleMove(camilleCal, l2.event_id, { date: far }, { date: addDays(far, 1) });
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toMatchObject({ pulled: 0, restored: 1 });
    expect(await publishedDate(free)).toBe(target);
    const ev = fakeGoogleState().calendars.get(camilleCal)!.events.get(l2.event_id)!;
    expect(ev.start).toEqual({ date: target });

    // Supprimée dans Google : remise (CoachOS reste la référence).
    fakeGoogleDelete(camilleCal, l2.event_id);
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toMatchObject({ restored: 1 });
    const l3 = (await linkOf(USERS.camille, 'workout', free))!;
    expect(l3.event_id).not.toBe(l2.event_id);
    expect(fakeGoogleState().calendars.get(camilleCal)!.events.get(l3.event_id)!.status).toBe('confirmed');
  });

  it('coach : ses rendez-vous dans Google ; déplacé dans Google, l’heure suit ; rien chez l’élève', async () => {
    expect((await connect(USERS.marine)).outcome).toBe('ok');
    marineCal = (await conn(USERS.marine))!.calendar_id;
    const day = addDays(today, 3);
    const r = await createAppointment(meta(USERS.marine), { athleteId: ATHLETES.camille, title: 'Point mensuel', kind: 'call', startsLocal: `${day}T10:00`, timeZone: TIME_ZONE, durationMin: 30, videoUrl: null, prepNotes: null, notify: false });
    const apptId = (r.body as { item: { id: string } }).item.id;
    await syncGoogleCalendar(WORKSPACE_A, USERS.marine, { force: true });
    await syncGoogleForAthlete(WORKSPACE_A, ATHLETES.camille);
    const mine = (await linkOf(USERS.marine, 'appointment', apptId))!;
    expect(mine).toBeTruthy();
    expect(fakeGoogleState().calendars.get(marineCal)!.events.get(mine.event_id)!.summary).toBe('Point mensuel · Camille Laurent');
    // L’élève ne lit pas les rendez-vous dans CoachOS (il les reçoit par message) : pas dans son Google non plus.
    expect(await linkOf(USERS.camille, 'appointment', apptId)).toBeUndefined();
    // Le coach le décale d’une heure et l’allonge à 45 minutes dans Google.
    const s = new Date(mine.pushed_start).getTime() + 3600_000;
    fakeGoogleMove(marineCal, mine.event_id, { dateTime: new Date(s).toISOString() }, { dateTime: new Date(s + 45 * 60_000).toISOString() });
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.marine, { force: true })).toMatchObject({ pulled: 1 });
    const a = await systemTx(async (tx) => (await tx.query<{ starts_at: Date; duration_min: number }>('select starts_at, duration_min from public.appointments where workspace_id = $1 and id = $2', [WORKSPACE_A, apptId])).rows[0]!);
    expect(new Date(a.starts_at).getTime()).toBe(s);
    expect(a.duration_min).toBe(45);
    // Les séances de l’élève ne vont pas dans l’agenda du coach.
    expect(eventsOf(marineCal).some((e) => e.privateProps.coachosKind === 'workout')).toBe(false);
  });

  it('plages occupées : le coach voit celles de son élève ; un autre coach, non ; ni titre ni détail', async () => {
    const to = addDays(today, 13);
    const busy = await athleteBusy(USERS.marine, WORKSPACE_A, ATHLETES.camille, today, to);
    expect(busy.size).toBeGreaterThan(0);
    const line = [...busy.values()][0]![0]!;
    expect(Object.keys(line).sort()).toEqual(['date', 'from', 'to']);
    expect((await athleteBusy(USERS.hugo, WORKSPACE_A, ATHLETES.camille, today, to)).size).toBe(0);
    expect((await athleteBusy(USERS.noah, WORKSPACE_A, ATHLETES.camille, today, to)).size).toBe(0);
    expect((await myBusy(USERS.marine, WORKSPACE_A, TIME_ZONE, today, to)).size).toBeGreaterThan(0);
  });

  it('synchroniser et délier : la personne seule ; accès retiré, plus rien ne part', async () => {
    expect(await codeOf(syncMyGoogleCalendar(meta(USERS.hugo)))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(syncMyGoogleCalendar(meta(USERS.noah)))).toBe('CONFLICT_OR_QUOTA');
    expect((await syncMyGoogleCalendar(meta(USERS.camille))).body).toMatchObject({ synced: true });
    expect(await codeOf(disconnectMyGoogleCalendar(meta(USERS.hugo)))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(disconnectMyGoogleCalendar(meta(USERS.lea, WORKSPACE_B)))).toBe('OK');
    expect(await conn(USERS.camille)).toBeTruthy();
    await disconnectMyGoogleCalendar(meta(USERS.camille));
    expect(await conn(USERS.camille)).toBeUndefined();
    expect(await systemTx(async (tx) => (await tx.query('select 1 from public.google_event_links where workspace_id = $1 and user_id = $2', [WORKSPACE_A, USERS.camille])).rows.length)).toBe(0);
    expect(await syncGoogleCalendar(WORKSPACE_A, USERS.camille, { force: true })).toBeNull();
    expect((await athleteBusy(USERS.marine, WORKSPACE_A, ATHLETES.camille, today, addDays(today, 13))).size).toBe(0);
  });
});

describe('Google Agenda · contrat', () => {
  it('les deux routes sont décrites, réponses conformes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { repoRoot } = await import('./db/migrate');
    const Ajv2020 = (await import('ajv/dist/2020.js')).default;
    const addFormats = (await import('ajv-formats')).default;
    const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    addFormats(ajv);
    ajv.addSchema(spec, 'openapi');
    const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
    const check = (route: string, method: string, body: unknown) => {
      const v = ajv.getSchema(`openapi#/${ptr('paths', route, method, 'responses', '200', 'content', 'application/json', 'schema')}`)!;
      expect(v(body), JSON.stringify(v.errors)).toBe(true);
    };
    setGoogleApi(fakeGoogle());
    expect((await connect(USERS.noah)).outcome).toBe('ok');
    check('/workspaces/{wid}/google-calendar/sync', 'post', (await syncMyGoogleCalendar(meta(USERS.noah))).body);
    check('/workspaces/{wid}/google-calendar', 'delete', (await disconnectMyGoogleCalendar(meta(USERS.noah))).body);
  });
});

describe('Google Agenda · plages occupées de toute la semaine en cours', () => {
  it('un dimanche, les plages du mardi de la même semaine restent lues', async () => {
    const { weekStart } = await import('@coachos/domain');
    let asked = '';
    const base = fakeGoogle();
    setGoogleApi({ ...base, freeBusy: async (t, a, b) => { asked = a; return base.freeBusy(t, a, b); } });
    expect((await connect(USERS.noah)).outcome).toBe('ok');
    expect(asked.slice(0, 10)).toBe(weekStart(today));
    await disconnectMyGoogleCalendar(meta(USERS.noah));
    setGoogleApi(fakeGoogle());
  });
});
