import { addDays, weekStart, type LocalDate } from './dates';
import type { Sport } from './sports';

// Statistiques d’entraînement (CE-S-01, CE-S-02, CE-E-03, D-037) : prévu et réalisé par semaine, sur les séances publiées.

export interface StatItem {
  localDate: LocalDate;
  canceled: boolean;
  plannedSeconds: number | null;
  plannedMeters: number | null;
  state: 'completed' | 'partial' | 'missed' | 'postponed' | null;
  doneSeconds: number | null;
  doneMeters: number | null;
  rpe: number | null;
  feeling: number | null;
  /** Sport de la séance (répartition du volume réalisé, D-121). */
  sport?: Sport | null;
  /** Audit UX (13 déc. 2026) : séance ajoutée par l’élève, hors programme. Son volume compte, pas sa régularité. */
  extra?: boolean;
}

/** Part d’un sport dans le volume réalisé de la période. */
export interface SportShare {
  sport: Sport;
  doneSeconds: number;
  /** Pourcentage arrondi du volume réalisé. */
  share: number;
}

export interface WeekStat {
  monday: LocalDate;
  planned: number;
  done: number;
  missed: number;
  plannedSeconds: number;
  doneSeconds: number;
  plannedMeters: number;
  doneMeters: number;
  /** Séances hors programme faites dans la semaine (non comptées dans planned ni done). */
  extra: number;
  /** D-121 · Charge : minutes réalisées × effort ressenti, séances faites avec effort noté. */
  load: number;
  /** Effort moyen des séances faites de la semaine. */
  avgRpe: number | null;
}

export interface StatsSummary {
  weeks: WeekStat[];
  /** Séances publiées de la période déjà passées (jusqu’à aujourd’hui inclus), hors annulées. */
  due: number;
  done: number;
  missed: number;
  /** Séances passées sans retour. */
  noFeedback: number;
  /** done / due, en %, ou null sans séance passée. */
  completion: number | null;
  plannedSeconds: number;
  doneSeconds: number;
  plannedMeters: number;
  doneMeters: number;
  /** Séances hors programme faites (« + 1 sortie libre ») ; ni dans due, ni dans done. */
  extra: number;
  /** Part du volume réalisé reprise de la durée prévue, faute de durée déclarée (« estimée d’après le programme »). */
  estimatedSeconds: number;
  avgRpe: number | null;
  avgFeeling: number | null;
  /** Semaines consécutives (jusqu’à la semaine en cours) avec au moins une séance faite. */
  streakWeeks: number;
  /** D-121 · Charge totale de la période (points) et nombre de séances qui la composent. */
  load: number;
  loadSessions: number;
  /** D-121 · Volume réalisé par sport, du plus grand au plus petit. */
  bySport: SportShare[];
}

const isDone = (s: StatItem['state']) => s === 'completed' || s === 'partial';
/** Charge d’une séance faite : minutes réalisées × effort ressenti ; sans effort noté, pas de charge. */
const loadOf = (i: StatItem): number => (isDone(i.state) && i.rpe !== null ? Math.round((doneVolume(i).s / 60) * i.rpe) : 0);
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** Séance faite : durée et distance déclarées, sinon celles prévues si la séance est réalisée en entier. */
function doneVolume(i: StatItem): { s: number; m: number } {
  if (!isDone(i.state)) return { s: 0, m: 0 };
  const full = i.state === 'completed';
  return { s: i.doneSeconds ?? (full ? i.plannedSeconds ?? 0 : 0), m: i.doneMeters ?? (full ? i.plannedMeters ?? 0 : 0) };
}

/** Durée reprise du programme : séance prévue faite en entier, sans durée déclarée. */
const estimatedOf = (i: StatItem): number => (!i.extra && i.state === 'completed' && i.doneSeconds === null ? i.plannedSeconds ?? 0 : 0);

export function summarize(items: StatItem[], from: LocalDate, to: LocalDate, today: LocalDate): StatsSummary {
  const all = items.filter((i) => !i.canceled && i.localDate >= from && i.localDate <= to);
  // Audit UX : « 1/1 prévue faite · + 1 sortie libre » ; une séance ajoutée par l’élève ne gonfle pas la régularité.
  const live = all.filter((i) => !i.extra);
  const extras = all.filter((i) => i.extra && isDone(i.state));
  const weeks: WeekStat[] = [];
  for (let m = weekStart(from); m <= to; m = addDays(m, 7)) {
    const inWeek = (i: StatItem) => i.localDate >= m && i.localDate <= addDays(m, 6);
    const w = live.filter(inWeek);
    const wa = all.filter(inWeek);
    const v = wa.map(doneVolume);
    const wr = wa.filter((i) => isDone(i.state)).map((i) => i.rpe).filter((x): x is number => x !== null);
    weeks.push({
      monday: m,
      planned: w.length,
      done: w.filter((i) => isDone(i.state)).length,
      missed: w.filter((i) => i.state === 'missed').length,
      plannedSeconds: w.reduce((n, i) => n + (i.plannedSeconds ?? 0), 0),
      doneSeconds: v.reduce((n, x) => n + x.s, 0),
      plannedMeters: w.reduce((n, i) => n + (i.plannedMeters ?? 0), 0),
      doneMeters: v.reduce((n, x) => n + x.m, 0),
      extra: extras.filter(inWeek).length,
      load: wa.reduce((n, i) => n + loadOf(i), 0),
      avgRpe: avg(wr),
    });
  }
  const share = new Map<Sport, number>();
  for (const i of all) {
    const sec = doneVolume(i).s;
    if (i.sport && sec) share.set(i.sport, (share.get(i.sport) ?? 0) + sec);
  }
  const totalDone = [...share.values()].reduce((a, b) => a + b, 0);
  const bySport: SportShare[] = [...share.entries()]
    .map(([sport, doneSeconds]) => ({ sport, doneSeconds, share: totalDone ? Math.round((doneSeconds / totalDone) * 100) : 0 }))
    .sort((a, b) => b.doneSeconds - a.doneSeconds);
  const past = live.filter((i) => i.localDate <= today);
  const done = past.filter((i) => isDone(i.state));
  let streakWeeks = 0;
  for (let k = weeks.length - 1; k >= 0; k--) {
    const w = weeks[k]!;
    if (w.monday > today) continue;
    if (w.done + w.extra > 0) streakWeeks++;
    else if (w.monday === weekStart(today)) continue; // la semaine en cours n’interrompt pas la série
    else break;
  }
  return {
    weeks,
    due: past.length,
    done: done.length,
    missed: past.filter((i) => i.state === 'missed').length,
    noFeedback: past.filter((i) => i.state === null).length,
    completion: past.length ? Math.round((done.length / past.length) * 100) : null,
    plannedSeconds: live.reduce((n, i) => n + (i.plannedSeconds ?? 0), 0),
    doneSeconds: weeks.reduce((n, w) => n + w.doneSeconds, 0),
    plannedMeters: live.reduce((n, i) => n + (i.plannedMeters ?? 0), 0),
    doneMeters: weeks.reduce((n, w) => n + w.doneMeters, 0),
    extra: extras.length,
    estimatedSeconds: all.reduce((n, i) => n + estimatedOf(i), 0),
    avgRpe: avg(done.map((i) => i.rpe).filter((x): x is number => x !== null)),
    avgFeeling: avg(done.map((i) => i.feeling).filter((x): x is number => x !== null)),
    streakWeeks,
    load: weeks.reduce((n, w) => n + w.load, 0),
    loadSessions: all.filter((i) => loadOf(i) > 0).length,
    bySport,
  };
}

/**
 * Forme et fatigue (analyse concurrentielle du 8 décembre 2026) : la charge des 7 derniers jours comparée à la moyenne
 * hebdomadaire des 28 derniers. Calculée sur la charge déclarée (minutes × effort), donc sans montre. C’est un repère pour
 * le coach, pas un diagnostic : il faut au moins trois séances avec effort noté dans les trois semaines d’avant.
 */
export type LoadTrendLevel = 'spike' | 'up' | 'steady' | 'down';
export interface LoadTrend { acute: number; weekly: number; ratio: number; pct: number; level: LoadTrendLevel }

export function loadTrend(items: StatItem[], today: LocalDate): LoadTrend | null {
  const from28 = addDays(today, -27), from7 = addDays(today, -6);
  const live = items.filter((i) => !i.canceled && i.localDate >= from28 && i.localDate <= today && loadOf(i) > 0);
  if (live.filter((i) => i.localDate < from7).length < 3) return null;
  const sum = (xs: StatItem[]) => xs.reduce((n, i) => n + loadOf(i), 0);
  const acute = sum(live.filter((i) => i.localDate >= from7));
  const weekly = Math.round(sum(live) / 4);
  if (!weekly) return null;
  const ratio = Math.round((acute / weekly) * 100) / 100;
  return { acute, weekly, ratio, pct: Math.round((ratio - 1) * 100), level: ratio >= 1.5 ? 'spike' : ratio >= 1.3 ? 'up' : ratio >= 0.8 ? 'steady' : 'down' };
}

const TREND_TITLE: Record<LoadTrendLevel, string> = { spike: 'Charge en forte hausse', up: 'Charge en hausse', steady: 'Charge stable', down: 'Charge en baisse' };
const TREND_COACH: Record<LoadTrendLevel, string> = {
  spike: 'À surveiller : fatigue possible, semaine suivante à alléger.',
  up: 'Progression soutenue : garder un œil sur la récupération.',
  steady: '',
  down: 'Récupération voulue, ou élève qui décroche.',
};
const TREND_YOU: Record<LoadTrendLevel, string> = {
  spike: 'Tu en as fait nettement plus que d’habitude : pense à récupérer et dis à ton coach comment tu te sens.',
  up: 'Tu en fais un peu plus que d’habitude : soigne ta récupération.',
  steady: '',
  down: 'Tu en as fait moins que d’habitude.',
};

/** Le même repère dit au coach et à l’élève : un titre court, puis les chiffres et quoi en penser. */
export function loadTrendText(t: LoadTrend, you: boolean): { title: string; text: string } {
  const mean = `${you ? 'ta' : 'sa'} moyenne`;
  const gap = t.pct === 0 ? `dans ${mean}` : `${t.pct > 0 ? '+' : '−'}${Math.abs(t.pct)} % par rapport à ${mean}`;
  return { title: TREND_TITLE[t.level], text: `7 derniers jours : ${gap}. ${(you ? TREND_YOU : TREND_COACH)[t.level]}`.trim() };
}

/** Définitions affichées sous les statistiques (CE-S-03). */
export const STAT_DEFINITIONS = [
  ['Régularité', 'séances prévues faites (en entier ou en partie) parmi les séances publiées déjà passées, annulées exclues ; une séance ajoutée par l’élève est comptée à part (« sortie libre »)'],
  ['Volume réalisé', 'durée déclarée par l’élève ; à défaut, durée prévue pour une séance faite en entier, dite « estimée d’après le programme » ; les sorties libres comprises'],
  ['Effort ressenti', 'moyenne de l’effort de 0 à 10 donné dans les retours'],
  ['Charge d’entraînement', 'minutes réalisées multipliées par l’effort ressenti (0 à 10), séance par séance, puis additionnées ; une séance sans effort noté ne compte pas. Rien à voir avec les charges en kilos de la musculation'],
  ['Forme et fatigue', 'charge des 7 derniers jours comparée à la moyenne par semaine des 28 derniers jours ; « forte hausse » à partir de +50 %, « hausse » à partir de +30 %, « baisse » sous −20 %. Affichée seulement avec au moins trois séances à effort noté dans les trois semaines d’avant. Un repère, pas un diagnostic'],
  ['Par sport', 'part de chaque sport dans le volume réalisé de la période'],
  ['Série', 'semaines consécutives avec au moins une séance faite ; la semaine en cours ne la coupe pas'],
  ['Comparaison', 'avec la période de même durée juste avant ; la semaine en cours, pas encore terminée, est comprise dans la période actuelle'],
] as const;

/** Écart avec la période précédente (CE-S-04, D-050), ou null si l’une des deux n’a pas de quoi comparer. */
export interface PeriodDelta {
  /** Différence de régularité, en points. */
  completionPts: number | null;
  /** Variation du volume réalisé, en %. */
  volumePct: number | null;
  /** Variation de la distance réalisée, en %. */
  distancePct: number | null;
  /** Différence d’effort moyen, sur 10. */
  rpeDiff: number | null;
  /** D-121 · Variation de la charge, en %. */
  loadPct: number | null;
}

const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);

export function comparePeriods(cur: StatsSummary, prev: StatsSummary): PeriodDelta {
  return {
    completionPts: cur.completion !== null && prev.completion !== null ? cur.completion - prev.completion : null,
    volumePct: prev.due ? pct(cur.doneSeconds, prev.doneSeconds) : null,
    distancePct: prev.due ? pct(cur.doneMeters, prev.doneMeters) : null,
    rpeDiff: cur.avgRpe !== null && prev.avgRpe !== null ? Math.round((cur.avgRpe - prev.avgRpe) * 10) / 10 : null,
    loadPct: prev.due ? pct(cur.load, prev.load) : null,
  };
}

/** « en hausse de 12 points », « stable », « en baisse de 8 % » : le sens est écrit, jamais porté par la couleur seule. */
export function deltaText(value: number | null, unit: 'pts' | 'pct' | 'rpe'): string | null {
  if (value === null) return null;
  const abs = Math.abs(value);
  const fmt = unit === 'pts' ? `${abs} point${abs > 1 ? 's' : ''}` : unit === 'pct' ? `${abs} %` : `${String(abs).replace('.', ',')}`;
  if (value === 0 || (unit === 'pct' && abs < 3) || (unit === 'rpe' && abs < 0.3)) return 'stable';
  return `${value > 0 ? 'en hausse' : 'en baisse'} de ${fmt}`;
}

/** L’écart en petit, sous un chiffre : « +12 points », « −8 % », « stable ». Le signe est écrit, la flèche n’est qu’un appui. */
export function deltaShort(value: number | null, unit: 'pts' | 'pct' | 'rpe'): string | null {
  const t = deltaText(value, unit);
  return t === null || t === 'stable' ? t : t.replace(/^en hausse de /, '+').replace(/^en baisse de /, '−');
}

/** Compte à rebours vers une échéance. */
export function daysUntil(today: LocalDate, target: LocalDate): number {
  return Math.round((Date.parse(`${target}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}
