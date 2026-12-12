import { addDays, weekStart, type LocalDate } from './dates';
import type { Sport } from './sports';
import type { StrengthEntry } from './strength-log';

/**
 * D-220 · Graphique de progression par sport (façon Strava) : barres par semaine sur 4 semaines, 3 mois ou 1 an,
 * total de la période et écart avec la période précédente de même longueur. Calcul pur, partagé élève et coach.
 * Les semaines commencent le lundi, en dates locales de l’élève (le « aujourd’hui » vient de son fuseau).
 */

/** Une séance faite (terminée ou en partie), déjà ramenée à ce qui compte pour le graphique. */
export interface DoneActivity {
  localDate: LocalDate;
  sport: Sport;
  seconds: number;
  meters: number;
  /** Musculation : kilos soulevés (répétitions × charge) et nombre de séries, d’après le retour. */
  tonnageKg: number;
  sets: number;
}

/** Puces de sport : une par sport (D-224, le trail se lit au dénivelé, triathlon et duathlon ne se comparent pas). */
export const CHART_GROUPS = ['all', 'run', 'trail', 'bike', 'swim', 'triathlon', 'duathlon', 'strength'] as const;
export type ChartGroup = (typeof CHART_GROUPS)[number];
export const CHART_GROUP_LABELS: Record<ChartGroup, string> = {
  all: 'Tous', run: 'Course', trail: 'Trail', bike: 'Vélo', swim: 'Natation', triathlon: 'Triathlon', duathlon: 'Duathlon', strength: 'Muscu',
};
const GROUP_OF: Record<Sport, ChartGroup> = {
  running: 'run', trail: 'trail', cycling: 'bike', swimming: 'swim', triathlon: 'triathlon', duathlon: 'duathlon', strength: 'strength',
  fitness: 'strength', hyrox: 'strength', crossfit: 'strength',
};
export const groupOf = (sport: Sport): ChartGroup => GROUP_OF[sport];

export type ChartMetric = 'distance' | 'duration' | 'tonnage' | 'sets';
export const CHART_METRIC_LABELS: Record<ChartMetric, string> = { distance: 'Distance', duration: 'Durée', tonnage: 'Kilos soulevés', sets: 'Séries' };

export const CHART_RANGES = ['4w', '3m', '1y'] as const;
export type ChartRange = (typeof CHART_RANGES)[number];
export const CHART_RANGE_LABELS: Record<ChartRange, string> = { '4w': '4 semaines', '3m': '3 mois', '1y': '1 an' };
export const RANGE_WEEKS: Record<ChartRange, number> = { '4w': 4, '3m': 13, '1y': 52 };

/** Séance faite → activité du graphique ; durée et distance prévues reprises si la séance est faite en entier (comme D-037). */
export function toDoneActivity(i: {
  localDate: LocalDate; sport: Sport; canceled: boolean; state: 'completed' | 'partial' | 'missed' | 'postponed' | null;
  plannedSeconds: number | null; plannedMeters: number | null; doneSeconds: number | null; doneMeters: number | null; strength?: StrengthEntry[] | null;
}): DoneActivity | null {
  if (i.canceled || (i.state !== 'completed' && i.state !== 'partial')) return null;
  const full = i.state === 'completed';
  const sets = (i.strength ?? []).flatMap((e) => e.sets);
  return {
    localDate: i.localDate,
    sport: i.sport,
    seconds: Math.max(0, i.doneSeconds ?? (full ? i.plannedSeconds ?? 0 : 0)),
    meters: Math.max(0, i.doneMeters ?? (full ? i.plannedMeters ?? 0 : 0)),
    tonnageKg: Math.round(sets.reduce((n, x) => n + (x.reps ?? 0) * (x.kg ?? 0), 0)),
    sets: sets.length,
  };
}

/** Puces à proposer : « Tous », puis seulement les sports réellement pratiqués (dans l’ordre fixe). */
export function chartGroups(acts: DoneActivity[]): ChartGroup[] {
  const seen = new Set(acts.map((a) => groupOf(a.sport)));
  return CHART_GROUPS.filter((g) => g === 'all' || seen.has(g));
}

/** Mesures proposées pour un groupe : la distance n’a pas de sens additionnée entre sports, ni en musculation. */
export function metricsFor(group: ChartGroup): ChartMetric[] {
  if (group === 'all') return ['duration'];
  // Musculation : les séries d’abord (D-224), elles se notent toujours ; les kilos seulement si l’élève note ses charges.
  if (group === 'strength') return ['sets', 'tonnage', 'duration'];
  return ['distance', 'duration'];
}

/** Mesure par défaut : la première qui a des données (distance si l’élève la note, sinon durée ; séries en musculation). */
export function defaultMetric(group: ChartGroup, acts: DoneActivity[]): ChartMetric {
  const mine = acts.filter((a) => group === 'all' || groupOf(a.sport) === group);
  const list = metricsFor(group);
  return list.find((m) => mine.some((a) => valueOf(a, m) > 0)) ?? list[0]!;
}

function valueOf(a: { seconds: number; meters: number; tonnageKg: number; sets: number }, m: ChartMetric): number {
  return m === 'distance' ? a.meters : m === 'duration' ? a.seconds : m === 'tonnage' ? a.tonnageKg : a.sets;
}

export interface ChartWeek {
  monday: LocalDate;
  /** Valeur de la mesure choisie (mètres, secondes, kilos ou séries). */
  value: number;
  sessions: number;
  seconds: number;
  meters: number;
  tonnageKg: number;
  sets: number;
}

export interface ActivitySeries {
  weeks: ChartWeek[];
  total: number;
  sessions: number;
  previousTotal: number;
  /** Écart en % avec la période précédente de même longueur ; null si rien à comparer. */
  deltaPct: number | null;
  /** Meilleure semaine de la période (index), null si tout est à zéro. */
  best: number | null;
}

/** Semaines de la période (la semaine en cours en dernier) et comparaison, à date, avec les semaines d’avant. */
export function activitySeries(acts: DoneActivity[], group: ChartGroup, metric: ChartMetric, range: ChartRange, today: LocalDate): ActivitySeries {
  const n = RANGE_WEEKS[range];
  const last = weekStart(today);
  const first = addDays(last, -7 * (n - 1));
  const prevFirst = addDays(first, -7 * n);
  // Comparaison à date : la période d’avant s’arrête au même jour de la semaine qu’aujourd’hui (un lundi ne compte pas
  // une semaine à peine commencée contre une semaine entière).
  const prevCut = addDays(today, -7 * n);
  const mine = acts.filter((a) => (group === 'all' || groupOf(a.sport) === group) && a.localDate >= prevFirst && a.localDate <= addDays(last, 6)
    && (a.localDate >= first || a.localDate <= prevCut));
  const byWeek = new Map<LocalDate, DoneActivity[]>();
  for (const a of mine) {
    const m = weekStart(a.localDate);
    byWeek.set(m, [...(byWeek.get(m) ?? []), a]);
  }
  const week = (monday: LocalDate): ChartWeek => {
    const xs = byWeek.get(monday) ?? [];
    const sum = (f: (a: DoneActivity) => number) => xs.reduce((t, a) => t + f(a), 0);
    const w = { monday, sessions: xs.length, seconds: sum((a) => a.seconds), meters: sum((a) => a.meters), tonnageKg: sum((a) => a.tonnageKg), sets: sum((a) => a.sets) };
    return { ...w, value: valueOf(w, metric) };
  };
  const weeks = Array.from({ length: n }, (_, k) => week(addDays(first, 7 * k)));
  const previous = Array.from({ length: n }, (_, k) => week(addDays(prevFirst, 7 * k)));
  const total = weeks.reduce((t, w) => t + w.value, 0);
  const previousTotal = previous.reduce((t, w) => t + w.value, 0);
  const top = Math.max(0, ...weeks.map((w) => w.value));
  return {
    weeks,
    total,
    sessions: weeks.reduce((t, w) => t + w.sessions, 0),
    previousTotal,
    deltaPct: previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null,
    best: top > 0 ? weeks.findIndex((w) => w.value === top) : null,
  };
}

/** Valeur lisible, avec son unité : « 32,4 km », « 3 h 20 », « 1,2 t », « 24 séries ». */
export function formatMetric(value: number, metric: ChartMetric): string {
  const fr = (x: number, d = 1) => x.toLocaleString('fr-BE', { maximumFractionDigits: d });
  if (metric === 'distance') return value < 1000 ? `${Math.round(value)} m` : `${fr(value / 1000, value >= 100_000 ? 0 : 1)} km`;
  if (metric === 'duration') {
    const min = Math.round(value / 60);
    if (min < 60) return `${min} min`;
    return min % 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min / 60} h`;
  }
  if (metric === 'tonnage') return value < 1000 ? `${Math.round(value)} kg` : `${fr(value / 1000)} t`;
  return `${value} série${value > 1 ? 's' : ''}`;
}

/** Graduations « rondes » de l’axe, dans l’unité de la mesure : 3 ou 4 lignes, la plus haute au-dessus du maximum. */
export function axisTicks(max: number, metric: ChartMetric): number[] {
  const unit = metric === 'distance' ? 1000 : metric === 'duration' ? 3600 : metric === 'tonnage' ? 1000 : 1;
  const raw = Math.max(max, metric === 'sets' ? 4 : unit / 2) / 3;
  const steps = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].map((x) => x * unit);
  const step = steps.find((s) => s >= raw && (metric !== 'sets' || Number.isInteger(s))) ?? Math.ceil(raw);
  const top = Math.ceil(max / step) * step || step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);
}

/** Phrase d’écart : « +12 % par rapport aux 4 semaines d’avant ». */
export function deltaSentence(s: ActivitySeries, range: ChartRange): string | null {
  if (s.deltaPct === null) return s.total > 0 ? 'Rien à comparer avant cette période' : null;
  const before = range === '4w' ? 'aux 4 semaines d’avant' : range === '3m' ? 'aux 3 mois d’avant' : 'à l’année d’avant';
  if (s.deltaPct === 0) return `Stable par rapport ${before}`;
  return `${s.deltaPct > 0 ? '+' : '−'}${Math.abs(s.deltaPct)} % par rapport ${before}`;
}
