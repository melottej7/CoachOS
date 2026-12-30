import type { StravaRawActivity, StravaRawLap } from '@coachos/domain';
import { demoAuthEnabled } from '../auth/session';

/**
 * D-260 · Strava, par son API web (OAuth 2, jetons côté serveur seulement). Trois modes :
 * - « live » : `STRAVA_CLIENT_ID` et `STRAVA_CLIENT_SECRET` réglés (application Strava créée par le fondateur) ;
 * - « fake » : démonstration locale et parcours de bout en bout, un faux Strava (`/api/dev/strava/authorize`) ;
 * - « off » : rien de réglé, en production comme ailleurs. L’élève ne voit alors aucune mention de Strava.
 * `STRAVA_API_BASE` ne sert qu’aux essais ; par défaut, https://www.strava.com.
 */

type Env = Record<string, string | undefined>;

export const STRAVA_SCOPE = 'read,activity:read_all';

export interface StravaTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export interface StravaGrant extends StravaTokens {
  athleteId: number;
}

export interface StravaApi {
  mode: 'live' | 'fake';
  authorizeUrl(p: { state: string; redirectUri: string; origin: string }): string;
  exchange(code: string): Promise<StravaGrant>;
  refresh(refreshToken: string): Promise<StravaTokens>;
  deauthorize(accessToken: string): Promise<void>;
  activities(accessToken: string, after: number, before: number): Promise<StravaRawActivity[]>;
  /** Décision 2026-12-10-blocs-de-seance : les tours d’une activité de l’élève. */
  laps(accessToken: string, activityId: string): Promise<StravaRawLap[]>;
}

/**
 * Décision 2026-12-30-strava-en-pause : à qui s’adresse le refus de Strava ?
 * - « app » : CoachOS lui-même (application mise en pause, par exemple quand l’abonnement Strava de son propriétaire s’arrête) ;
 * - « limit » : trop d’élèves reliés pour l’accès accordé à CoachOS ;
 * - null : ce compte-là, ou une panne passagère.
 */
export type StravaRefusal = 'app' | 'limit' | null;

export class StravaError extends Error {
  constructor(public status: number, message: string, public refusal: StravaRefusal = null) { super(message); this.name = 'StravaError'; }
}

/** Lit la réponse d’erreur de Strava : `{ message, errors: [{ resource, field, code }] }`. Le détail journalisé est court et sans donnée d’élève. */
export function readStravaFault(status: number, json: unknown): { refusal: StravaRefusal; detail: string } {
  const body = (json && typeof json === 'object' ? json : {}) as { message?: unknown; errors?: unknown };
  const word = (v: unknown) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _:-]/gu, '').slice(0, 60) : '');
  const errors = (Array.isArray(body.errors) ? body.errors : []).slice(0, 3)
    .map((e: { resource?: unknown; field?: unknown; code?: unknown } | null) => ({ resource: word(e?.resource), field: word(e?.field), code: word(e?.code) }));
  const detail = errors.map((e) => `${e.resource}/${e.field}/${e.code}`).join(', ') || word(body.message);
  if (status === 429 || status >= 500) return { refusal: null, detail };
  const said = `${word(body.message)} ${errors.map((e) => `${e.field} ${e.code}`).join(' ')}`;
  if (/limit/i.test(said) && /athlete/i.test(said)) return { refusal: 'limit', detail };
  if (status === 403 || errors.some((e) => e.resource === 'Application')) return { refusal: 'app', detail };
  return { refusal: null, detail };
}

let override: StravaApi | null | undefined;
/** Essais : remplace le client (null = Strava éteint ; undefined = réglage normal). */
export function setStravaApi(api: StravaApi | null | undefined) { override = api; }

export function stravaApi(env: Env = process.env): StravaApi | null {
  if (override !== undefined) return override;
  const id = (env.STRAVA_CLIENT_ID ?? '').trim();
  const secret = (env.STRAVA_CLIENT_SECRET ?? '').trim();
  if (id && secret) return liveStrava(id, secret, (env.STRAVA_API_BASE ?? 'https://www.strava.com').replace(/\/+$/, ''));
  if (demoAuthEnabled()) return fakeStrava();
  return null;
}

function grantOf(json: Record<string, unknown>): StravaTokens {
  const access = typeof json.access_token === 'string' ? json.access_token : '';
  const refresh = typeof json.refresh_token === 'string' ? json.refresh_token : '';
  const expires = typeof json.expires_at === 'number' ? json.expires_at : 0;
  if (!access || !refresh || !expires) throw new StravaError(502, 'Réponse de Strava incomplète');
  return { accessToken: access, refreshToken: refresh, expiresAt: new Date(expires * 1000) };
}

function liveStrava(clientId: string, clientSecret: string, base: string): StravaApi {
  async function call(path: string, init: RequestInit): Promise<unknown> {
    const res = await fetch(`${base}${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const { refusal, detail } = readStravaFault(res.status, json);
      console.warn(JSON.stringify({ module: 'strava', code: 'STRAVA_REFUSED', status: res.status, refusal, detail }));
      throw new StravaError(res.status, `Strava ${res.status}`, refusal);
    }
    return json;
  }
  const form = (data: Record<string, string>) => ({
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(data).toString(),
  });
  return {
    mode: 'live',
    authorizeUrl: ({ state, redirectUri }) => {
      // Version « mobile » : ouvre l’app Strava si elle est installée, sinon la page web de Strava (comme Foulée).
      const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', approval_prompt: 'auto', scope: STRAVA_SCOPE, state });
      return `${base}/oauth/mobile/authorize?${q.toString()}`;
    },
    exchange: async (code) => {
      const json = (await call('/oauth/token', form({ client_id: clientId, client_secret: clientSecret, code, grant_type: 'authorization_code' }))) as Record<string, unknown>;
      const athlete = json.athlete as { id?: unknown } | undefined;
      const athleteId = typeof athlete?.id === 'number' ? athlete.id : 0;
      if (!athleteId) throw new StravaError(502, 'Réponse de Strava sans athlète');
      return { ...grantOf(json), athleteId };
    },
    refresh: async (refreshToken) => grantOf((await call('/oauth/token', form({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }))) as Record<string, unknown>),
    deauthorize: async (accessToken) => { await call('/oauth/deauthorize', form({ access_token: accessToken })); },
    activities: async (accessToken, after, before) => {
      const q = new URLSearchParams({ after: String(after), before: String(before), per_page: '100' });
      const json = await call(`/api/v3/athlete/activities?${q.toString()}`, { headers: { authorization: `Bearer ${accessToken}` } });
      return Array.isArray(json) ? (json as StravaRawActivity[]) : [];
    },
    laps: async (accessToken, activityId) => {
      const json = await call(`/api/v3/activities/${encodeURIComponent(activityId)}/laps`, { headers: { authorization: `Bearer ${accessToken}` } });
      return Array.isArray(json) ? (json as StravaRawLap[]) : [];
    },
  };
}

// ---------- Faux Strava (démonstration et essais, jamais en production) ----------

export const FAKE_STRAVA_CODE = 'demo-ok';

/** Activités fictives autour d’aujourd’hui : une course ce matin, du vélo hier, un trail il y a trois jours… */
export function fakeActivities(now: Date = new Date()): StravaRawActivity[] {
  const day = (n: number, h: number, m: number) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n, h, m));
    return d.toISOString().replace('.000Z', 'Z');
  };
  const stamp = (n: number) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  };
  return [
    { id: Number(`${stamp(0)}1`), name: 'Footing du matin', sport_type: 'Run', start_date: day(0, 6, 30), moving_time: 2712, elapsed_time: 2790, distance: 8123.4, total_elevation_gain: 64 },
    { id: Number(`${stamp(1)}1`), name: 'Sortie vélo', sport_type: 'Ride', start_date: day(1, 16, 10), moving_time: 4860, elapsed_time: 5100, distance: 32410, total_elevation_gain: 310 },
    { id: Number(`${stamp(2)}2`), name: 'Fractionné 3 × 1000', sport_type: 'Run', start_date: day(2, 17, 30), moving_time: 2460, elapsed_time: 2520, distance: 7330, total_elevation_gain: 12 },
    { id: Number(`${stamp(2)}1`), name: 'Récup', sport_type: 'Run', start_date: day(2, 6, 45), moving_time: 1925, elapsed_time: 1960, distance: 5602, total_elevation_gain: 22 },
    { id: Number(`${stamp(3)}1`), name: 'Trail des crêtes', sport_type: 'TrailRun', start_date: day(3, 8, 0), moving_time: 3900, elapsed_time: 4300, distance: 10230, total_elevation_gain: 420 },
    { id: Number(`${stamp(5)}1`), name: 'Sortie longue', sport_type: 'Run', start_date: day(5, 7, 15), moving_time: 4020, elapsed_time: 4100, distance: 13050, total_elevation_gain: 95 },
  ];
}

/** Tours de « Fractionné 3 × 1000 » : échauffement, trois 1000 m vers 3:50 avec 2 min de récupération, retour au calme. */
export const FAKE_INTERVAL_LAPS: StravaRawLap[] = [
  { moving_time: 900, distance: 2500 }, { moving_time: 232, distance: 1000 }, { moving_time: 120, distance: 300 },
  { moving_time: 229, distance: 1000 }, { moving_time: 120, distance: 310 }, { moving_time: 231, distance: 1000 }, { moving_time: 628, distance: 1220 },
];

function fakeStrava(): StravaApi {
  const tokens = (): StravaTokens => ({ accessToken: `demo-access-${Date.now()}`, refreshToken: 'demo-refresh', expiresAt: new Date(Date.now() + 6 * 3600_000) });
  return {
    mode: 'fake',
    authorizeUrl: ({ state, redirectUri, origin }) => `${origin}/api/dev/strava/authorize?${new URLSearchParams({ state, redirect_uri: redirectUri, scope: STRAVA_SCOPE }).toString()}`,
    exchange: async (code) => {
      if (code !== FAKE_STRAVA_CODE) throw new StravaError(400, 'Code inconnu');
      return { ...tokens(), athleteId: 4242 };
    },
    refresh: async () => tokens(),
    deauthorize: async () => {},
    activities: async (_token, after, before) => fakeActivities().filter((a) => {
      const t = Date.parse(a.start_date!) / 1000;
      return t >= after && t < before;
    }),
    laps: async (_token, activityId) => (activityId.endsWith('2') ? FAKE_INTERVAL_LAPS : []),
  };
}
