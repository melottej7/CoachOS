import { randomBytes } from 'node:crypto';
import { addDays, fromStrava, isLocalDate, lapsFromStrava, stravaQueryBounds, utcToLocal, type FeedbackActivity, type LocalDate } from '@coachos/domain';
import { openSecret, sealSecret, sha256 } from '../crypto';
import { commandAs, systemTx, type Tx } from '../db/client';
import { AppError, conflict, invalid, notVisible } from '../errors';
import { overLimit, rateLimited } from '../rate-limit';
import { STRAVA_SCOPE, StravaError, stravaApi, type StravaApi } from '../strava/client';
import { audit, idempotent, type StoredResponse } from './idempotency';

/**
 * D-260 · Strava relié par l’élève (Foulée, §7.2). Seul l’élève relie, lit et délie son compte : son coach ne voit que
 * les activités que l’élève choisit pour ses retours. Les droits sont vérifiés ici (élève actif de l’espace, lui-même)
 * et en base (tables sans aucun droit pour les comptes). Rien de Strava ne part à l’IA (`measuredFromStrava`).
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; origin: string }

const STATE_MINUTES = 10;
/** Jours lus au plus d’un coup : la fenêtre d’une séance tient en cinq jours. */
const MAX_SPAN_DAYS = 14;

const unavailable = () => new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Strava n’est pas disponible sur CoachOS pour le moment.');

async function me(tx: Tx, wid: string): Promise<{ id: string; time_zone: string }> {
  const r = await tx.query<{ id: string; time_zone: string }>(
    `select id, time_zone from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid]);
  if (!r.rows[0]) throw notVisible();
  return r.rows[0];
}

/**
 * Décision 2026-12-30-strava-en-pause : Strava refuse CoachOS, pas cet élève. Son lien reste en place (il resservira dès
 * que l’accès revient), et le message dit que le souci ne vient pas de lui.
 */
function refusedByStrava(e: unknown): AppError | null {
  if (!(e instanceof StravaError) || !e.refusal) return null;
  return new AppError('TEMPORARILY_UNAVAILABLE', e.refusal === 'limit'
    ? 'CoachOS a atteint le nombre d’élèves que Strava autorise. Rien à changer de ton côté : préviens ton coach. En attendant, importe le fichier de ta montre ou saisis ta séance à la main.'
    : 'Strava a mis en pause l’accès de CoachOS. Rien à changer de ton côté : préviens ton coach. En attendant, importe le fichier de ta montre ou saisis ta séance à la main.');
}

export interface StravaStatus { available: boolean; connected: boolean; connectedAt: string | null }

/** État pour les pages de l’élève : disponible sur ce serveur, relié ou non. Rien pour un coach. */
export async function stravaStatus(userId: string, wid: string): Promise<StravaStatus> {
  if (!stravaApi()) return { available: false, connected: false, connectedAt: null };
  return commandAs(userId, async (tx) => {
    const a = await me(tx, wid);
    const r = await tx.query<{ connected_at: Date }>('select connected_at from public.strava_connections where workspace_id = $1 and athlete_id = $2', [wid, a.id]);
    const at = r.rows[0]?.connected_at;
    return { available: true, connected: Boolean(at), connectedAt: at ? new Date(at).toISOString() : null };
  });
}

/** Départ vers Strava : un état aléatoire à usage unique (empreinte seule en base), puis l’adresse d’autorisation. */
export async function startStravaConnect(userId: string, wid: string, origin: string): Promise<string> {
  const api = stravaApi();
  if (!api) throw unavailable();
  const state = randomBytes(32).toString('base64url');
  await commandAs(userId, async (tx) => {
    const a = await me(tx, wid);
    await tx.query('delete from public.strava_oauth_states where expires_at < now() or (workspace_id = $1 and athlete_id = $2)', [wid, a.id]);
    await tx.query(
      `insert into public.strava_oauth_states(state_hash, workspace_id, athlete_id, user_id, expires_at)
       values ($1, $2, $3, auth.uid(), now() + make_interval(mins => $4::int))`, [sha256(state), wid, a.id, STATE_MINUTES]);
  });
  return api.authorizeUrl({ state, redirectUri: `${origin}/api/strava/callback`, origin });
}

export type ConnectOutcome = 'ok' | 'refuse' | 'expire' | 'portee' | 'erreur' | 'indisponible' | 'pause' | 'limite';

/**
 * Retour de Strava. L’élève est retrouvé par l’état, pas par le cookie : sur iPhone, l’app installée et Safari ne
 * partagent pas toujours la session (comme Foulée). Si une session est présente, elle doit être celle de l’élève.
 */
export async function finishStravaConnect(
  q: { state: string | null; code: string | null; scope: string | null; error: string | null },
  sessionUserId: string | null,
  requestId: string,
): Promise<{ wid: string | null; outcome: ConnectOutcome; userId: string | null }> {
  const api = stravaApi();
  if (!api) return { wid: null, outcome: 'indisponible', userId: null };
  const state = q.state;
  if (!state || state.length > 100) return { wid: null, outcome: 'expire', userId: null };
  const row = await systemTx(async (tx) => (await tx.query<{ workspace_id: string; athlete_id: string; user_id: string; live: boolean }>(
    `delete from public.strava_oauth_states where state_hash = $1
     returning workspace_id, athlete_id, user_id, expires_at > now() as live`, [sha256(state)])).rows[0]);
  if (!row) return { wid: null, outcome: 'expire', userId: null };
  const base = { wid: row.workspace_id, userId: row.user_id };
  if (!row.live) return { ...base, outcome: 'expire' };
  if (sessionUserId && sessionUserId !== row.user_id) return { ...base, outcome: 'erreur' };
  if (q.error) return { ...base, outcome: 'refuse' };
  const scopes = new Set((q.scope ?? '').split(',').map((x) => x.trim()));
  if (!scopes.has('activity:read_all') && !scopes.has('activity:read')) return { ...base, outcome: 'portee' };
  if (!q.code || q.code.length > 200) return { ...base, outcome: 'erreur' };
  let grant;
  try {
    grant = await api.exchange(q.code);
  } catch (e) {
    const refusal = e instanceof StravaError ? e.refusal : null;
    return { ...base, outcome: refusal === 'app' ? 'pause' : refusal === 'limit' ? 'limite' : 'erreur' };
  }
  const saved = await commandAs(row.user_id, async (tx) => {
    const a = await tx.query('select 1 from public.athletes where workspace_id = $1 and id = $2 and user_id = auth.uid() and state = $3', [row.workspace_id, row.athlete_id, 'active']);
    if (!a.rows.length) return false;
    await tx.query(
      `insert into public.strava_connections(workspace_id, athlete_id, strava_athlete_id, scope, access_token, refresh_token, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (workspace_id, athlete_id) do update set strava_athlete_id = excluded.strava_athlete_id, scope = excluded.scope,
         access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, connected_at = now(), last_used_at = null`,
      [row.workspace_id, row.athlete_id, grant.athleteId, [...scopes].filter(Boolean).join(',').slice(0, 200) || STRAVA_SCOPE,
        sealSecret(grant.accessToken), sealSecret(grant.refreshToken), grant.expiresAt],
    );
    await audit(tx, row.workspace_id, row.user_id, 'strava.connect', row.athlete_id, requestId);
    return true;
  });
  return { ...base, outcome: saved ? 'ok' : 'erreur' };
}

interface Conn { athleteId: string; timeZone: string; access: string; refresh: string; expiresAt: Date }

/** Jeton d’accès valable : rafraîchi chez Strava s’il expire dans la minute, puis enregistré. */
async function usableToken(api: StravaApi, wid: string, c: Conn): Promise<string> {
  if (c.expiresAt.getTime() > Date.now() + 60_000) return c.access;
  const t = await api.refresh(c.refresh);
  await systemTx((tx) => tx.query(
    'update public.strava_connections set access_token = $3, refresh_token = $4, expires_at = $5 where workspace_id = $1 and athlete_id = $2',
    [wid, c.athleteId, sealSecret(t.accessToken), sealSecret(t.refreshToken), t.expiresAt]));
  return t.accessToken;
}

async function readConn(userId: string, wid: string): Promise<Conn | null> {
  return commandAs(userId, async (tx) => {
    const a = await me(tx, wid);
    const r = await tx.query<{ access_token: string; refresh_token: string; expires_at: Date }>(
      'select access_token, refresh_token, expires_at from public.strava_connections where workspace_id = $1 and athlete_id = $2', [wid, a.id]);
    const x = r.rows[0];
    if (!x) return null;
    const access = openSecret(x.access_token);
    const refresh = openSecret(x.refresh_token);
    if (!access || !refresh) return null;
    return { athleteId: a.id, timeZone: a.time_zone, access, refresh, expiresAt: new Date(x.expires_at) };
  });
}

export type StravaListed = Omit<FeedbackActivity, 'laps'> & { name: string };

/**
 * Activités Strava de l’élève entre deux jours (dans son fuseau), lues en direct : rien n’est gardé ici. Lui seul les
 * voit ; il en choisit une pour son retour (`saveFeedback`), et c’est elle seule que son coach verra.
 */
export async function listMyStravaActivities(userId: string, wid: string, from: string, to: string): Promise<StoredResponse> {
  const api = stravaApi();
  if (!api) throw unavailable();
  if (!isLocalDate(from) || !isLocalDate(to) || to < from || addDays(from, MAX_SPAN_DAYS) < to) {
    throw invalid([{ path: 'from', rule: `Deux jours au format AAAA-MM-JJ, ${MAX_SPAN_DAYS} jours d’écart au plus` }]);
  }
  const wait = await overLimit('strava.user', userId);
  if (wait) throw rateLimited(wait);
  const c = await readConn(userId, wid);
  if (!c) throw conflict('Strava n’est pas relié. Relie ton compte depuis ton Profil.');
  let raw;
  try {
    const token = await usableToken(api, wid, c);
    const { after, before } = stravaQueryBounds(from, to);
    raw = await api.activities(token, after, before);
  } catch (e) {
    const refused = refusedByStrava(e);
    if (refused) throw refused;
    if (e instanceof StravaError && (e.status === 401 || e.status === 400)) {
      // Accès retiré depuis Strava (ou jeton refusé) : le lien ne sert plus, on l’efface.
      await systemTx((tx) => tx.query('delete from public.strava_connections where workspace_id = $1 and athlete_id = $2', [wid, c.athleteId]));
      throw conflict('Strava ne reconnaît plus ce lien. Relie ton compte à nouveau depuis ton Profil.');
    }
    if (e instanceof StravaError && e.status === 429) throw new AppError('RATE_LIMITED', 'Strava est très demandé en ce moment. Réessaie dans quelques minutes.');
    throw new AppError('TEMPORARILY_UNAVAILABLE', 'Strava ne répond pas. Réessaie dans un moment, ou saisis ta séance à la main.');
  }
  await systemTx((tx) => tx.query('update public.strava_connections set last_used_at = now() where workspace_id = $1 and athlete_id = $2', [wid, c.athleteId]));
  const activities: StravaListed[] = raw
    .map(fromStrava)
    .filter((x) => x !== null)
    .filter((x) => {
      const d = x.activity.startedAt ? utcToLocal(new Date(x.activity.startedAt), c.timeZone).date : null;
      return d !== null && d >= from && d <= to;
    })
    .sort((a, b) => (b.activity.startedAt ?? '').localeCompare(a.activity.startedAt ?? ''))
    .slice(0, 50)
    // Les tours se lisent à part, pour l’activité choisie seulement (myStravaLaps).
    .map((x) => { const { laps: _laps, ...activity } = x.activity; return { ...activity, name: x.name }; });
  return { status: 200, body: { activities } };
}

/**
 * Décision 2026-12-10-blocs-de-seance · Les tours d’une de ses activités Strava, lus en direct quand l’élève la choisit :
 * durée et distance de chaque tour, rien d’autre. Lui seul les lit ; ils partent avec l’activité choisie, jamais à l’IA.
 */
export async function myStravaLaps(userId: string, wid: string, activityId: string): Promise<StoredResponse> {
  const api = stravaApi();
  if (!api) throw unavailable();
  if (!/^[0-9]{1,30}$/.test(activityId)) throw invalid([{ path: 'id', rule: 'Identifiant Strava invalide' }]);
  const wait = await overLimit('strava.user', userId);
  if (wait) throw rateLimited(wait);
  const c = await readConn(userId, wid);
  if (!c) throw conflict('Strava n’est pas relié. Relie ton compte depuis ton Profil.');
  try {
    const token = await usableToken(api, wid, c);
    return { status: 200, body: { laps: lapsFromStrava(await api.laps(token, activityId)) } };
  } catch (e) {
    // Les tours sont un plus : sans eux, l’activité reste utilisable (durée et distance).
    if (e instanceof StravaError && e.status === 404) return { status: 200, body: { laps: [] } };
    const refused = refusedByStrava(e);
    if (refused) throw refused;
    if (e instanceof StravaError && e.status === 429) throw new AppError('RATE_LIMITED', 'Strava est très demandé en ce moment. Réessaie dans quelques minutes.');
    throw new AppError('TEMPORARILY_UNAVAILABLE', 'Strava ne répond pas : les tours de cette activité n’ont pas pu être lus.');
  }
}

/**
 * Délier : le lien est effacé ici, puis l’accès est retiré chez Strava (au mieux : si Strava ne répond pas, le lien
 * est quand même effacé de CoachOS). Les retours déjà envoyés restent, avec leurs activités choisies.
 */
export async function disconnectMyStrava(meta: Meta): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  let access: string | null = null;
  const res = await commandAs(meta.actorId, async (tx) => {
    const a = await me(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'strava.disconnect', key: meta.idempotencyKey, body: {} }, async () => {
      const r = await tx.query<{ access_token: string }>(
        'delete from public.strava_connections where workspace_id = $1 and athlete_id = $2 returning access_token', [wid, a.id]);
      await tx.query('delete from public.strava_oauth_states where workspace_id = $1 and athlete_id = $2', [wid, a.id]);
      if (r.rows[0]) {
        access = openSecret(r.rows[0].access_token);
        await audit(tx, wid, meta.actorId, 'strava.disconnect', a.id, meta.requestId);
      }
      return { status: 200, body: { connected: false } };
    });
  });
  const api = stravaApi();
  if (access && api) await api.deauthorize(access).catch(() => undefined);
  return res;
}
