import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { addDays, fromStrava, todayIn } from '@coachos/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, readAs, setDb, systemTx } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { SEED_WORKOUTS } from './db/seed';
import { AppError } from './errors';
import { openSecret, sealSecret, sha256 } from './crypto';
import { saveFeedback } from './commands/feedback';
import { disconnectMyStrava, finishStravaConnect, listMyStravaActivities, myStravaLaps, startStravaConnect, stravaStatus } from './commands/strava';
import { coachWorkout } from './repo/coach';
import { FAKE_INTERVAL_LAPS, fakeActivities, readStravaFault, setStravaApi, stravaApi, StravaError, type StravaApi } from './strava/client';

// D-260 · Strava relié par l’élève : lui seul relie, lit et délie ; jetons chiffrés ; tables fermées aux comptes ;
// seule l’activité choisie pour un retour est gardée et vue par son coach.

const meta = (actorId: string, workspaceId: string = WORKSPACE_A) =>
  ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId, origin: 'https://coachos.exemple' });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const today = todayIn('Europe/Brussels');

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
function conform(route: string, method: string, status: number, body: unknown) {
  const validate = ajv.getSchema(`openapi#/${ptr('paths', route, method, 'responses', String(status), 'content', 'application/json', 'schema')}`)!;
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}

// Faux Strava contrôlé par le test.
const calls: string[] = [];
let failNext: number | StravaError | null = null;
let token = 0;
const api: StravaApi = {
  mode: 'fake',
  authorizeUrl: ({ state, redirectUri }) => `https://strava.test/oauth/mobile/authorize?state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`,
  exchange: async (code) => {
    calls.push('exchange');
    if (code === 'pause') throw new StravaError(403, 'Strava', 'app');
    if (code === 'limite') throw new StravaError(403, 'Strava', 'limit');
    if (code !== 'bon-code') throw new StravaError(400, 'code');
    token += 1;
    return { accessToken: `acces-${token}`, refreshToken: `renouv-${token}`, expiresAt: new Date(Date.now() + 3600_000), athleteId: 77 };
  },
  refresh: async () => {
    calls.push('refresh');
    token += 1;
    return { accessToken: `acces-${token}`, refreshToken: `renouv-${token}`, expiresAt: new Date(Date.now() + 3600_000) };
  },
  deauthorize: async (t) => { calls.push(`retrait:${t}`); },
  activities: async (t, after, before) => {
    calls.push(`liste:${t}`);
    if (failNext) { const s = failNext; failNext = null; throw s instanceof StravaError ? s : new StravaError(s, 'Strava'); }
    return fakeActivities().filter((a) => Date.parse(a.start_date!) / 1000 >= after && Date.parse(a.start_date!) / 1000 < before);
  },
  laps: async (t, id) => {
    calls.push(`tours:${t}:${id}`);
    if (failNext) { const s = failNext; failNext = null; throw s instanceof StravaError ? s : new StravaError(s, 'Strava'); }
    return id === '42' ? FAKE_INTERVAL_LAPS : [];
  },
};

const stateOf = (url: string) => new URL(url).searchParams.get('state')!;
async function link(userId: string, wid: string = WORKSPACE_A) {
  const url = await startStravaConnect(userId, wid, 'https://coachos.exemple');
  return finishStravaConnect({ state: stateOf(url), code: 'bon-code', scope: 'read,activity:read_all', error: null }, userId, randomUUID());
}

beforeAll(async () => {
  setDb(await openDatabase());
  setStravaApi(api);
});
afterAll(() => setStravaApi(undefined));

describe('Strava relié par l’élève (D-260)', () => {
  it('éteint : rien n’est proposé ni possible', async () => {
    setStravaApi(null);
    try {
      expect(await stravaStatus(USERS.camille, WORKSPACE_A)).toEqual({ available: false, connected: false, connectedAt: null });
      expect(await codeOf(startStravaConnect(USERS.camille, WORKSPACE_A, 'https://coachos.exemple'))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
      expect((await finishStravaConnect({ state: 'x', code: 'bon-code', scope: 'activity:read_all', error: null }, null, randomUUID())).outcome).toBe('indisponible');
    } finally {
      setStravaApi(api);
    }
  });

  it('relier : état à usage unique (empreinte seule en base), jetons chiffrés, élève relié', async () => {
    const url = await startStravaConnect(USERS.camille, WORKSPACE_A, 'https://coachos.exemple');
    expect(url).toContain(encodeURIComponent('https://coachos.exemple/api/strava/callback'));
    const state = stateOf(url);
    const stored = await systemTx((tx) => tx.query<{ n: number }>('select count(*)::int as n from public.strava_oauth_states where state_hash = $1', [sha256(state)]));
    expect(stored.rows[0]!.n).toBe(1);
    const r = await finishStravaConnect({ state, code: 'bon-code', scope: 'read,activity:read_all', error: null }, null, randomUUID());
    expect(r).toEqual({ wid: WORKSPACE_A, outcome: 'ok', userId: USERS.camille });
    const row = (await systemTx((tx) => tx.query<{ access_token: string; refresh_token: string; strava_athlete_id: string }>(
      'select access_token, refresh_token, strava_athlete_id from public.strava_connections where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, ATHLETES.camille]))).rows[0]!;
    expect(row.access_token).not.toContain('acces-');
    expect(openSecret(row.access_token)).toMatch(/^acces-/);
    expect(openSecret(row.refresh_token)).toMatch(/^renouv-/);
    expect(Number(row.strava_athlete_id)).toBe(77);
    expect(await stravaStatus(USERS.camille, WORKSPACE_A)).toMatchObject({ available: true, connected: true });
    // Le même état ne sert qu’une fois.
    expect((await finishStravaConnect({ state, code: 'bon-code', scope: 'activity:read_all', error: null }, null, randomUUID())).outcome).toBe('expire');
  });

  it('refus, accès incomplet, état expiré, autre compte, code refusé : rien n’est relié', async () => {
    const start = async () => stateOf(await startStravaConnect(USERS.noah, WORKSPACE_A, 'https://coachos.exemple'));
    const finish = (state: string, o: Partial<{ code: string; scope: string; error: string }>, session: string | null = USERS.noah) =>
      finishStravaConnect({ state, code: o.code ?? 'bon-code', scope: o.scope ?? 'read,activity:read_all', error: o.error ?? null }, session, randomUUID());
    expect((await finish(await start(), { error: 'access_denied' })).outcome).toBe('refuse');
    expect((await finish(await start(), { scope: 'read' })).outcome).toBe('portee');
    expect((await finish(await start(), {}, USERS.camille)).outcome).toBe('erreur');
    expect((await finish(await start(), { code: 'mauvais' })).outcome).toBe('erreur');
    const old = await start();
    await systemTx((tx) => tx.query(`update public.strava_oauth_states set expires_at = now() - interval '1 minute' where state_hash = $1`, [sha256(old)]));
    expect((await finish(old, {})).outcome).toBe('expire');
    expect((await finish('inconnu', {})).outcome).toBe('expire');
    expect((await stravaStatus(USERS.noah, WORKSPACE_A)).connected).toBe(false);
  });

  it('seul l’élève lui-même relie et lit : ni son coach, ni un autre espace', async () => {
    expect(await codeOf(startStravaConnect(USERS.marine, WORKSPACE_A, 'https://coachos.exemple'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(startStravaConnect(USERS.lea, WORKSPACE_A, 'https://coachos.exemple'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(stravaStatus(USERS.marine, WORKSPACE_A))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(listMyStravaActivities(USERS.marine, WORKSPACE_A, addDays(today, -3), today))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(listMyStravaActivities(USERS.hugo, WORKSPACE_B, addDays(today, -3), today))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(disconnectMyStrava(meta(USERS.marine)))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('tables fermées aux comptes : ni l’élève, ni son coach ne lisent jetons ou états', async () => {
    for (const who of [USERS.camille, USERS.marine]) {
      for (const table of ['strava_connections', 'strava_oauth_states']) {
        await expect(readAs(who, (tx) => tx.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/);
      }
    }
  });

  it('liste : ses activités des jours demandés, lues en direct, conformes au contrat ; jeton renouvelé au besoin', async () => {
    calls.length = 0;
    const r = await listMyStravaActivities(USERS.camille, WORKSPACE_A, addDays(today, -3), addDays(today, 1));
    conform('/workspaces/{wid}/strava/activities', 'get', 200, r.body);
    const list = (r.body as { activities: { format: string; name: string; externalId: string; distanceM: number | null }[] }).activities;
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.every((a) => a.format === 'strava' && /^[0-9]+$/.test(a.externalId) && a.name)).toBe(true);
    expect(list.map((a) => a.name)).not.toContain('Sortie longue'); // il y a 5 jours : hors des jours demandés
    expect(calls).toEqual([expect.stringMatching(/^liste:acces-/)]);
    // Rien n’est gardé : la liste ne laisse aucune trace en base.
    expect((await systemTx((tx) => tx.query('select 1 from public.workout_activities where format = $1', ['strava']))).rows).toHaveLength(0);
    // Jeton expiré : renouvelé chez Strava, puis utilisé.
    await systemTx((tx) => tx.query(`update public.strava_connections set expires_at = now() where athlete_id = $1`, [ATHLETES.camille]));
    calls.length = 0;
    await listMyStravaActivities(USERS.camille, WORKSPACE_A, today, today);
    expect(calls[0]).toBe('refresh');
    expect(calls[1]).toMatch(/^liste:acces-/);
    expect(await codeOf(listMyStravaActivities(USERS.camille, WORKSPACE_A, 'hier', today))).toBe('INVALID_FIELDS');
    expect(await codeOf(listMyStravaActivities(USERS.camille, WORKSPACE_A, addDays(today, -20), today))).toBe('INVALID_FIELDS');
    expect(await codeOf(listMyStravaActivities(USERS.noah, WORKSPACE_A, today, today))).toBe('CONFLICT_OR_QUOTA');
    failNext = 503;
    expect(await codeOf(listMyStravaActivities(USERS.camille, WORKSPACE_A, today, today))).toBe('TEMPORARILY_UNAVAILABLE');
    expect((await stravaStatus(USERS.camille, WORKSPACE_A)).connected).toBe(true);
  });

  it('retour : l’activité choisie est gardée (identifiant, dénivelé) et vue par son coach', async () => {
    const run = fromStrava(fakeActivities()[0]!)!.activity;
    const r = await saveFeedback({ ...meta(USERS.camille), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleToday } as never, {
      publishedRevision: 1, state: 'completed', durationSeconds: run.seconds, distanceM: run.distanceM, measureFile: 'strava', activities: [run],
    });
    expect(r.status).toBe(200);
    const fb = (await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, SEED_WORKOUTS.camilleToday))!.feedback!;
    expect(fb.measureFile).toBe('strava');
    expect(fb.activities).toEqual([expect.objectContaining({ format: 'strava', externalId: run.externalId, elevationM: 64, distanceM: 8123 })]);
  });

  it('décision 2026-12-10-blocs-de-seance : les tours d’une activité, lus en direct, gardés avec elle, à l’élève seul', async () => {
    calls.length = 0;
    const r = await myStravaLaps(USERS.camille, WORKSPACE_A, '42');
    conform('/workspaces/{wid}/strava/activities/{id}/laps', 'get', 200, r.body);
    const laps = (r.body as { laps: { seconds: number; distanceM: number | null }[] }).laps;
    expect(laps).toHaveLength(7);
    expect(laps[1]).toEqual({ seconds: 232, distanceM: 1000 });
    expect(calls).toEqual([expect.stringMatching(/^tours:acces-.*:42$/)]);
    expect((await myStravaLaps(USERS.camille, WORKSPACE_A, '43')).body).toEqual({ laps: [] });
    expect(await codeOf(myStravaLaps(USERS.camille, WORKSPACE_A, 'abc'))).toBe('INVALID_FIELDS');
    expect(await codeOf(myStravaLaps(USERS.noah, WORKSPACE_A, '42'))).toBe('CONFLICT_OR_QUOTA');
    expect(await codeOf(myStravaLaps(USERS.marine, WORKSPACE_A, '42'))).toBe('RESOURCE_NOT_VISIBLE');
    failNext = 404;
    expect((await myStravaLaps(USERS.camille, WORKSPACE_A, '42')).body).toEqual({ laps: [] });
    // Gardés avec l’activité choisie : le coach les lit.
    const intervals = fakeActivities().find((a) => a.name === 'Fractionné 3 × 1000')!;
    const run = { ...fromStrava(intervals)!.activity, laps };
    const fbRev = (await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, SEED_WORKOUTS.camilleToday))!.feedback!.revision;
    const saved = await saveFeedback({ ...meta(USERS.camille), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleToday } as never, {
      publishedRevision: 1, expectedRevision: fbRev, state: 'completed', durationSeconds: run.seconds, distanceM: run.distanceM, measureFile: 'strava', activities: [run],
    });
    expect(saved.status).toBe(200);
    const fb = (await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, SEED_WORKOUTS.camilleToday))!.feedback!;
    expect(fb.activities.map((a) => a.laps.length)).toEqual([7]);
  });

  it('accès retiré depuis Strava : le lien est effacé et l’élève est invité à relier à nouveau', async () => {
    await link(USERS.noah);
    failNext = 401;
    const e = await listMyStravaActivities(USERS.noah, WORKSPACE_A, today, today).catch((x: AppError) => x);
    expect(e).toMatchObject({ code: 'CONFLICT_OR_QUOTA' });
    expect((e as AppError).message).toMatch(/Relie ton compte à nouveau/);
    expect((await stravaStatus(USERS.noah, WORKSPACE_A)).connected).toBe(false);
  });

  it('décision 2026-12-30-strava-en-pause : Strava refuse CoachOS, le lien de l’élève reste et le message le dit', async () => {
    await link(USERS.noah);
    // Même avec un statut 401, un refus qui vise l’application n’efface pas le lien.
    for (const [refusal, words] of [['app', /mis en pause l’accès de CoachOS/], ['limit', /nombre d’élèves que Strava autorise/]] as const) {
      for (const read of [() => listMyStravaActivities(USERS.noah, WORKSPACE_A, today, today), () => myStravaLaps(USERS.noah, WORKSPACE_A, '42')]) {
        failNext = new StravaError(401, 'Strava', refusal);
        const e = await read().catch((x: AppError) => x);
        expect(e).toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' });
        expect((e as AppError).message).toMatch(words);
      }
    }
    expect((await stravaStatus(USERS.noah, WORKSPACE_A)).connected).toBe(true);
    // L’accès revient : le même lien resert, sans relier à nouveau.
    expect((await listMyStravaActivities(USERS.noah, WORKSPACE_A, today, today)).status).toBe(200);
    await disconnectMyStrava(meta(USERS.noah));
    // En reliant : le refus est nommé, rien n’est gardé.
    for (const [code, outcome] of [['pause', 'pause'], ['limite', 'limite']] as const) {
      const state = stateOf(await startStravaConnect(USERS.noah, WORKSPACE_A, 'https://coachos.exemple'));
      expect((await finishStravaConnect({ state, code, scope: 'activity:read_all', error: null }, USERS.noah, randomUUID())).outcome).toBe(outcome);
    }
    expect((await stravaStatus(USERS.noah, WORKSPACE_A)).connected).toBe(false);
  });

  it('réponse d’erreur de Strava : application, limite, ou ce compte', async () => {
    const fault = (status: number, resource: string, field: string, code: string, message = 'Forbidden') => readStravaFault(status, { message, errors: [{ resource, field, code }] });
    expect(fault(403, 'Application', 'Status', 'Inactive')).toEqual({ refusal: 'app', detail: 'Application/Status/Inactive' });
    expect(fault(401, 'Application', 'client_id', 'invalid').refusal).toBe('app');
    expect(fault(403, 'Athlete', '', 'Limit of connected athletes exceeded').refusal).toBe('limit');
    expect(fault(401, 'Athlete', 'access_token', 'invalid', 'Authorization Error').refusal).toBeNull();
    expect(fault(400, 'RefreshToken', 'refresh_token', 'invalid', 'Bad Request').refusal).toBeNull();
    expect(fault(429, 'Application', 'rate limit', 'exceeded').refusal).toBeNull();
    expect(readStravaFault(502, null)).toEqual({ refusal: null, detail: '' });
    // Le vrai client lit cette réponse et garde le motif.
    setStravaApi(undefined);
    const real = globalThis.fetch;
    const warn = console.warn;
    const logged: string[] = [];
    try {
      console.warn = (x: string) => { logged.push(x); };
      globalThis.fetch = (async () => new Response(JSON.stringify({ message: 'Forbidden', errors: [{ resource: 'Application', field: 'Status', code: 'Inactive' }] }), { status: 403 })) as typeof fetch;
      const live = stravaApi({ STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'secret-essai' })!;
      await expect(live.activities('jeton-essai', 1, 2)).rejects.toMatchObject({ status: 403, refusal: 'app' });
      expect(logged).toHaveLength(1);
      expect(logged[0]).toContain('Application/Status/Inactive');
      expect(logged[0]).not.toMatch(/secret-essai|jeton-essai/);
    } finally {
      globalThis.fetch = real;
      console.warn = warn;
      setStravaApi(api);
    }
  });

  it('délier : lien effacé, accès retiré chez Strava, retours gardés ; deux fois sans erreur', async () => {
    const before = (await systemTx((tx) => tx.query<{ access_token: string }>('select access_token from public.strava_connections where athlete_id = $1', [ATHLETES.camille]))).rows[0]!;
    calls.length = 0;
    const r = await disconnectMyStrava(meta(USERS.camille));
    conform('/workspaces/{wid}/strava', 'delete', 200, r.body);
    expect(calls).toEqual([`retrait:${openSecret(before.access_token)}`]);
    expect((await stravaStatus(USERS.camille, WORKSPACE_A)).connected).toBe(false);
    expect((await disconnectMyStrava(meta(USERS.camille))).status).toBe(200);
    expect(calls).toHaveLength(1);
    expect((await coachWorkout(USERS.marine, WORKSPACE_A, ATHLETES.camille, SEED_WORKOUTS.camilleToday))!.feedback!.activities).toHaveLength(1);
    // Journal sans contenu : relier et délier sont tracés.
    const log = await commandAs(USERS.marine, (tx) => tx.query<{ action: string }>(`select action from public.audit_logs where action like 'strava.%' and target_id = $1 order by created_at`, [ATHLETES.camille]));
    expect(log.rows.map((x) => x.action)).toEqual(['strava.connect', 'strava.disconnect']);
  });

  it('chiffrement : un jeton altéré ou d’une autre forme ne s’ouvre pas', () => {
    const s = sealSecret('secret');
    expect(openSecret(s)).toBe('secret');
    expect(openSecret(`${s.slice(0, -2)}AA`)).toBeNull();
    expect(openSecret('en-clair')).toBeNull();
  });
});
