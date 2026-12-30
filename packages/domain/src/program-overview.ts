import { addDays, weekStart, type LocalDate } from './dates';
import { INTENSITY_BANDS, intensityMix, type IntensityBand } from './session-profile';
import type { Sport } from './sports';
import { structureTotals, type Block } from './structure';

/**
 * Décision 2026-12-30-programme-vue-ensemble · Le programme d’un élève tel qu’il est posé dans son calendrier, quelle que
 * soit son origine (à la main, bibliothèque, import, IA, générateur) : semaine par semaine, le volume, la part de chaque
 * intensité et l’évolution. Calculé à la lecture, rien n’est enregistré.
 */
export interface OverviewSession {
  id: string;
  localDate: LocalDate;
  sport: Sport;
  durationSeconds: number | null;
  blocks: Block[];
  /** L’élève lit-il la version de travail ? */
  published: boolean;
  /** Faite ou en partie : ce que l’élève a déclaré. */
  done: boolean;
}

/** Une séance sans déroulé (titre et durée seulement) compte dans le volume, sans intensité inventée. */
export type OverviewBand = IntensityBand | 'unknown';
export const OVERVIEW_BANDS: readonly OverviewBand[] = [...INTENSITY_BANDS, 'unknown'];

export interface OverviewWeek<T> {
  monday: LocalDate;
  sessions: T[];
  minutes: number;
  /** Séances sans durée connue : le volume se lit « au moins ». */
  atLeast: boolean;
  mix: Record<OverviewBand, number>;
  /** Écart de volume avec la semaine d’avant, en %, seulement entre deux semaines qui ont des séances. */
  delta: number | null;
  /** Nettement moins que la semaine d’avant (récupération, affûtage). */
  light: boolean;
  /** Séances que l’élève ne lit pas encore dans leur dernière version. */
  toPublish: number;
  done: number;
}

/** En dessous de ce recul par rapport à la semaine d’avant, la semaine est dite allégée. */
export const LIGHT_WEEK_DELTA = -20;

const emptyMix = (): Record<OverviewBand, number> => ({ easy: 0, specific: 0, intense: 0, strength: 0, unknown: 0 });

/** Durée d’une séance en minutes : celle enregistrée, sinon celle de son déroulé ; null si elle ne se calcule pas. */
export function overviewMinutes(x: Pick<OverviewSession, 'durationSeconds' | 'blocks' | 'sport'>): number | null {
  const seconds = x.durationSeconds || (x.blocks.length ? structureTotals(x.blocks, { sport: x.sport }).seconds : 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
}

/** Toutes les semaines, de la première à la dernière séance ; une semaine vide au milieu reste visible. */
export function programOverview<T extends OverviewSession>(sessions: readonly T[]): OverviewWeek<T>[] {
  if (!sessions.length) return [];
  const byWeek = new Map<LocalDate, T[]>();
  for (const x of sessions) {
    const m = weekStart(x.localDate);
    byWeek.set(m, [...(byWeek.get(m) ?? []), x]);
  }
  const mondays = [...byWeek.keys()].sort();
  const out: OverviewWeek<T>[] = [];
  for (let m = mondays[0]!; m <= mondays.at(-1)!; m = addDays(m, 7)) {
    const list = byWeek.get(m) ?? [];
    const mix = emptyMix();
    let minutes = 0;
    let atLeast = false;
    for (const x of list) {
      const min = overviewMinutes(x);
      if (min === null) { atLeast = true; continue; }
      minutes += min;
      const part = x.blocks.length ? intensityMix(x.blocks, x.sport) : null;
      const sum = part ? INTENSITY_BANDS.reduce((n, b) => n + part[b], 0) : 0;
      if (part && sum) for (const b of INTENSITY_BANDS) mix[b] += (part[b] / sum) * min;
      else mix.unknown += min;
    }
    const prev = out.at(-1);
    const delta = prev && prev.minutes && minutes ? Math.round((minutes / prev.minutes - 1) * 100) : null;
    out.push({
      monday: m, sessions: list, minutes, atLeast, mix, delta, light: delta !== null && delta <= LIGHT_WEEK_DELTA,
      toPublish: list.filter((x) => !x.published).length, done: list.filter((x) => x.done).length,
    });
  }
  return out;
}

/** Pourcentages d’une semaine, dans l’ordre des bandes, sans les parts nulles (arrondi : 100 % au total, à une unité près). */
export function overviewShares(mix: Record<OverviewBand, number>): { band: OverviewBand; pct: number }[] {
  const sum = OVERVIEW_BANDS.reduce((n, b) => n + mix[b], 0);
  if (!sum) return [];
  return OVERVIEW_BANDS.map((band) => ({ band, pct: Math.round((mix[band] / sum) * 100) })).filter((x) => x.pct > 0);
}
