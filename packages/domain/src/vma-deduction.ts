import { describeReference, vmaFromBilan, type BilanReferenceAnswers } from './bilan-references';
import { formatChrono } from './athlete-profile';
import { addDays, formatShortDate, type LocalDate } from './dates';
import { vmaFromRace, vmaFromTest, type Performance } from './performances';

/**
 * D-266 · Demande du fondateur : « Il faut prendre la VMA par rapport aux données qu’elle a transmises, la déduire si
 * elle n’est pas donnée clairement. » Sans VMA, une séance en minutes n’a pas de distance : CoachOS n’additionnait que
 * les parties en mètres (« 1,6 km » pour 54 minutes de course). Ordre des sources :
 * 1. la VMA fixée par le coach ;
 * 2. le meilleur résultat enregistré depuis un an (course de 3 à 21,1 km, test de 6 minutes) ;
 * 3. le repère du bilan (chrono récent ou test de 6 minutes) ;
 * 4. l’allure de ses sorties réalisées depuis 4 mois (durée et distance du retour) : une sortie se court en moyenne
 *    vers 70 % de la VMA.
 * Sert aux estimations (durée, distance) ; les allures cibles restent celles de la VMA fixée.
 */
export type VmaOrigin = 'fixed' | 'performance' | 'bilan' | 'sessions';

export interface VmaDeduction {
  vmaKmh: number;
  origin: VmaOrigin;
  /** D’où vient le chiffre, en clair : « 10 km en 46:30 (12 oct.) », « 3 sorties réalisées, 6:05/km en moyenne ». */
  from: string | null;
}

export interface RunDone { meters: number; seconds: number; on: LocalDate; /** D-270 : titre de la séance, pour la justification. */ title?: string }

/** D-270 : VMA d’après les sorties réalisées depuis 4 mois (médiane de leurs allures ÷ 70 %), avec les sorties retenues. */
export interface RunsEstimate { vmaKmh: number; medianKmh: number; used: RunDone[]; since: LocalDate }
export function vmaFromRuns(runs: readonly RunDone[], today: LocalDate): RunsEstimate | null {
  const since = addDays(today, -120);
  const used = runs
    .filter((r) => r.on >= since && r.on <= today && r.meters >= 2000 && r.seconds >= 600)
    .filter((r) => { const v = (r.meters / r.seconds) * 3.6; return v >= 5 && v <= 22; })
    .sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
  if (!used.length) return null;
  const speeds = used.map((r) => (r.meters / r.seconds) * 3.6).sort((a, b) => a - b);
  const mid = speeds.length / 2;
  const median = speeds.length % 2 ? speeds[Math.floor(mid)]! : (speeds[mid - 1]! + speeds[mid]!) / 2;
  return { vmaKmh: round1(Math.min(24, Math.max(8, median / RUN_SHARE_OF_VMA))), medianKmh: median, used, since };
}
/** « 4 sorties réalisées, 6:05/km en moyenne ». */
export const describeRuns = (e: RunsEstimate) => `${e.used.length} sortie${e.used.length > 1 ? 's' : ''} réalisée${e.used.length > 1 ? 's' : ''}, ${pace(e.medianKmh)} en moyenne`;

/** Part de la VMA tenue en moyenne sur une sortie ordinaire (footing, fractionné récupérations comprises). */
export const RUN_SHARE_OF_VMA = 0.7;
const round1 = (x: number) => Math.round(x * 10) / 10;
const pace = (kmh: number) => { const s = Math.round(3600 / kmh); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}/km`; };
const km = (m: number) => (m % 1000 === 0 ? `${m / 1000} km` : `${String(round1(m / 1000)).replace('.', ',')} km`);

export function deduceVma(input: {
  fixed: number | null;
  performances: readonly Performance[];
  bilan: BilanReferenceAnswers | null;
  runs: readonly RunDone[];
  today: LocalDate;
}): VmaDeduction | null {
  if (input.fixed) return { vmaKmh: input.fixed, origin: 'fixed', from: null };

  const yearAgo = addDays(input.today, -365);
  let best: { v: number; p: Performance } | null = null;
  for (const p of input.performances) {
    if (p.doneOn < yearAgo || (p.sport !== 'running' && p.sport !== 'trail')) continue;
    const v = p.kind === 'test' ? vmaFromTest(p) ?? vmaFromRace(p.distanceM, p.durationS) : p.kind === 'race' ? vmaFromRace(p.distanceM, p.durationS) : null;
    if (v && (!best || v > best.v)) best = { v, p };
  }
  if (best) {
    const { p } = best;
    return { vmaKmh: best.v, origin: 'performance', from: `${p.name ? `${p.name}, ` : ''}${km(p.distanceM)} en ${formatChrono(p.durationS)} (${formatShortDate(p.doneOn)})` };
  }

  const fromBilan = input.bilan ? vmaFromBilan(input.bilan) : null;
  if (fromBilan) return { vmaKmh: fromBilan, origin: 'bilan', from: describeReference(input.bilan!) };

  const fromRuns = vmaFromRuns(input.runs, input.today);
  if (fromRuns) return { vmaKmh: fromRuns.vmaKmh, origin: 'sessions', from: describeRuns(fromRuns) };
  return null;
}

export const VMA_ORIGIN_LABELS: Record<VmaOrigin, string> = {
  fixed: 'fixée par le coach',
  performance: 'déduite de son résultat',
  bilan: 'déduite de son bilan',
  sessions: 'déduite de ses sorties',
};
