import { DEFAULT_AUTONOMY, type Autonomy } from './autonomy';
import type { Modules } from './sports';

/**
 * Décision 2026-12-08-packs-metier · Un pack métier par spécialité, choisi d’après les sports encadrés du profil de
 * l’espace (D-102) : ce que CoachOS regarde, comment il en parle, quelles bornes il propose par défaut. Endurance et
 * musculation d’abord ; une nouvelle spécialité = un pack de plus ici (et ses sports).
 */
export const PACK_IDS = ['endurance', 'strength', 'hybrid'] as const;
export type PackId = (typeof PACK_IDS)[number];

export interface Pack {
  label: string;
  /** Ce que l’IA doit regarder en priorité (brief du matin et assistant). */
  focus: string;
  /** Ce qui s’adapte dans l’app, dit au coach. */
  adapts: string[];
  /** Bornes proposées la première fois que le coach règle « Ce que CoachOS fait de lui-même ». */
  autonomy: Autonomy;
}

export const PACKS: Record<PackId, Pack> = {
  endurance: {
    label: 'Endurance',
    focus: 'endurance (course, trail, vélo, natation, enchaînements) : régularité, volume de la semaine, séances intenses ressenties trop dures, objectif daté proche',
    adapts: ['Séances CoachOS et éducatifs d’endurance', 'Allures, zones et VMA dans le dossier de l’élève', 'Forme et fatigue (charge 7 jours contre 28)', 'Après un retour très dur : alléger 3 jours de 20 %'],
    autonomy: DEFAULT_AUTONOMY,
  },
  strength: {
    label: 'Musculation et préparation physique',
    focus: 'musculation et préparation physique : régularité, séances ressenties trop dures (effort 9 ou 10), charges qui stagnent, technique avant la charge',
    adapts: ['Séances CoachOS de musculation et catalogue d’exercices', 'Charges réalisées et progression par exercice', 'Seule spécialité de l’espace : après un retour très dur, alléger 2 jours de 15 %, dès un effort de 9'],
    autonomy: { hard: { level: 'off', effortMin: 9, days: 2, cutPct: 15 }, missed: { level: 'off', count: 2 } },
  },
  // Décision 2026-12-08-specialites-fitness : remise en forme, Hyrox, CrossFit.
  hybrid: {
    label: 'Fitness et entraînement hybride',
    focus: 'remise en forme, Hyrox et CrossFit : régularité d’abord, technique des mouvements avant le chrono, séances intenses enchaînées sans récupération, course entre les stations pour Hyrox, objectif de compétition proche',
    adapts: ['Remise en forme, Hyrox et CrossFit dans le bilan et les objectifs', 'Séances par exercices, avec les formats du métier', 'Après un retour très dur : alléger 2 jours de 20 %, dès un effort de 9'],
    autonomy: { hard: { level: 'off', effortMin: 9, days: 2, cutPct: 20 }, missed: { level: 'off', count: 2 } },
  },
};

export function packsOf(m: Modules): PackId[] {
  const on: Record<PackId, boolean> = { endurance: m.endurance, strength: m.strength && (m.lifting ?? true), hybrid: m.hybrid ?? false };
  return PACK_IDS.filter((p) => on[p]);
}

/** Bornes par défaut : celles du pack si l’espace n’en a qu’un, sinon les bornes d’endurance (les plus courantes). */
export function defaultAutonomyFor(m: Modules): Autonomy {
  const p = packsOf(m);
  return p.length === 1 ? PACKS[p[0]!].autonomy : DEFAULT_AUTONOMY;
}

/** La ligne « spécialité » donnée à l’IA. */
export function packFocus(m: Modules): string {
  return packsOf(m).map((p) => PACKS[p].focus).join(' ; ');
}
