import { demoAuthEnabled } from '../auth/session';

/**
 * décision 2026-12-12-google-agenda · Google Agenda, par l’API web de Google (OAuth 2, jetons côté serveur seulement). Trois modes, comme Strava :
 * - « live » : `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` réglés (application Google créée par le fondateur) ;
 * - « fake » : démonstration locale et parcours de bout en bout, un faux Google (`/api/dev/google/authorize`) ;
 * - « off » : rien de réglé. Personne ne voit alors de mention de Google Agenda.
 * Portées : un agenda créé par CoachOS (`calendar.app.created`) et les plages occupées (`calendar.freebusy`). CoachOS
 * ne lit jamais le contenu des autres agendas de la personne.
 */

type Env = Record<string, string | undefined>;

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.freebusy',
];
export const REQUIRED_SCOPES = GOOGLE_SCOPES.slice(2);

export interface GoogleTokens { accessToken: string; refreshToken: string | null; expiresAt: Date }
export interface GoogleGrant extends GoogleTokens { account: string; scope: string }

export type EventTime = { date: string } | { dateTime: string; timeZone?: string };
export interface GoogleEventInput {
  summary: string;
  description: string;
  start: EventTime;
  end: EventTime;
  /** Lien entre l’événement et l’objet de CoachOS, invisible pour la personne. */
  privateProps: { coachosKind: string; coachosId: string };
}
export interface GoogleEvent {
  id: string;
  status: 'confirmed' | 'tentative' | 'cancelled';
  summary?: string;
  start?: EventTime;
  end?: EventTime;
  privateProps: Record<string, string>;
}
export interface BusyBlock { start: string; end: string }

export interface GoogleApi {
  mode: 'live' | 'fake';
  authorizeUrl(p: { state: string; redirectUri: string; origin: string; hint?: string }): string;
  exchange(code: string, redirectUri: string): Promise<GoogleGrant>;
  refresh(refreshToken: string): Promise<GoogleTokens>;
  revoke(token: string): Promise<void>;
  createCalendar(token: string, summary: string, timeZone: string): Promise<string>;
  /** Changements depuis `syncToken` ; sans lui, tout depuis `timeMin`. 410 : jeton périmé, tout relire. */
  listEvents(token: string, calendarId: string, p: { syncToken: string | null; timeMin: string }): Promise<{ events: GoogleEvent[]; nextSyncToken: string | null }>;
  insertEvent(token: string, calendarId: string, ev: GoogleEventInput): Promise<string>;
  updateEvent(token: string, calendarId: string, eventId: string, ev: GoogleEventInput): Promise<void>;
  deleteEvent(token: string, calendarId: string, eventId: string): Promise<void>;
  freeBusy(token: string, timeMin: string, timeMax: string): Promise<BusyBlock[]>;
}

export class GoogleError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'GoogleError'; }
}

let override: GoogleApi | null | undefined;
/** Essais : remplace le client (null = Google éteint ; undefined = réglage normal). */
export function setGoogleApi(api: GoogleApi | null | undefined) { override = api; }

export function googleApi(env: Env = process.env): GoogleApi | null {
  if (override !== undefined) return override;
  const id = (env.GOOGLE_CLIENT_ID ?? '').trim();
  const secret = (env.GOOGLE_CLIENT_SECRET ?? '').trim();
  if (id && secret) return liveGoogle(id, secret);
  if (demoAuthEnabled()) return fakeGoogle();
  return null;
}

// ---------- Google réel ----------

const toEvent = (x: Record<string, unknown>): GoogleEvent => {
  const ext = (x.extendedProperties as { private?: Record<string, string> } | undefined)?.private ?? {};
  return { id: String(x.id ?? ''), summary: typeof x.summary === 'string' ? x.summary : undefined, status: (x.status as GoogleEvent['status']) ?? 'confirmed', start: x.start as EventTime | undefined, end: x.end as EventTime | undefined, privateProps: ext };
};
const fromInput = (ev: GoogleEventInput) => ({
  summary: ev.summary, description: ev.description, start: ev.start, end: ev.end,
  extendedProperties: { private: ev.privateProps },
  reminders: { useDefault: true },
  // Une séance sur la journée ne rend pas la personne « occupée » ; un rendez-vous, si.
  transparency: 'date' in ev.start ? 'transparent' : 'opaque',
});

function liveGoogle(clientId: string, clientSecret: string): GoogleApi {
  const CAL = 'https://www.googleapis.com/calendar/v3';
  async function call(url: string, init: RequestInit = {}): Promise<unknown> {
    const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (res.status === 204) return null;
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new GoogleError(res.status, `Google ${res.status}`);
    return json;
  }
  const bearer = (t: string, body?: unknown, method = 'GET'): RequestInit => ({
    method, headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const form = (data: Record<string, string>): RequestInit => ({
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString(),
  });
  const tokensOf = (j: Record<string, unknown>): GoogleTokens => {
    const access = typeof j.access_token === 'string' ? j.access_token : '';
    const exp = typeof j.expires_in === 'number' ? j.expires_in : 0;
    if (!access || !exp) throw new GoogleError(502, 'Réponse de Google incomplète');
    return { accessToken: access, refreshToken: typeof j.refresh_token === 'string' ? j.refresh_token : null, expiresAt: new Date(Date.now() + exp * 1000) };
  };
  return {
    mode: 'live',
    authorizeUrl: ({ state, redirectUri, hint }) => {
      const q = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: GOOGLE_SCOPES.join(' '), state,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', ...(hint ? { login_hint: hint } : {}),
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
    },
    exchange: async (code, redirectUri) => {
      const j = (await call('https://oauth2.googleapis.com/token', form({ client_id: clientId, client_secret: clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri }))) as Record<string, unknown>;
      const t = tokensOf(j);
      const me = (await call('https://openidconnect.googleapis.com/v1/userinfo', bearer(t.accessToken))) as { email?: unknown } | null;
      const account = typeof me?.email === 'string' ? me.email : '';
      if (!account) throw new GoogleError(502, 'Réponse de Google sans adresse');
      return { ...t, account, scope: typeof j.scope === 'string' ? j.scope : '' };
    },
    refresh: async (refreshToken) => tokensOf((await call('https://oauth2.googleapis.com/token', form({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }))) as Record<string, unknown>),
    revoke: async (token) => { await call('https://oauth2.googleapis.com/revoke', form({ token })); },
    createCalendar: async (t, summary, timeZone) => {
      const j = (await call(`${CAL}/calendars`, bearer(t, { summary, timeZone, description: 'Séances, courses et rendez-vous de CoachOS. Déplacer une séance ou un rendez-vous ici le déplace dans CoachOS.' }, 'POST'))) as { id?: unknown };
      if (typeof j?.id !== 'string') throw new GoogleError(502, 'Agenda non créé');
      return j.id;
    },
    listEvents: async (t, cal, p) => {
      const events: GoogleEvent[] = [];
      let page: string | null = null;
      for (let i = 0; i < 20; i += 1) {
        const q = new URLSearchParams({ maxResults: '250', showDeleted: 'true', singleEvents: 'true' });
        if (p.syncToken) q.set('syncToken', p.syncToken); else q.set('timeMin', p.timeMin);
        if (page) q.set('pageToken', page);
        const j = (await call(`${CAL}/calendars/${encodeURIComponent(cal)}/events?${q.toString()}`, bearer(t))) as { items?: Record<string, unknown>[]; nextPageToken?: string; nextSyncToken?: string };
        for (const x of j.items ?? []) events.push(toEvent(x));
        if (j.nextPageToken) { page = j.nextPageToken; continue; }
        return { events, nextSyncToken: j.nextSyncToken ?? null };
      }
      return { events, nextSyncToken: null };
    },
    insertEvent: async (t, cal, ev) => {
      const j = (await call(`${CAL}/calendars/${encodeURIComponent(cal)}/events`, bearer(t, fromInput(ev), 'POST'))) as { id?: unknown };
      if (typeof j?.id !== 'string') throw new GoogleError(502, 'Événement non créé');
      return j.id;
    },
    updateEvent: async (t, cal, id, ev) => { await call(`${CAL}/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, bearer(t, fromInput(ev), 'PUT')); },
    deleteEvent: async (t, cal, id) => {
      try { await call(`${CAL}/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, bearer(t, undefined, 'DELETE')); } catch (e) {
        if (e instanceof GoogleError && (e.status === 404 || e.status === 410)) return;
        throw e;
      }
    },
    freeBusy: async (t, timeMin, timeMax) => {
      const j = (await call(`${CAL}/freeBusy`, bearer(t, { timeMin, timeMax, items: [{ id: 'primary' }] }, 'POST'))) as { calendars?: { primary?: { busy?: BusyBlock[] } } };
      return (j?.calendars?.primary?.busy ?? []).filter((b) => typeof b.start === 'string' && typeof b.end === 'string');
    },
  };
}

// ---------- Faux Google (démonstration et essais, jamais en production) ----------

export const FAKE_GOOGLE_CODE = 'demo-ok';

interface FakeCal { owner: string; events: Map<string, GoogleEvent & { version: number }>; version: number }
interface FakeState { calendars: Map<string, FakeCal>; seq: number; account: string }
const g = globalThis as unknown as { __coachosFakeGoogle?: FakeState };
/** État du faux Google, partagé par toutes les routes du serveur de démonstration. */
export function fakeGoogleState(): FakeState {
  g.__coachosFakeGoogle ??= { calendars: new Map(), seq: 0, account: 'demo@gmail.test' };
  return g.__coachosFakeGoogle;
}

/** Simule un geste dans Google Agenda : la personne déplace un événement de l’agenda « CoachOS ». */
export function fakeGoogleMove(calendarId: string, eventId: string, start: EventTime, end: EventTime) {
  const cal = fakeGoogleState().calendars.get(calendarId);
  const ev = cal?.events.get(eventId);
  if (!cal || !ev) throw new GoogleError(404, 'Événement inconnu');
  cal.version += 1;
  cal.events.set(eventId, { ...ev, start, end, version: cal.version });
}
/** Simule une suppression faite dans Google Agenda. */
export function fakeGoogleDelete(calendarId: string, eventId: string) {
  const cal = fakeGoogleState().calendars.get(calendarId);
  const ev = cal?.events.get(eventId);
  if (!cal || !ev) throw new GoogleError(404, 'Événement inconnu');
  cal.version += 1;
  cal.events.set(eventId, { ...ev, status: 'cancelled', version: cal.version });
}

/** Plages occupées fictives : chaque mardi et jeudi de 18 h à 19 h 30 (UTC), et le samedi matin. */
export function fakeBusy(timeMin: string, timeMax: string): BusyBlock[] {
  const out: BusyBlock[] = [];
  const end = Date.parse(timeMax);
  for (let t = Date.parse(timeMin.slice(0, 10)); t < end; t += 86400_000) {
    const d = new Date(t);
    const day = d.toISOString().slice(0, 10);
    if (d.getUTCDay() === 2 || d.getUTCDay() === 4) out.push({ start: `${day}T17:00:00Z`, end: `${day}T18:30:00Z` });
    if (d.getUTCDay() === 6) out.push({ start: `${day}T08:00:00Z`, end: `${day}T11:00:00Z` });
  }
  return out.filter((b) => Date.parse(b.end) > Date.parse(timeMin) && Date.parse(b.start) < end);
}

export function fakeGoogle(): GoogleApi {
  const st = fakeGoogleState();
  const cal = (id: string) => {
    const c = st.calendars.get(id);
    if (!c) throw new GoogleError(404, 'Agenda inconnu');
    return c;
  };
  const tokens = (): GoogleTokens => ({ accessToken: `demo-access-${Date.now()}`, refreshToken: 'demo-refresh', expiresAt: new Date(Date.now() + 3600_000) });
  return {
    mode: 'fake',
    authorizeUrl: ({ state, redirectUri, origin }) => `${origin}/api/dev/google/authorize?${new URLSearchParams({ state, redirect_uri: redirectUri }).toString()}`,
    exchange: async (code) => {
      if (code !== FAKE_GOOGLE_CODE) throw new GoogleError(400, 'Code inconnu');
      return { ...tokens(), account: st.account, scope: GOOGLE_SCOPES.join(' ') };
    },
    refresh: async () => ({ ...tokens(), refreshToken: null }),
    revoke: async () => {},
    createCalendar: async () => {
      st.seq += 1;
      const id = `coachos-${st.seq}@group.calendar.test`;
      st.calendars.set(id, { owner: st.account, events: new Map(), version: 0 });
      return id;
    },
    listEvents: async (_t, id, p) => {
      const c = cal(id);
      const since = p.syncToken ? Number(p.syncToken.replace('v', '')) : -1;
      if (p.syncToken && !Number.isFinite(since)) throw new GoogleError(410, 'Jeton périmé');
      const events = [...c.events.values()].filter((e) => e.version > since).map(({ version: _v, ...e }) => e);
      return { events, nextSyncToken: `v${c.version}` };
    },
    insertEvent: async (_t, id, ev) => {
      const c = cal(id);
      st.seq += 1;
      c.version += 1;
      const eid = `ev${st.seq}`;
      c.events.set(eid, { id: eid, status: 'confirmed', summary: ev.summary, start: ev.start, end: ev.end, privateProps: { ...ev.privateProps }, version: c.version });
      return eid;
    },
    updateEvent: async (_t, id, eid, ev) => {
      const c = cal(id);
      const cur = c.events.get(eid);
      if (!cur || cur.status === 'cancelled') throw new GoogleError(404, 'Événement inconnu');
      c.version += 1;
      c.events.set(eid, { ...cur, summary: ev.summary, start: ev.start, end: ev.end, privateProps: { ...ev.privateProps }, version: c.version });
    },
    deleteEvent: async (_t, id, eid) => {
      const c = st.calendars.get(id);
      const cur = c?.events.get(eid);
      if (!c || !cur) return;
      c.version += 1;
      c.events.set(eid, { ...cur, status: 'cancelled', version: c.version });
    },
    freeBusy: async (_t, a, b) => fakeBusy(a, b),
  };
}
