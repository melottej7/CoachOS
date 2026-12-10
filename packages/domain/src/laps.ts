import { z } from 'zod';
import type { Sport } from './sports';

/**
 * Décision 2026-12-10-blocs-de-seance · Les tours (« laps ») d’une activité : ceux de la montre (fichier FIT ou TCX) ou de
 * Strava. L’appli en tire les blocs rapides et leur allure par un calcul simple, sans IA (rien de Strava ne part à l’IA).
 */
export const LAPS_MAX = 60;

export const lapSchema = z.object({
  seconds: z.number().int().min(1).max(86400),
  distanceM: z.number().int().min(0).max(1_000_000).nullish().transform((v) => v ?? null),
}).strict();
export type ActivityLap = z.output<typeof lapSchema>;

/** Tours lisibles : au moins deux, durée entière, au plus LAPS_MAX ; sinon aucun. */
export function cleanLaps(raw: { seconds: number | null | undefined; distanceM: number | null | undefined }[]): ActivityLap[] {
  const laps = raw
    .map((l) => ({ seconds: Math.round(Number(l.seconds) || 0), distanceM: l.distanceM && l.distanceM > 0 ? Math.min(1_000_000, Math.round(l.distanceM)) : null }))
    .filter((l) => l.seconds >= 1 && l.seconds <= 86400);
  return laps.length >= 2 ? laps.slice(0, LAPS_MAX) : [];
}

export interface LapRow { n: number; seconds: number; distanceM: number | null; speedKmh: number | null; paceSecPerKm: number | null; fast: boolean }
export interface LapBlocks { rows: LapRow[]; fast: { count: number; seconds: number; distanceM: number; paceSecPerKm: number | null; speedKmh: number | null } | null }

/**
 * Blocs rapides : un tour est rapide quand sa vitesse dépasse le milieu entre le tour le plus lent et le plus rapide,
 * pourvu que l’écart soit net (12 % au moins) et qu’il y ait au moins trois tours mesurés. Un fractionné « 3 × 1000 »
 * donne ainsi ses trois efforts, sans l’échauffement ni les récupérations. Tours de moins de 20 s : jamais rapides.
 */
export function lapBlocks(laps: ActivityLap[], sport: Sport | null): LapBlocks {
  const pace = sport === 'running' || sport === 'trail' || sport === 'triathlon' || sport === 'duathlon' || sport === null;
  const rows: LapRow[] = laps.map((l, i) => {
    const v = l.distanceM ? l.distanceM / l.seconds : null;
    return { n: i + 1, seconds: l.seconds, distanceM: l.distanceM, speedKmh: v ? Math.round(v * 36) / 10 : null, paceSecPerKm: v && pace ? Math.round(1000 / v) : null, fast: false };
  });
  const measured = laps.map((l, i) => ({ i, v: l.distanceM && l.seconds >= 20 ? l.distanceM / l.seconds : null })).filter((x): x is { i: number; v: number } => x.v !== null);
  if (measured.length < 3) return { rows, fast: null };
  const vs = measured.map((x) => x.v);
  const lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi < lo * 1.12) return { rows, fast: null };
  const cut = (lo + hi) / 2;
  for (const x of measured) if (x.v > cut) rows[x.i]!.fast = true;
  const fast = rows.filter((r) => r.fast);
  if (!fast.length || fast.length === rows.length) return { rows: rows.map((r) => ({ ...r, fast: false })), fast: null };
  const seconds = fast.reduce((t, r) => t + r.seconds, 0);
  const distanceM = fast.reduce((t, r) => t + (r.distanceM ?? 0), 0);
  const v = distanceM / seconds;
  return { rows, fast: { count: fast.length, seconds, distanceM, speedKmh: Math.round(v * 36) / 10, paceSecPerKm: pace ? Math.round(1000 / v) : null } };
}
