import type { Sport } from './sports';
import { describeIntensity, describeMeasure, PHASE_LABELS, REP_SECONDS, stepEstimate, ZONE_CSS_PCT, ZONE_TARGET_PCT, type Block, type Phase, type References, type Step, type Zone } from './structure';
import { isStrength } from './sports';

// CE-E-04 (D-040) : forme de la séance, une barre par étape dans l’ordre réel (répétitions dépliées).
// Largeur = durée (estimée si la séance est en distance), hauteur = niveau d’intensité 1 à 7.

export interface ProfileBar {
  /** Position dans la séance dépliée (0…n-1). */
  index: number;
  phase: Phase;
  /** Niveau 1 (très facile) à 7 (maximal). */
  level: number;
  /** Le niveau vient d’une zone, d’un effort, d’une FC, d’une puissance ou d’une allure + VMA ; sinon il est supposé d’après la phase. */
  levelKnown: boolean;
  seconds: number;
  /** Étape prescrite en durée : la durée est déjà dans le libellé. */
  timed: boolean;
  /** Durée supposée pour le dessin (distance sans allure connue, ou bloc libre). */
  secondsApprox: boolean;
  /** « Récupération · 200 m · Z1 » */
  label: string;
  /** « répétition 3 sur 5 », ou « série 1 sur 3 · répétition 3 sur 5 » pour des répétitions imbriquées. */
  repeat: string | null;
}

/** Vitesse moyenne supposée, pour dessiner seulement (jamais affichée comme une estimation). */
const DRAW_SPEED: Record<Sport, number> = { running: 10, trail: 8, cycling: 25, swimming: 3, triathlon: 10, duathlon: 10, strength: 10, fitness: 10, hyrox: 10, crossfit: 10 };
const OPEN_SECONDS = 300;

function levelOfPct(pct: number, bounds: number[]): number {
  const k = bounds.findIndex((b) => pct < b);
  return k === -1 ? 7 : Math.max(1, k + 1);
}

/** Niveau d’intensité d’une étape (1 à 7) et s’il est connu. */
export function stepLevel(s: Step, sport: Sport, refs?: References): { level: number; known: boolean } {
  const i = s.intensity;
  switch (i.kind) {
    case 'zone': return { level: i.zone, known: true };
    case 'rpe': return { level: Math.max(1, Math.min(7, Math.round(((i.max ?? i.min) / 10) * 7))), known: true };
    case 'hr': if (i.unit === 'pct_max') return { level: levelOfPct(i.max ?? i.min, [65, 72, 80, 87, 92, 96]), known: true }; break;
    case 'power':
      if (i.unit === 'pct_ftp') return { level: levelOfPct(i.max ?? i.min, [56, 76, 91, 106, 121, 150]), known: true };
      if (refs?.ftpW) return { level: levelOfPct(((i.max ?? i.min) / refs.ftpW) * 100, [56, 76, 91, 106, 121, 150]), known: true };
      break;
    case 'pace':
      if (i.unit === 'per_km' && refs?.vmaKmh && (sport === 'running' || sport === 'trail' || s.sport === 'running' || s.sport === 'trail')) {
        const fastest = Math.min(i.min, i.max ?? i.min);
        const pct = (3600 / fastest / refs.vmaKmh) * 100;
        // Bornes basses des zones 2 à 7 (D-029).
        return { level: levelOfPct(pct, ([2, 3, 4, 5, 6, 7] as Zone[]).map((z) => ZONE_TARGET_PCT[z][0])), known: true };
      }
      if (i.unit === 'per_100m' && refs?.cssSecPer100) {
        const pct = (refs.cssSecPer100 / Math.min(i.min, i.max ?? i.min)) * 100;
        return { level: levelOfPct(pct, ([2, 3, 4, 5, 6, 7] as Zone[]).map((z) => ZONE_CSS_PCT[z][0])), known: true };
      }
      break;
    default: break;
  }
  const byPhase: Record<Phase, number> = { warmup: 2, cooldown: 2, recovery: 1, rest: 1, work: 4, other: 3 };
  return { level: byPhase[s.phase], known: false };
}

/** Séance dépliée en barres (plafonnée à 400 barres). */
export function sessionProfile(blocks: Block[], sport: Sport, refs?: References): ProfileBar[] {
  const out: ProfileBar[] = [];
  const walk = (bs: Block[], repeat: string | null) => {
    for (const b of bs) {
      if (out.length >= 400) return;
      if (b.type === 'repeat') {
        const nested = b.steps.some((x) => x.type === 'repeat');
        for (let k = 1; k <= b.times; k++) {
          const here = `${nested ? 'série' : 'répétition'} ${k} sur ${b.times}`;
          walk(b.steps, repeat ? `${repeat} · ${here}` : here);
        }
        continue;
      }
      const est = stepEstimate(b, sport, refs);
      const m = b.measure;
      let seconds: number;
      let approx = false;
      if (m.kind === 'time') seconds = m.seconds;
      else if (est.seconds) seconds = est.seconds;
      else if (m.kind === 'distance') { seconds = Math.round(m.meters / (DRAW_SPEED[b.sport ?? sport] / 3.6)); approx = true; }
      else if (m.kind === 'reps') { seconds = m.reps * REP_SECONDS; approx = true; }
      else { seconds = OPEN_SECONDS; approx = true; }
      const { level, known } = stepLevel(b, sport, refs);
      const intensity = describeIntensity(b.intensity);
      out.push({
        index: out.length, phase: b.phase, level, levelKnown: known, seconds: Math.max(1, seconds), timed: m.kind === 'time', secondsApprox: approx,
        label: [b.exercise ? b.exercise.name : PHASE_LABELS[b.phase], describeMeasure(m), intensity].filter(Boolean).join(' · '),
        repeat,
      });
    }
  };
  walk(blocks, null);
  return out;
}

/**
 * Bande de zones d’une carte de calendrier : les barres voisines de même zone réunies, [zone (0 = inconnue), secondes].
 * Vide pour une séance sans déroulé ou de renforcement : rien à montrer plutôt qu’une bande sans sens.
 */
export function cardProfile(blocks: Block[], sport: Sport, refs?: References): [zone: number, seconds: number][] {
  if (isStrength(sport)) return [];
  const out: [number, number][] = [];
  for (const x of sessionProfile(blocks, sport, refs)) {
    const zone = x.levelKnown ? x.level : 0;
    const last = out.at(-1);
    if (last && last[0] === zone) last[1] += x.seconds;
    else out.push([zone, x.seconds]);
  }
  return out.some(([z]) => z) ? out : [];
}

/**
 * D-243 · Part de l’intensité dans une séance, pour le volume d’un programme : endurance (Z1–Z2), spécifique (Z3–Z4),
 * intense (Z5–Z7) ; une séance de musculation compte en renforcement. Secondes (estimées pour une distance).
 */
export type IntensityBand = 'easy' | 'specific' | 'intense' | 'strength';
export const INTENSITY_BANDS: readonly IntensityBand[] = ['easy', 'specific', 'intense', 'strength'];
export const INTENSITY_BAND_LABELS: Record<IntensityBand, string> = { easy: 'Endurance (Z1–Z2)', specific: 'Spécifique (Z3–Z4)', intense: 'Intense (Z5–Z7)', strength: 'Renforcement' };

export function intensityMix(blocks: Block[], sport: Sport, refs?: References): Record<IntensityBand, number> {
  const out: Record<IntensityBand, number> = { easy: 0, specific: 0, intense: 0, strength: 0 };
  for (const b of sessionProfile(blocks, sport, refs)) {
    const band: IntensityBand = isStrength(sport) ? 'strength' : b.level <= 2 ? 'easy' : b.level <= 4 ? 'specific' : 'intense';
    out[band] += b.seconds;
  }
  return out;
}
