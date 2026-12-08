/**
 * Tableau d’allures (audit par l’usage, décembre 2026) : pour une VMA, le temps de passage sur chaque distance
 * à chaque pourcentage. Un outil que les coachs de course connaissent ; rien n’est enregistré.
 */
export const PACE_TABLE_PERCENTS = [60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 120] as const;
export const PACE_TABLE_DISTANCES_M = [100, 200, 300, 400, 500, 800, 1000] as const;

export interface PaceTableRow { percent: number; kmh: number; secPerKm: number; splits: number[] }

/** Lignes du tableau ; vide si la VMA n’est pas un nombre plausible (8 à 26 km/h). */
export function paceTable(vmaKmh: number | null | undefined): PaceTableRow[] {
  if (typeof vmaKmh !== 'number' || !Number.isFinite(vmaKmh) || vmaKmh < 8 || vmaKmh > 26) return [];
  return PACE_TABLE_PERCENTS.map((percent) => {
    const kmh = (vmaKmh * percent) / 100;
    const secPerKm = Math.round(3600 / kmh);
    return { percent, kmh: Math.round(kmh * 10) / 10, secPerKm, splits: PACE_TABLE_DISTANCES_M.map((m) => Math.round((m / 1000) * (3600 / kmh))) };
  });
}

/** « 0:19 », « 3:09 » : minutes et secondes d’un temps de passage. */
export function formatSplit(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
