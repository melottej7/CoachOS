import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { addDays, APPOINTMENT_KIND_LABELS, SPORT_LABELS, todayIn, utcToLocal, weekStart, type LocalDate, type Sport } from '@coachos/domain';
import { openSecret, sealSecret, sha256 } from '../crypto';
import { commandAs, readAs, systemTx, type Tx } from '../db/client';
import { AppError, notVisible } from '../errors';
import { GoogleError, googleApi, REQUIRED_SCOPES, type BusyBlock, type GoogleApi, type GoogleEventInput } from '../google/client';
import { moveMyWorkout } from './athlete-session';
import { audit, type StoredResponse } from './idempotency';

/**
 * décision 2026-12-12-google-agenda · Google Agenda dans les deux sens, pour le coach comme pour l’élève.
 *
 * - **Vers Google** : CoachOS crée dans le Google de la personne un agenda à lui, « CoachOS », et y tient ses événements.
 *   Élève : ses séances publiées (sur la journée) et ses courses. Coach : ses rendez-vous
 *   et les courses de ses élèves. Les autres agendas de la personne ne sont jamais touchés.
 * - **Depuis Google** : un déplacement fait dans l’agenda « CoachOS » revient dans CoachOS quand c’est permis, avec les
 *   mêmes règles qu’à l’écran (élève : `moveMyWorkout`, D-258 ; coach : l’heure de son rendez-vous). Sinon, ou pour un
 *   événement supprimé, CoachOS remet l’événement en place : CoachOS reste la référence de la prescription.
 * - **Disponibilités** : les plages « occupé » de son agenda principal (sans titre ni détail), pour 4 semaines. Le coach
 *   voit celles de ses élèves en préparant leur semaine ; ses propres plages s’affichent dans « Le mien ».
 *
 * Droits : chacun relie et délie son propre compte ; les objets envoyés sont lus sous l’identité de la personne ; les
 * tables sont fermées aux comptes. Rien de Google ne part à l’IA.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

const STATE_MINUTES = 10;
/** Fenêtre tenue à jour dans Google : deux semaines derrière, quinze devant. */
const PAST_DAYS = 14;
const AHEAD_DAYS = 105;
const BUSY_DAYS = 28;
/** Une synchronisation au plus toutes les 30 secondes par compte, sauf demande expresse. */
const MIN_GAP_S = 30;

const unavailable = () => new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Google Agenda n’est pas disponible sur CoachOS pour le moment.');

type Who = { role: 'coach'; athleteId: null; timeZone: string } | { role: 'athlete'; athleteId: string; timeZone: string };

/** Le compte connecté dans cet espace : coach (membre actif) ou élève actif. */
async function whoAmI(tx: Tx, wid: string): Promise<Who> {
  const c = await tx.query<{ time_zone: string }>(
    `select w.time_zone from public.memberships m join public.workspaces w on w.id = m.workspace_id
      where m.workspace_id = $1 and m.user_id = auth.uid() and m.active`, [wid]);
  if (c.rows[0]) return { role: 'coach', athleteId: null, timeZone: c.rows[0].time_zone };
  const a = await tx.query<{ id: string; time_zone: string }>(
    `select id, time_zone from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid]);
  if (a.rows[0]) return { role: 'athlete', athleteId: a.rows[0].id, timeZone: a.rows[0].time_zone };
  throw notVisible();
}

export interface GoogleCalendarStatus {
  available: boolean;
  connected: boolean;
  account: string | null;
  lastSyncAt: string | null;
  /** « reconnect » : Google a retiré l’accès ; « temporary » : Google n’a pas répondu à la dernière synchronisation. */
  problem: 'reconnect' | 'temporary' | null;
}

export async function googleCalendarStatus(userId: string, wid: string): Promise<GoogleCalendarStatus> {
  const off = { available: false, connected: false, account: null, lastSyncAt: null, problem: null } as const;
  if (!googleApi()) return off;
  return commandAs(userId, async (tx) => {
    await whoAmI(tx, wid);
    const r = await tx.query<{ google_account: string; last_sync_at: Date | null; last_error: string | null }>(
      'select google_account, last_sync_at, last_error from public.google_calendar_connections where workspace_id = $1 and user_id = auth.uid()', [wid]);
    const x = r.rows[0];
    if (!x) return { ...off, available: true };
    const problem = x.last_error === 'reconnect' ? 'reconnect' : x.last_error ? 'temporary' : null;
    return { available: true, connected: true, account: x.google_account, lastSyncAt: x.last_sync_at ? new Date(x.last_sync_at).toISOString() : null, problem };
  });
}

/** Départ vers Google : un état aléatoire à usage unique (empreinte seule en base), puis l’adresse d’autorisation. */
export async function startGoogleConnect(userId: string, wid: string, origin: string): Promise<string> {
  const api = googleApi();
  if (!api) throw unavailable();
  const state = randomBytes(32).toString('base64url');
  await commandAs(userId, async (tx) => {
    const who = await whoAmI(tx, wid);
    await tx.query('delete from public.google_oauth_states where expires_at < now() or (workspace_id = $1 and user_id = auth.uid())', [wid]);
    await tx.query(
      `insert into public.google_oauth_states(state_hash, workspace_id, user_id, role, expires_at)
       values ($1, $2, auth.uid(), $3, now() + make_interval(mins => $4::int))`, [sha256(state), wid, who.role, STATE_MINUTES]);
  });
  return api.authorizeUrl({ state, redirectUri: `${origin}/api/google/callback`, origin });
}

export type GoogleConnectOutcome = 'ok' | 'refuse' | 'expire' | 'portee' | 'erreur' | 'indisponible';

/**
 * Retour de Google. La personne est retrouvée par l’état ; si une session est ouverte, elle doit être la sienne.
 * L’agenda « CoachOS » est créé dans son Google, puis une première synchronisation part.
 */
export async function finishGoogleConnect(
  q: { state: string | null; code: string | null; scope: string | null; error: string | null },
  sessionUserId: string | null,
  origin: string,
  requestId: string,
): Promise<{ wid: string | null; role: 'coach' | 'athlete' | null; outcome: GoogleConnectOutcome; userId: string | null }> {
  const api = googleApi();
  if (!api) return { wid: null, role: null, outcome: 'indisponible', userId: null };
  const state = q.state;
  if (!state || state.length > 100) return { wid: null, role: null, outcome: 'expire', userId: null };
  const row = await systemTx(async (tx) => (await tx.query<{ workspace_id: string; user_id: string; role: 'coach' | 'athlete'; live: boolean }>(
    `delete from public.google_oauth_states where state_hash = $1 returning workspace_id, user_id, role, expires_at > now() as live`, [sha256(state)])).rows[0]);
  if (!row) return { wid: null, role: null, outcome: 'expire', userId: null };
  const base = { wid: row.workspace_id, role: row.role, userId: row.user_id };
  if (!row.live) return { ...base, outcome: 'expire' };
  if (sessionUserId && sessionUserId !== row.user_id) return { ...base, outcome: 'erreur' };
  if (q.error) return { ...base, outcome: 'refuse' };
  // Google laisse décocher une portée : sans l’agenda et les disponibilités, rien ne marche.
  const granted = new Set((q.scope ?? '').split(/\s+/).filter(Boolean));
  if (q.scope !== null && !REQUIRED_SCOPES.every((s) => granted.has(s))) return { ...base, outcome: 'portee' };
  if (!q.code || q.code.length > 1000) return { ...base, outcome: 'erreur' };
  let grant;
  try {
    grant = await api.exchange(q.code, `${origin}/api/google/callback`);
  } catch {
    return { ...base, outcome: 'erreur' };
  }
  if (!grant.refreshToken) return { ...base, outcome: 'erreur' };
  let who: Who | null = null;
  try { who = await commandAs(row.user_id, (tx) => whoAmI(tx, row.workspace_id)); } catch { who = null; }
  if (!who || who.role !== row.role) return { ...base, outcome: 'erreur' };
  const w = who;
  await systemTx(async (tx) => {
    // Relier à nouveau remplace l’ancien lien (et ses correspondances) : un nouvel agenda « CoachOS » sera créé au besoin.
    await tx.query('delete from public.google_calendar_connections where workspace_id = $1 and user_id = $2', [row.workspace_id, row.user_id]);
    await tx.query(
      `insert into public.google_calendar_connections(workspace_id, user_id, role, athlete_id, google_account, app_origin, scope, access_token, refresh_token, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [row.workspace_id, row.user_id, w.role, w.athleteId, grant.account.slice(0, 320), origin.slice(0, 200), (grant.scope || q.scope || '').slice(0, 500),
        sealSecret(grant.accessToken), sealSecret(grant.refreshToken!), grant.expiresAt]);
    await audit(tx, row.workspace_id, row.user_id, 'google_calendar.connect', w.athleteId ?? row.user_id, requestId);
  });
  await syncGoogleCalendar(row.workspace_id, row.user_id, { force: true }).catch(() => undefined);
  return { ...base, outcome: 'ok' };
}

// ---------- Synchronisation ----------

interface Conn {
  userId: string; role: 'coach' | 'athlete'; athleteId: string | null; origin: string; calendarId: string | null;
  access: string; refresh: string; expiresAt: Date; syncToken: string | null;
}

async function usableToken(api: GoogleApi, wid: string, c: Conn): Promise<string> {
  if (c.expiresAt.getTime() > Date.now() + 60_000) return c.access;
  const t = await api.refresh(c.refresh);
  await systemTx((tx) => tx.query(
    'update public.google_calendar_connections set access_token = $3, refresh_token = coalesce($4, refresh_token), expires_at = $5 where workspace_id = $1 and user_id = $2',
    [wid, c.userId, sealSecret(t.accessToken), t.refreshToken ? sealSecret(t.refreshToken) : null, t.expiresAt]));
  return t.accessToken;
}

type Desired = GoogleEventInput & { kind: 'workout' | 'goal' | 'appointment'; id: string; startKey: string; hash: string };

const hashOf = (ev: GoogleEventInput) => createHash('sha256').update(JSON.stringify([ev.summary, ev.description, ev.start, ev.end])).digest('hex').slice(0, 40);
const allDay = (d: LocalDate) => ({ start: { date: d }, end: { date: addDays(d, 1) } });
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const first = (n: string) => n.split(' ')[0] ?? n;

function desired(kind: Desired['kind'], id: string, ev: Omit<GoogleEventInput, 'privateProps'>): Desired {
  const full = { ...ev, summary: clip(ev.summary, 200), description: clip(ev.description, 3000), privateProps: { coachosKind: kind, coachosId: id } };
  const startKey = 'date' in full.start ? full.start.date : new Date(full.start.dateTime).toISOString();
  return { ...full, kind, id, startKey, hash: hashOf(full) };
}

/** Ce que l’agenda « CoachOS » de la personne doit contenir, lu sous son identité (elle ne reçoit que ce qu’elle voit). */
async function desiredEvents(wid: string, c: Conn, from: LocalDate, to: LocalDate): Promise<Desired[]> {
  return readAs(c.userId, async (tx) => {
    const out: Desired[] = [];
    if (c.role === 'athlete') {
      const ws = await tx.query<{ id: string; d: string; title: string; sport_code: Sport; instructions: string | null }>(
        // L’élève ne voit que les révisions publiées (droits en base) : la dernière de chaque séance fait foi.
        `select id, d, title, sport_code, instructions from (
           select distinct on (r.workout_id) r.workout_id as id, to_char(r.local_date, 'YYYY-MM-DD') as d, r.local_date, r.title, r.sport_code, r.instructions, r.canceled
             from public.workout_revisions r where r.workspace_id = $1 and r.athlete_id = $2
            order by r.workout_id, r.number desc) x
          where not x.canceled and x.local_date between $3::date and $4::date`, [wid, c.athleteId, from, to]);
      for (const x of ws.rows) {
        out.push(desired('workout', x.id, {
          summary: `${SPORT_LABELS[x.sport_code]} · ${x.title}`,
          description: `${x.instructions ? `${x.instructions.trim()}\n\n` : ''}Ta séance dans CoachOS : ${c.origin}/athlete/${wid}/workouts/${x.id}\nTu peux la déplacer ici : CoachOS suivra.`,
          ...allDay(x.d as LocalDate),
        }));
      }
      const gs = await tx.query<{ id: string; d: string; title: string }>(
        `select id, to_char(target_date, 'YYYY-MM-DD') as d, title from public.goals
          where workspace_id = $1 and athlete_id = $2 and state = 'planned' and target_date between $3::date and $4::date`, [wid, c.athleteId, from, to]);
      for (const x of gs.rows) out.push(desired('goal', x.id, { summary: `Course · ${x.title}`, description: `Objectif dans CoachOS : ${c.origin}/athlete/${wid}`, ...allDay(x.d as LocalDate) }));
      // Les rendez-vous ne sont pas lisibles par l’élève dans CoachOS (il les reçoit par message) : rien ici non plus.
      return out;
    }
    const ap = await tx.query<{ id: string; athlete_id: string; title: string; kind: keyof typeof APPOINTMENT_KIND_LABELS; starts_at: Date; duration_min: number; time_zone: string; video_url: string | null; display_name: string }>(
      `select p.id, p.athlete_id, p.title, p.kind, p.starts_at, p.duration_min, p.time_zone, p.video_url, a.display_name
         from public.appointments p join public.athletes a on a.workspace_id = p.workspace_id and a.id = p.athlete_id
        where p.workspace_id = $1 and p.coach_id = auth.uid() and p.status = 'planned' and p.starts_at >= $2::date and p.starts_at < $3::date + 1`, [wid, from, to]);
    for (const x of ap.rows) {
      const s = new Date(x.starts_at);
      out.push(desired('appointment', x.id, {
        summary: `${x.title} · ${x.display_name}`,
        description: `${APPOINTMENT_KIND_LABELS[x.kind]}${x.video_url ? ` : ${x.video_url}` : ''}\nDossier dans CoachOS : ${c.origin}/coach/${wid}/athletes/${x.athlete_id}\nTu peux le déplacer ici : CoachOS suivra.`,
        start: { dateTime: s.toISOString(), timeZone: x.time_zone }, end: { dateTime: new Date(s.getTime() + x.duration_min * 60_000).toISOString(), timeZone: x.time_zone },
      }));
    }
    const gs = await tx.query<{ id: string; athlete_id: string; d: string; title: string; display_name: string }>(
      `select g.id, g.athlete_id, to_char(g.target_date, 'YYYY-MM-DD') as d, g.title, a.display_name
         from public.goals g join public.athletes a on a.workspace_id = g.workspace_id and a.id = g.athlete_id and a.state <> 'archived'
        where g.workspace_id = $1 and g.state = 'planned' and g.target_date between $2::date and $3::date`, [wid, from, to]);
    for (const x of gs.rows) {
      out.push(desired('goal', x.id, { summary: `Course · ${first(x.display_name)} · ${x.title}`, description: `Dossier dans CoachOS : ${c.origin}/coach/${wid}/athletes/${x.athlete_id}`, ...allDay(x.d as LocalDate) }));
    }
    return out;
  });
}

export interface SyncResult { pushed: number; removed: number; pulled: number; restored: number; skipped?: boolean }

/** Un déplacement fait dans Google, appliqué dans CoachOS si les règles le permettent. Vrai si appliqué. */
async function applyMove(wid: string, c: Conn, kind: string, id: string, start: { date?: string; dateTime?: string }, end: { date?: string; dateTime?: string } | undefined, tz: string): Promise<boolean> {
  try {
    if (c.role === 'athlete' && kind === 'workout') {
      const localDate = start.date ?? (start.dateTime ? utcToLocal(new Date(start.dateTime), tz).date : null);
      if (!localDate) return false;
      const rev = await readAs(c.userId, async (tx) => (await tx.query<{ n: number | null }>(
        'select max(number) as n from public.workout_revisions where workspace_id = $1 and athlete_id = $2 and workout_id = $3', [wid, c.athleteId, id])).rows[0]?.n);
      if (!rev) return false;
      await moveMyWorkout({ actorId: c.userId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid, workoutId: id }, { publishedRevision: rev, localDate });
      return true;
    }
    if (c.role === 'coach' && kind === 'appointment' && start.dateTime) {
      const s = new Date(start.dateTime);
      const e = end?.dateTime ? new Date(end.dateTime) : null;
      if (Number.isNaN(s.getTime())) return false;
      const minutes = e ? Math.round((e.getTime() - s.getTime()) / 60_000) : null;
      if (minutes !== null && (minutes < 5 || minutes > 480)) return false;
      return commandAs(c.userId, async (tx) => {
        const r = await tx.query(
          `update public.appointments set starts_at = $3, duration_min = coalesce($4, duration_min), revision = revision + 1, updated_at = now()
            where workspace_id = $1 and id = $2 and coach_id = auth.uid() and status = 'planned' returning id`, [wid, id, s.toISOString(), minutes]);
        if (!r.rows.length) return false;
        await audit(tx, wid, c.userId, 'appointment.move.google', id, randomUUID());
        return true;
      });
    }
  } catch (e) {
    if (e instanceof AppError) return false;
    throw e;
  }
  return false;
}

async function readConn(wid: string, userId: string, force: boolean): Promise<Conn | null> {
  return systemTx(async (tx) => {
    const r = await tx.query<{ role: 'coach' | 'athlete'; athlete_id: string | null; app_origin: string; calendar_id: string | null; access_token: string; refresh_token: string; expires_at: Date; sync_token: string | null }>(
      `update public.google_calendar_connections set last_sync_at = now()
        where workspace_id = $1 and user_id = $2 and (last_error is distinct from 'reconnect')
          and ($3::boolean or last_sync_at is null or last_sync_at < now() - make_interval(secs => $4::int))
        returning role, athlete_id, app_origin, calendar_id, access_token, refresh_token, expires_at, sync_token`, [wid, userId, force, MIN_GAP_S]);
    const x = r.rows[0];
    if (!x) return null;
    const access = openSecret(x.access_token);
    const refresh = openSecret(x.refresh_token);
    if (!access || !refresh) return null;
    return { userId, role: x.role, athleteId: x.athlete_id, origin: x.app_origin, calendarId: x.calendar_id, access, refresh, expiresAt: new Date(x.expires_at), syncToken: x.sync_token };
  });
}

const setError = (wid: string, userId: string, err: string | null) =>
  systemTx((tx) => tx.query('update public.google_calendar_connections set last_error = $3 where workspace_id = $1 and user_id = $2', [wid, userId, err]));

/**
 * Synchronise l’agenda « CoachOS » d’une personne : d’abord ce qui a bougé dans Google, puis ce que CoachOS doit y
 * montrer, enfin ses plages occupées. Appelée après un geste qui change son calendrier, à l’ouverture de ses pages et
 * par « Synchroniser maintenant ». Sans lien, ou trop tôt après la précédente : rien.
 */
export async function syncGoogleCalendar(wid: string, userId: string, opts: { force?: boolean } = {}): Promise<SyncResult | null> {
  const api = googleApi();
  if (!api) return null;
  const c = await readConn(wid, userId, Boolean(opts.force));
  if (!c) return null;
  const res: SyncResult = { pushed: 0, removed: 0, pulled: 0, restored: 0 };
  try {
    const token = await usableToken(api, wid, c);
    const tz = await systemTx(async (tx) => c.role === 'athlete'
      ? (await tx.query<{ time_zone: string }>('select time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, c.athleteId])).rows[0]?.time_zone
      : (await tx.query<{ time_zone: string }>('select time_zone from public.workspaces where id = $1', [wid])).rows[0]?.time_zone) ?? 'Europe/Brussels';
    const today = todayIn(tz);
    const from = addDays(today, -PAST_DAYS);
    const to = addDays(today, AHEAD_DAYS);

    // 1. L’agenda « CoachOS » existe (créé au premier passage, recréé si la personne l’a supprimé).
    let cal = c.calendarId;
    let syncToken = c.syncToken;
    if (!cal) {
      cal = await api.createCalendar(token, 'CoachOS', tz);
      syncToken = null;
      await systemTx(async (tx) => {
        await tx.query('update public.google_calendar_connections set calendar_id = $3, sync_token = null where workspace_id = $1 and user_id = $2', [wid, userId, cal]);
        await tx.query('delete from public.google_event_links where workspace_id = $1 and user_id = $2', [wid, userId]);
      });
    }

    // 2. Depuis Google : ce qui a bougé dans l’agenda « CoachOS ».
    const links = new Map((await systemTx((tx) => tx.query<{ object_kind: string; object_id: string; event_id: string; pushed_hash: string; pushed_start: string }>(
      'select object_kind, object_id, event_id, pushed_hash, pushed_start from public.google_event_links where workspace_id = $1 and user_id = $2', [wid, userId]))).rows
      .map((l) => [l.event_id, l]));
    let listed;
    try {
      listed = await api.listEvents(token, cal, { syncToken, timeMin: new Date(`${from}T00:00:00Z`).toISOString() });
    } catch (e) {
      if (!(e instanceof GoogleError)) throw e;
      if (e.status === 410) listed = await api.listEvents(token, cal, { syncToken: null, timeMin: new Date(`${from}T00:00:00Z`).toISOString() });
      else if (e.status === 404) {
        // Agenda supprimé par la personne : on le recrée au prochain passage.
        await systemTx(async (tx) => {
          await tx.query('update public.google_calendar_connections set calendar_id = null, sync_token = null where workspace_id = $1 and user_id = $2', [wid, userId]);
          await tx.query('delete from public.google_event_links where workspace_id = $1 and user_id = $2', [wid, userId]);
        });
        return syncGoogleCalendar(wid, userId, { force: true });
      } else throw e;
    }
    for (const ev of listed.events) {
      const link = links.get(ev.id);
      if (!link) continue;
      if (ev.status === 'cancelled') {
        // Supprimé dans Google : l’objet existe toujours dans CoachOS, il sera remis.
        await systemTx((tx) => tx.query('delete from public.google_event_links where workspace_id = $1 and user_id = $2 and event_id = $3', [wid, userId, ev.id]));
        links.delete(ev.id);
        res.restored += 1;
        continue;
      }
      const start = ev.start as { date?: string; dateTime?: string } | undefined;
      if (!start) continue;
      const key = start.date ?? (start.dateTime ? new Date(start.dateTime).toISOString() : '');
      if (!key || key === link.pushed_start) continue;
      const ok = await applyMove(wid, c, link.object_kind, link.object_id, start, ev.end as { date?: string; dateTime?: string } | undefined, tz);
      if (ok) res.pulled += 1; else res.restored += 1;
      // Dans les deux cas, l’événement sera réécrit d’après CoachOS (nouvelle date, ou date d’origine si refusé).
      link.pushed_hash = '';
    }

    // 3. Vers Google : créer, mettre à jour, retirer.
    const want = await desiredEvents(wid, c, from, to);
    const byObject = new Map([...links.values()].map((l) => [`${l.object_kind}:${l.object_id}`, l]));
    const seen = new Set<string>();
    for (const d of want) {
      const k = `${d.kind}:${d.id}`;
      seen.add(k);
      const l = byObject.get(k);
      if (l && l.pushed_hash === d.hash) continue;
      let eventId = l?.event_id ?? null;
      if (eventId) {
        try { await api.updateEvent(token, cal, eventId, d); } catch (e) {
          if (!(e instanceof GoogleError) || (e.status !== 404 && e.status !== 410)) throw e;
          eventId = null;
        }
      }
      if (!eventId) eventId = await api.insertEvent(token, cal, d);
      await systemTx((tx) => tx.query(
        `insert into public.google_event_links(workspace_id, user_id, object_kind, object_id, event_id, pushed_hash, pushed_start)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (workspace_id, user_id, object_kind, object_id) do update set event_id = excluded.event_id, pushed_hash = excluded.pushed_hash, pushed_start = excluded.pushed_start, updated_at = now()`,
        [wid, userId, d.kind, d.id, eventId, d.hash, d.startKey]));
      res.pushed += 1;
    }
    // Retirés de CoachOS (annulés, dépubliés, déplacés hors fenêtre) : retirés de Google. Le passé ancien reste.
    for (const l of links.values()) {
      if (seen.has(`${l.object_kind}:${l.object_id}`)) continue;
      const startDay = l.pushed_start.slice(0, 10);
      if (startDay < from) continue;
      await api.deleteEvent(token, cal, l.event_id);
      await systemTx((tx) => tx.query('delete from public.google_event_links where workspace_id = $1 and user_id = $2 and event_id = $3', [wid, userId, l.event_id]));
      res.removed += 1;
    }

    // 4. Le jeton de synchronisation, après nos propres écritures : on relit pour ne pas les prendre pour des gestes.
    let next = listed.nextSyncToken;
    if (res.pushed || res.removed) next = (await api.listEvents(token, cal, { syncToken: next, timeMin: new Date(`${from}T00:00:00Z`).toISOString() }).catch(() => ({ nextSyncToken: null }))).nextSyncToken;

    // 5. Plages occupées de l’agenda principal, sans titre ni détail.
    // Depuis le lundi de la semaine en cours : la semaine affichée reste complète, même un dimanche.
    const busyFrom = new Date(`${weekStart(today)}T00:00:00Z`).toISOString();
    const busyTo = new Date(`${addDays(today, BUSY_DAYS)}T00:00:00Z`).toISOString();
    const busy = (await api.freeBusy(token, busyFrom, busyTo)).slice(0, 400).map((b) => ({ start: new Date(b.start).toISOString(), end: new Date(b.end).toISOString() }));
    await systemTx((tx) => tx.query(
      `update public.google_calendar_connections set sync_token = $3, busy = $4::jsonb, busy_until = $5, last_error = null, last_sync_at = now()
        where workspace_id = $1 and user_id = $2`, [wid, userId, next, JSON.stringify(busy), addDays(today, BUSY_DAYS)]));
    return res;
  } catch (e) {
    if (e instanceof GoogleError && (e.status === 400 || e.status === 401 || e.status === 403)) {
      // Accès retiré depuis Google (ou jeton refusé) : la personne doit relier à nouveau.
      await setError(wid, userId, 'reconnect');
      return null;
    }
    await setError(wid, userId, 'temporary');
    if (e instanceof GoogleError) return null;
    throw e;
  }
}

/** Après un geste du coach sur un élève : synchronise l’agenda de l’élève s’il l’a relié. */
export async function syncGoogleForAthlete(wid: string, athleteId: string): Promise<void> {
  if (!googleApi()) return;
  const r = await systemTx((tx) => tx.query<{ user_id: string }>(
    'select user_id from public.google_calendar_connections where workspace_id = $1 and athlete_id = $2', [wid, athleteId]));
  for (const x of r.rows) await syncGoogleCalendar(wid, x.user_id, { force: true }).catch(() => undefined);
}

/** « Synchroniser maintenant » : la personne elle-même. */
export async function syncMyGoogleCalendar(meta: Meta): Promise<StoredResponse> {
  if (!googleApi()) throw unavailable();
  const wid = meta.workspaceId;
  const linked = await commandAs(meta.actorId, async (tx) => {
    await whoAmI(tx, wid);
    return (await tx.query('select 1 from public.google_calendar_connections where workspace_id = $1 and user_id = auth.uid()', [wid])).rows.length > 0;
  });
  if (!linked) throw new AppError('CONFLICT_OR_QUOTA', 'Google Agenda n’est pas relié.');
  const r = await syncGoogleCalendar(wid, meta.actorId, { force: true });
  const s = await googleCalendarStatus(meta.actorId, wid);
  return { status: 200, body: { synced: Boolean(r), pushed: r?.pushed ?? 0, pulled: r?.pulled ?? 0, restored: r?.restored ?? 0, problem: s.problem } };
}

/**
 * Délier : l’agenda « CoachOS » reste dans Google (la personne le supprime si elle veut), le lien et les jetons sont
 * effacés ici, puis l’accès est retiré chez Google (au mieux).
 */
export async function disconnectMyGoogleCalendar(meta: Meta): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  const who = await commandAs(meta.actorId, (tx) => whoAmI(tx, wid));
  const token = await systemTx(async (tx) => {
    const r = await tx.query<{ refresh_token: string }>(
      'delete from public.google_calendar_connections where workspace_id = $1 and user_id = $2 returning refresh_token', [wid, meta.actorId]);
    await tx.query('delete from public.google_oauth_states where workspace_id = $1 and user_id = $2', [wid, meta.actorId]);
    if (!r.rows[0]) return null;
    await audit(tx, wid, meta.actorId, 'google_calendar.disconnect', who.athleteId ?? meta.actorId, meta.requestId);
    return openSecret(r.rows[0].refresh_token);
  });
  const api = googleApi();
  if (token && api) await api.revoke(token).catch(() => undefined);
  return { status: 200, body: { connected: false } };
}

// ---------- Plages occupées ----------

export interface BusyLine { date: LocalDate; from: string; to: string }

function toLines(blocks: BusyBlock[], tz: string, fromDay: LocalDate, toDay: LocalDate): Map<string, BusyLine[]> {
  const out = new Map<string, BusyLine[]>();
  for (const b of blocks) {
    const s = utcToLocal(new Date(b.start), tz);
    const e = utcToLocal(new Date(b.end), tz);
    if (s.date > toDay || e.date < fromDay) continue;
    // Une plage sur plusieurs jours se lit « toute la journée » les jours du milieu ; on garde le jour de début.
    const line: BusyLine = { date: s.date, from: s.time, to: e.date === s.date ? e.time : '24:00' };
    if (s.date < fromDay) continue;
    out.set(s.date, [...(out.get(s.date) ?? []), line]);
  }
  return out;
}

/** Mes plages occupées (coach ou élève), dans un fuseau donné, jour par jour. */
export async function myBusy(userId: string, wid: string, tz: string, from: LocalDate, to: LocalDate): Promise<Map<string, BusyLine[]>> {
  if (!googleApi()) return new Map();
  const r = await systemTx((tx) => tx.query<{ busy: BusyBlock[] }>(
    'select busy from public.google_calendar_connections where workspace_id = $1 and user_id = $2', [wid, userId]));
  return toLines(r.rows[0]?.busy ?? [], tz, from, to);
}

/**
 * Plages occupées d’un élève, pour son coach : vérifié sous l’identité du coach (élève qu’il voit, dans son espace),
 * puis lu par le serveur. Ni titre ni détail : « occupé » seulement.
 */
export async function athleteBusy(coachUserId: string, wid: string, athleteId: string, from: LocalDate, to: LocalDate): Promise<Map<string, BusyLine[]>> {
  if (!googleApi()) return new Map();
  const tz = await readAs(coachUserId, async (tx) => {
    const m = await tx.query('select 1 from public.memberships where workspace_id = $1 and user_id = auth.uid() and active', [wid]);
    if (!m.rows.length) return null;
    return (await tx.query<{ time_zone: string }>('select time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, athleteId])).rows[0]?.time_zone ?? null;
  });
  if (!tz) return new Map();
  const r = await systemTx((tx) => tx.query<{ busy: BusyBlock[] }>(
    'select busy from public.google_calendar_connections where workspace_id = $1 and athlete_id = $2', [wid, athleteId]));
  return toLines(r.rows[0]?.busy ?? [], tz, from, to);
}
