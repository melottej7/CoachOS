import { addDays, utcToLocal, type LocalDate } from './dates';
import { cleanLaps, type ActivityLap } from './laps';
import type { FeedbackActivity } from './feedback';
import type { Sport } from './sports';

/**
 * D-260 · Strava relié par l’élève (comme Foulée, §7.2 du dossier de transmission). Les activités récentes sont lues en
 * direct chez Strava et montrées à l’élève seul ; il choisit celle qui correspond à sa séance, et seule celle-là est
 * gardée dans son retour, que son coach voit. Rien de Strava ne part à l’IA (`measuredFromStrava`).
 */

/** Activité telle que la renvoie `GET /athlete/activities` (champs lus ; les autres sont ignorés, tracé compris). */
export interface StravaRawActivity {
  id?: number | string;
  name?: string | null;
  sport_type?: string | null;
  type?: string | null;
  start_date?: string | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
  distance?: number | null;
  total_elevation_gain?: number | null;
}

/** Décision 2026-12-10-blocs-de-seance : un tour Strava (temps en mouvement, sinon écoulé ; distance en mètres). */
export interface StravaRawLap { moving_time?: number | null; elapsed_time?: number | null; distance?: number | null }
export function lapsFromStrava(raw: StravaRawLap[]): ActivityLap[] {
  return cleanLaps(raw.map((l) => ({ seconds: (l.moving_time && l.moving_time > 0 ? l.moving_time : l.elapsed_time) ?? 0, distanceM: l.distance ?? null })));
}

/** Ce que l’élève voit dans sa liste : le résumé à rattacher et le nom donné sur Strava (affiché, jamais gardé). */
export interface StravaActivityItem {
  activity: FeedbackActivity;
  name: string;
}

const RUN = new Set(['Run', 'VirtualRun']);
const RIDE = new Set(['Ride', 'VirtualRide', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide', 'Velomobile', 'Handcycle']);
const STRENGTH = new Set(['WeightTraining']);
const FITNESS = new Set(['HighIntensityIntervalTraining']);

/** Sport CoachOS d’un type Strava ; null pour les autres (marche, rameur, yoga…), gardés comme « autre ». */
export function stravaSport(type: string | null | undefined): Sport | null {
  if (!type) return null;
  if (type === 'TrailRun') return 'trail';
  if (RUN.has(type)) return 'running';
  if (RIDE.has(type)) return 'cycling';
  if (type === 'Swim') return 'swimming';
  if (STRENGTH.has(type)) return 'strength';
  if (type === 'Crossfit') return 'crossfit';
  if (FITNESS.has(type)) return 'fitness';
  return null;
}

const int = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

/** Résumé d’une activité Strava ; null si elle n’a ni durée ni distance utilisable ou pas d’identifiant. */
export function fromStrava(raw: StravaRawActivity): StravaActivityItem | null {
  const id = raw.id === undefined || raw.id === null ? '' : String(raw.id);
  if (!/^[0-9]{1,30}$/.test(id)) return null;
  const moving = int(raw.moving_time);
  const elapsed = int(raw.elapsed_time);
  const sec = moving && moving > 0 ? moving : elapsed && elapsed > 0 ? elapsed : null;
  const dist = int(raw.distance);
  const elev = int(raw.total_elevation_gain);
  const start = raw.start_date && !Number.isNaN(Date.parse(raw.start_date)) ? new Date(raw.start_date).toISOString() : null;
  const seconds = sec ? Math.min(86400, sec) : null;
  const distanceM = dist && dist > 0 ? Math.min(1_000_000, dist) : null;
  if (!seconds && !distanceM) return null;
  return {
    name: (raw.name ?? '').trim().slice(0, 120) || 'Activité Strava',
    activity: {
      format: 'strava',
      sport: stravaSport(raw.sport_type ?? raw.type),
      startedAt: start,
      seconds,
      distanceM,
      elevationM: elev !== null && elev >= 0 ? Math.min(20000, elev) : null,
      externalId: id,
      laps: [],
    },
  };
}

/** Jours proposés pour une séance : trois jours avant, le jour même et le lendemain (une séance déplacée sans le dire). */
export const STRAVA_DAYS_BEFORE = 3;
export const STRAVA_DAYS_AFTER = 1;

export function stravaWindow(planned: LocalDate): { from: LocalDate; to: LocalDate } {
  return { from: addDays(planned, -STRAVA_DAYS_BEFORE), to: addDays(planned, STRAVA_DAYS_AFTER) };
}

/** Bornes à demander à Strava (secondes Unix) : larges d’un jour de chaque côté, le tri par jour local se fait après. */
export function stravaQueryBounds(from: LocalDate, to: LocalDate): { after: number; before: number } {
  const at = (d: LocalDate) => Date.parse(`${d}T00:00:00Z`) / 1000;
  return { after: at(addDays(from, -1)), before: at(addDays(to, 2)) };
}

const dayGap = (a: LocalDate, b: LocalDate) => Math.round(Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

/** Le sport fait convient-il à la séance prévue ? (trail ⊃ course, enchaînements ⊃ leurs sports). */
export function sportFits(planned: Sport, done: Sport | null): boolean {
  if (done === null) return false;
  if (done === planned) return true;
  if (planned === 'trail') return done === 'running';
  if (planned === 'triathlon') return done === 'running' || done === 'cycling' || done === 'swimming';
  if (planned === 'duathlon') return done === 'running' || done === 'cycling';
  return false;
}

export interface RankedStrava extends StravaActivityItem {
  /** Jour local de l’activité, dans le fuseau de l’élève. */
  localDate: LocalDate | null;
  /** Proposée d’office : même jour et sport qui convient (règle de Foulée, `bestStravaMatch`). */
  suggested: boolean;
}

/**
 * Rapprochement (Foulée, généralisé) : seulement les activités des jours proposés ; d’abord le jour de la séance et le
 * bon sport, puis le jour le plus proche ; à égalité, la durée la plus proche de la durée prévue. Une seule est proposée.
 */
export function rankStrava(items: StravaActivityItem[], planned: { date: LocalDate; sport: Sport; seconds: number | null }, timeZone: string): RankedStrava[] {
  const win = stravaWindow(planned.date);
  const ranked = items
    .map((it) => ({ ...it, localDate: it.activity.startedAt ? utcToLocal(new Date(it.activity.startedAt), timeZone).date : null }))
    .filter((it) => it.localDate !== null && it.localDate >= win.from && it.localDate <= win.to)
    .map((it) => {
      const gap = dayGap(it.localDate!, planned.date);
      const fits = sportFits(planned.sport, it.activity.sport);
      const durGap = planned.seconds && it.activity.seconds ? Math.abs(planned.seconds - it.activity.seconds) : 86400;
      return { it, score: gap * 10 + (fits ? 0 : 5), durGap };
    })
    .sort((a, b) => a.score - b.score || a.durGap - b.durGap || (b.it.activity.startedAt ?? '').localeCompare(a.it.activity.startedAt ?? ''));
  return ranked.map(({ it, score }, i) => ({ ...it, suggested: i === 0 && score === 0 }));
}
