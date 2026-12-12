import type { Sport } from './sports';
import { stepEstimate, structureTotals, type Block, type References, type Step } from './structure';

/**
 * Comparaison du réalisé au prévu (Jérôme, 8 déc. 2026) : le coach lit d’abord ce que l’élève a fait, le prévu en repère.
 * Échelle de la séance entière, faute de tours enregistrés : durée, distance, allure moyenne, et, quand un seul effort
 * domine la séance (au moins 60 % du temps prévu), l’allure moyenne face à sa cible personnelle. Calcul pur.
 */
export type CompareTone = 'ok' | 'over' | 'under';
export interface CompareRow { key: 'duration' | 'distance' | 'pace'; planned: number; done: number; delta: number; pct: number; tone: CompareTone }
export interface PaceTarget { zone: number | null; fast: number; slow: number; share: number; done: number; verdict: 'in' | 'faster' | 'slower'; by: number }
export interface PlanComparison { rows: CompareRow[]; target: PaceTarget | null }

/** Écart toléré avant de signaler (durée, distance, allure moyenne). */
export const COMPARE_TOLERANCE = 0.1;
/** Marge autour de la cible d’allure, en secondes par kilomètre. */
export const PACE_MARGIN_S = 5;

const PACE_SPORTS: Sport[] = ['running', 'trail'];

function row(key: CompareRow['key'], planned: number, done: number): CompareRow {
  const delta = done - planned;
  const pct = planned ? delta / planned : 0;
  return { key, planned, done, delta, pct, tone: Math.abs(pct) <= COMPARE_TOLERANCE ? 'ok' : delta > 0 ? 'over' : 'under' };
}

/** L’étape qui pèse le plus dans le temps prévu, avec sa part (0 à 1). */
function mainStep(blocks: Block[], sport: Sport, refs: References | undefined): { step: Step; share: number } | null {
  const weight = new Map<Step, number>();
  let total = 0;
  const walk = (b: Block, factor: number) => {
    if (b.type === 'repeat') { for (const s of b.steps) walk(s, factor * b.times); return; }
    const e = stepEstimate(b, sport, refs);
    const s = (b.measure.kind === 'time' ? b.measure.seconds : e.seconds ?? 0) * factor;
    total += s;
    if (b.intensity.kind !== 'none') weight.set(b, (weight.get(b) ?? 0) + s);
  };
  for (const b of blocks) walk(b, 1);
  let best: { step: Step; share: number } | null = null;
  for (const [step, s] of weight) if (total && (!best || s / total > best.share)) best = { step, share: s / total };
  return best;
}

export function compareToPlan(
  plan: { blocks: Block[]; sport: Sport; refs?: References; /** Durée déclarée de la séance, quand la structure n’en donne pas. */ seconds?: number | null },
  done: { seconds: number | null; meters: number | null },
): PlanComparison | null {
  const t = structureTotals(plan.blocks, { sport: plan.sport, refs: plan.refs });
  const plannedS = (t.unknownTime ? 0 : t.seconds) || plan.seconds || 0;
  const plannedM = t.unknownDistance ? 0 : t.totalMeters;
  const rows: CompareRow[] = [];
  if (plannedS && done.seconds) rows.push(row('duration', plannedS, done.seconds));
  if (plannedM && done.meters) rows.push(row('distance', plannedM, done.meters));
  const pace = PACE_SPORTS.includes(plan.sport);
  const donePace = done.seconds && done.meters ? Math.round(done.seconds / (done.meters / 1000)) : null;
  if (pace && plannedS && plannedM && donePace) rows.push(row('pace', Math.round(plannedS / (plannedM / 1000)), donePace));
  let target: PaceTarget | null = null;
  const main = pace && donePace ? mainStep(plan.blocks, plan.sport, plan.refs) : null;
  const range = main && main.share >= 0.6 ? stepEstimate(main.step, plan.sport, plan.refs).pace : null;
  if (main && range && donePace) {
    const fast = Math.min(range[0], range[1]);
    const slow = Math.max(range[0], range[1]);
    const verdict = donePace < fast - PACE_MARGIN_S ? 'faster' : donePace > slow + PACE_MARGIN_S ? 'slower' : 'in';
    target = { zone: main.step.intensity.kind === 'zone' ? Number(main.step.intensity.zone) : null, fast, slow, share: main.share, done: donePace, verdict, by: verdict === 'faster' ? fast - donePace : verdict === 'slower' ? donePace - slow : 0 };
  }
  return rows.length || target ? { rows, target } : null;
}
