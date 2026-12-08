import { z } from 'zod';
import { ENDURANCE_DEFS, ENDURANCE_METHOD_INFO, ENDURANCE_METHODS, type EnduranceMethod } from './coachos-endurance';
import { HYBRID_DEFS, HYBRID_METHOD_INFO, HYBRID_METHODS, type HybridMethod } from './coachos-hybrid';
import { CATALOG_EXERCISES } from './exercise-catalog';
import { foldText } from './exercise-picker';
import { MACHINE_EXERCISES } from './gym-machines';
import type { LibraryCategory, LibraryWorkout, TemplateLevel } from './library';
import { parseNotation } from './notation';
import type { Modules, Sport } from './sports';
import type { Block } from './structure';
import { isHybrid, isStrength } from './sports';

/**
 * D-214 · Séances CoachOS : une cinquantaine de séances de musculation toutes prêtes, par méthode et par niveau, écrites
 * dans la notation de l’éditeur avec les exercices du catalogue (départ, gainage et poids du corps, machines).
 * Elles vivent dans le code, pas en base : en lecture seule pour tous les coachs, distinctes de leurs séances types.
 * Le coach en part pour une séance d’élève (la séance CoachOS ne change pas) ou la copie dans ses séances types pour la modifier.
 *
 * Repères par niveau, corrigés le 2 décembre 2026. Source lue en entier : ACSM, « Progression Models in Resistance Training
 * for Healthy Adults », Medicine & Science in Sports & Exercise, 2009 (doi 10.1249/MSS.0b013e3181915670) :
 * - Débutant : tout le corps 2 à 3 jours par semaine, 1 à 3 séries de 8 à 12.
 * - Intermédiaire : 3 jours en corps entier, ou 4 en haut / bas (chaque grand muscle deux fois par semaine).
 * - Confirmé : 4 à 6 jours, le split par muscle est courant ; en prise de muscle, 3 à 6 séries de 1 à 12, surtout 6 à 12.
 * - Repos : 1 à 2 min ; 2 à 3 min et plus sur les gros mouvements lourds (3 à 5 min en force).
 * Choix de CoachOS, absents de ce texte : l’effort sur 10 et les répétitions en réserve ; des séries jusqu’à 15 chez le
 * débutant ; la Smith machine chez le confirmé (l’ACSM y met l’accent sur les charges libres, que le catalogue n’a pas).
 * L’initiation à la force, d’abord en 4 × 6, suit l’ACSM depuis le 2 décembre (3 × 8, accord du fondateur).
 * Split sur 4 jours ou push-pull-legs sur 3 : chaque muscle environ une fois par semaine.
 * Gainage du dos : d’après l’article de l’ACE sur les trois exercices de McGill (crunch partiel, planche latérale, bird dog ;
 * tenues de 8 à 10 s au plus). Coureurs : résumés d’études lus seulement par la recherche, d’où des consignes prudentes.
 * Pas de charge écrite : le coach ajoute les kilos.
 * Consignes générales, sans avis médical.
 */

const STRENGTH_METHODS = ['full-body', 'upper-lower', 'ppl', 'split', 'force', 'hypertrophy', 'circuit', 'endurance', 'core'] as const;
type StrengthMethod = (typeof STRENGTH_METHODS)[number];
/**
 * Méthodes de musculation (D-214), objectifs des sports d’endurance (bibliothèque, tranche 2), puis ceux de la remise
 * en forme, d’Hyrox et du CrossFit (décision 2026-12-08-seances-hybrides).
 */
export const COACHOS_METHODS = [...STRENGTH_METHODS, ...ENDURANCE_METHODS, ...HYBRID_METHODS] as const;
export type CoachosMethod = StrengthMethod | EnduranceMethod | HybridMethod;
const STRENGTH_LABELS: Record<StrengthMethod, string> = {
  'full-body': 'Full body', 'upper-lower': 'Haut / Bas', ppl: 'Push-pull-legs', split: 'Split par muscle', force: 'Force',
  hypertrophy: 'Hypertrophie', circuit: 'Circuit', endurance: 'Coureurs et endurance', core: 'Gainage',
};
const STRENGTH_HINTS: Record<StrengthMethod, string> = {
  'full-body': 'Tout le corps à chaque séance, 2 à 3 fois par semaine. La base pour débuter ou reprendre.',
  'upper-lower': 'Haut du corps un jour, bas du corps le suivant : 4 séances, chaque muscle deux fois par semaine.',
  ppl: 'Poussée, tirage, jambes : en 3 séances, chaque muscle une fois par semaine ; en 6, deux fois. Pour qui s’entraîne déjà régulièrement.',
  split: 'Un ou deux groupes musculaires par séance, beaucoup de volume, chaque muscle environ une fois par semaine : pour les confirmés, 4 séances.',
  force: 'Peu de répétitions, charges lourdes, longs repos : 5 × 5 et apparentées.',
  hypertrophy: 'Prise de muscle : 8 à 15 répétitions proches de l’échec, supersets, temps sous tension.',
  circuit: 'Exercices enchaînés avec peu de repos : endurance musculaire et cardio dans la même séance.',
  endurance: 'Renforcement pour la course, le vélo et le trail : force, pliométrie, mollets, hanches et gainage.',
  core: 'Gainage du tronc et du dos : tenir une position et bouger sans perdre l’alignement.',
};
const isStrengthMethod = (m: CoachosMethod): m is StrengthMethod => (STRENGTH_METHODS as readonly string[]).includes(m);
const isHybridMethod = (m: CoachosMethod): m is HybridMethod => (HYBRID_METHODS as readonly string[]).includes(m);
/** Sport, libellé, ligne et catégorie d’une méthode d’endurance ou hybride. */
const infoOf = (m: EnduranceMethod | HybridMethod) => (isHybridMethod(m) ? HYBRID_METHOD_INFO[m] : ENDURANCE_METHOD_INFO[m]);
const OTHER_METHODS = [...ENDURANCE_METHODS, ...HYBRID_METHODS];
export const COACHOS_METHOD_LABELS: Record<CoachosMethod, string> = {
  ...STRENGTH_LABELS, ...Object.fromEntries(OTHER_METHODS.map((m) => [m, infoOf(m).label])) as Record<EnduranceMethod | HybridMethod, string>,
};
/** Une ligne pour situer la méthode, lue par le coach. */
export const COACHOS_METHOD_HINTS: Record<CoachosMethod, string> = {
  ...STRENGTH_HINTS, ...Object.fromEntries(OTHER_METHODS.map((m) => [m, infoOf(m).hint])) as Record<EnduranceMethod | HybridMethod, string>,
};
/** Sport d’une méthode. */
export const coachosMethodSport = (m: CoachosMethod): Sport => (isStrengthMethod(m) ? 'strength' : infoOf(m).sport);
/** Catégorie de la bibliothèque d’une séance CoachOS (copie, liste). */
export const coachosMethodCategory = (m: CoachosMethod): LibraryCategory => (isStrengthMethod(m) ? 'strength' : infoOf(m).category);
/** Les méthodes d’un sport, dans l’ordre. */
export const coachosMethodsOf = (sport: Sport): CoachosMethod[] => COACHOS_METHODS.filter((m) => coachosMethodSport(m) === sport);
/** Sports qui ont des séances CoachOS : musculation d’abord (D-214), puis remise en forme, Hyrox et CrossFit, puis l’endurance. */
export const COACHOS_SPORTS: readonly Sport[] = ['strength', 'fitness', 'hyrox', 'crossfit', 'running', 'cycling', 'swimming', 'trail', 'triathlon', 'duathlon'];

export type CoachosSessionId = `coachos-${string}`;
export const isCoachosSessionId = (v: string | null | undefined): v is CoachosSessionId => typeof v === 'string' && /^coachos-[a-z0-9-]{2,60}$/.test(v);

/** Charge utile d’une copie : la séance CoachOS d’origine (payload.meta). */
export interface CoachosMeta { source: 'coachos'; session: CoachosSessionId }
export const copyCoachosSchema = z
  .object({ sessionId: z.string().max(80).refine(isCoachosSessionId, { message: 'Séance CoachOS inconnue' }) })
  .strict();

interface Def {
  /** Identifiant stable, sans le préfixe « coachos- ». Ne jamais renommer : les copies des coachs s’y réfèrent. */
  id: string;
  method: StrengthMethod;
  level: TemplateLevel;
  title: string;
  /** Lignes de notation, enchaînées par « + ». */
  lines: string[];
  /** Consignes générales, lues par l’élève. */
  tips: string;
}

export interface CoachosSession {
  id: CoachosSessionId;
  /** Musculation (D-214) ou sport d’endurance (tranche 2). */
  sport: Sport;
  method: CoachosMethod;
  level: TemplateLevel;
  workout: LibraryWorkout;
  /** Clés du catalogue des exercices de la séance, dans l’ordre, sans doublon. */
  keys: string[];
}

// Repères répétés dans les consignes.
const RIR_D = 'Garde 2 à 3 répétitions en réserve à chaque série. Quand toutes les séries passent facilement, ajoute un peu de charge la fois suivante.';
const RIR_I = 'Finis chaque série à 1 ou 2 répétitions de l’échec. Note tes charges : on monte quand le haut de la fourchette passe sur toutes les séries.';
const RIR_C = 'Effort 8 à 9 sur 10 sur les séries de travail ; échauffe-toi par paliers sur le premier exercice.';

// Échauffements et retours au calme récurrents (cardio sur machine, D-196).
const VELO = "échauffement 8' vélo RPE3";
const RAMEUR = "échauffement 6' rameur RPE3";
const TAPIS = "échauffement 8' marche inclinée sur tapis RPE3";

const D = 'beginner', I = 'intermediate', C = 'advanced';

const DEFS: Def[] = [
  // ——— Full body : tout le corps à chaque séance ———
  { id: 'fb-machines-a', method: 'full-body', level: D, title: 'Full body machines A', tips: `${RIR_D} 2 à 3 séances par semaine, un jour de repos entre deux. Alterne avec la séance B.`, lines: [
    VELO, "3×12 Presse à cuisses RPE6 R1'30", "3×12 Développé assis à la machine RPE6 R1'30", "3×12 Tirage vertical RPE6 R1'30",
    "2×12 Leg curl assis RPE6 R1'", "2×12 Développé épaules à la machine RPE6 R1'", '3×(30" Planche + repos 30")'] },
  { id: 'fb-machines-b', method: 'full-body', level: D, title: 'Full body machines B', tips: `${RIR_D} 2 à 3 séances par semaine, un jour de repos entre deux. Alterne avec la séance A.`, lines: [
    RAMEUR, "3×12 Leg extension RPE6 R1'", "3×12 Rowing assis RPE6 R1'30", "3×12 Développé incliné à la machine RPE6 R1'30",
    "2×15 Abducteurs à la machine RPE6 R1'", "2×12 Extension lombaire à la machine RPE6 R1'", '3×10 Dead bug « par côté » R30"'] },
  { id: 'fb-halteres', method: 'full-body', level: D, title: 'Full body haltères', tips: `${RIR_D} Une paire d’haltères légers à moyens suffit ; prends plus lourd pour le squat.`, lines: [
    RAMEUR, "3×12 Squat goblet RPE6 R1'30", "3×10 Développé couché haltères RPE6 R1'30", "3×10 Rowing haltère un bras « par bras » R1'",
    "2×10 Fentes arrière « par jambe » R1'", "2×12 Élévations latérales R1'", '3×(30" Planche + repos 30")'] },
  { id: 'fb-maison', method: 'full-body', level: D, title: 'Full body maison sans matériel', tips: 'Sur un tapis, chez toi. Quand 15 répétitions passent facilement, passe à la version plus dure : pompes au sol, squat plus lent, pont fessier sur une jambe.', lines: [
    "échauffement 3' Jumping jacks", "3×12 Squat R1'", "3×10 Pompes inclinées R1'", "3×12 Pont fessier R1'", "3×10 Fentes arrière « par jambe » R1'",
    "3×10 Superman R45\"", '3×(30" Planche + repos 30")'] },
  { id: 'fb-reprise', method: 'full-body', level: D, title: 'Full body reprise en douceur', tips: 'Pour reprendre après une longue pause : charges légères (effort 5 sur 10) et aucune douleur. Deux semaines ainsi, puis passe aux séances Full body machines.', lines: [
    TAPIS, "2×15 Presse à cuisses RPE5 R1'", "2×15 Tirage vertical RPE5 R1'", "2×15 Développé assis à la machine RPE5 R1'", "2×12 Pont fessier R1'",
    '2×10 Bird dog « par côté » R30"', '2×(20" Planche + repos 40")', "calme 2' Chat-vache"] },
  { id: 'fb-inter-a', method: 'full-body', level: I, title: 'Full body intermédiaire A', tips: `${RIR_I} 3 séances par semaine en alternant A et B.`, lines: [
    RAMEUR, "4×8 Squat à la Smith machine RPE7 R2'", "3×8 Développé couché haltères RPE7 R2'", "3×10 Rowing assis RPE7 R1'30",
    "3×10 Soulevé de terre jambes tendues RPE7 R1'30", "3×12 Élévations latérales R1'", "3×12 Crunch à genoux à la corde R45\""] },
  { id: 'fb-inter-b', method: 'full-body', level: I, title: 'Full body intermédiaire B', tips: `${RIR_I} 3 séances par semaine en alternant A et B.`, lines: [
    VELO, "3×10 Fente bulgare RPE7 « par jambe » R1'30", "3×8 Développé épaules assis à la Smith machine RPE7 R2'", "3×8 Tirage vertical RPE7 R1'30",
    "3×10 Hip thrust RPE7 R1'30", "3×12 Leg curl allongé R1'", "3×(10 Curl biceps + 12 Extension des triceps à la corde + repos 1')", '3×10 Pallof press « par côté » R30"'] },
  { id: 'fb-confirme', method: 'full-body', level: C, title: 'Full body force et volume', tips: `${RIR_C} 2 à 3 séances par semaine ; les autres jours, marche ou cardio léger.`, lines: [
    RAMEUR, "5×5 Squat à la Smith machine RPE8 R3'", "4×6 Développé couché à la Smith machine RPE8 R2'30", "4×6 Rowing buste penché à la Smith machine RPE8 R2'",
    "3×8 Soulevé de terre jambes tendues à la Smith machine RPE8 R2'", "3×6 Tractions RPE8 R2'", "3×10 Développé épaules à la machine RPE8 R1'30", '3×(30" Hollow (position creuse) + repos 30")'] },

  // ——— Haut / Bas : chaque muscle deux fois par semaine en 4 séances ———
  { id: 'hb-haut-d', method: 'upper-lower', level: D, title: 'Haut du corps débutant', tips: `${RIR_D} Alterne avec « Bas du corps débutant », 2 à 4 séances par semaine.`, lines: [
    RAMEUR, "3×12 Développé assis à la machine RPE6 R1'30", "3×12 Tirage vertical RPE6 R1'30", "3×12 Rowing assis RPE6 R1'30",
    "2×12 Développé épaules à la machine RPE6 R1'", "2×12 Curl biceps à la machine R1'", "2×12 Extension des triceps à la corde R1'"] },
  { id: 'hb-bas-d', method: 'upper-lower', level: D, title: 'Bas du corps débutant', tips: `${RIR_D} Alterne avec « Haut du corps débutant », 2 à 4 séances par semaine.`, lines: [
    VELO, "3×12 Presse à cuisses RPE6 R1'30", "3×12 Leg curl assis RPE6 R1'", "3×12 Leg extension RPE6 R1'", "3×12 Pont fessier R1'",
    "2×15 Mollets debout à la machine R1'", '3×10 Dead bug « par côté » R30"'] },
  { id: 'hb-haut-i', method: 'upper-lower', level: I, title: 'Haut du corps intermédiaire', tips: `${RIR_I} Haut, bas, repos, haut, bas : 4 séances par semaine.`, lines: [
    RAMEUR, "4×8 Développé couché à la Smith machine RPE7 R2'", "4×8 Rowing buste penché à la Smith machine RPE7 R2'", "3×10 Développé épaules assis à la Smith machine RPE7 R1'30",
    "3×10 Tirage vertical prise serrée RPE7 R1'30", "3×(12 Élévation latérale à la poulie + 12 Face pull + repos 1')", "3×(10 Curl biceps à la poulie basse + 10 Extension des triceps au-dessus de la tête + repos 1')"] },
  { id: 'hb-bas-i', method: 'upper-lower', level: I, title: 'Bas du corps intermédiaire', tips: `${RIR_I} Haut, bas, repos, haut, bas : 4 séances par semaine.`, lines: [
    VELO, "4×8 Squat à la Smith machine RPE7 R2'30", "3×10 Soulevé de terre jambes tendues RPE7 R2'", "3×10 Fentes marchées « par jambe » R1'30",
    "3×12 Leg curl allongé RPE7 R1'", "3×15 Mollets debout à la machine R1'", "3×12 Crunch à genoux à la corde R45\""] },
  { id: 'hb-haut-c', method: 'upper-lower', level: C, title: 'Haut du corps confirmé', tips: `${RIR_C} 4 séances par semaine en alternant haut et bas.`, lines: [
    RAMEUR, "4×6 Développé couché à la Smith machine RPE8 R2'30", "4×6 Tractions RPE8 R2'30", "3×8 Développé incliné à la Smith machine RPE8 R2'",
    "3×8 Rowing un bras à la poulie RPE8 « par bras » R1'30", "3×10 Développé épaules à la machine RPE8 R1'30",
    "3×(12 Élévations latérales + 15 Oiseau aux poulies croisées + repos 1')", "3×(10 Curl biceps + 10 Dips assis à la machine + repos 1'30)"] },
  { id: 'hb-bas-c', method: 'upper-lower', level: C, title: 'Bas du corps confirmé', tips: `${RIR_C} 4 séances par semaine en alternant haut et bas.`, lines: [
    VELO, "5×5 Squat à la Smith machine RPE8 R3'", "4×8 Soulevé de terre jambes tendues à la Smith machine RPE8 R2'30", "3×10 Fente bulgare RPE8 « par jambe » R1'30",
    "3×10 Hack squat RPE8 R2'", "3×12 Leg curl assis RPE8 R1'", "4×12 Mollets debout à la Smith machine R1'", '3×(30" Hollow (position creuse) + repos 30")'] },

  // ——— Push-pull-legs : poussée, tirage, jambes ———
  { id: 'ppl-push-i', method: 'ppl', level: I, title: 'Push intermédiaire (poussée)', tips: `${RIR_I} Push, Pull, Legs puis un jour de repos ; chaque muscle revient une à deux fois par semaine.`, lines: [
    RAMEUR, "4×8 Développé couché haltères RPE7 R2'", "3×10 Développé incliné à la machine RPE7 R1'30", "3×10 Développé épaules à la machine RPE7 R1'30",
    "3×12 Élévations latérales R1'", "3×12 Écarté à la machine (butterfly) R1'", "3×12 Extension des triceps à la corde R1'"] },
  { id: 'ppl-pull-i', method: 'ppl', level: I, title: 'Pull intermédiaire (tirage)', tips: `${RIR_I} Push, Pull, Legs puis un jour de repos ; chaque muscle revient une à deux fois par semaine.`, lines: [
    RAMEUR, "4×8 Tirage vertical RPE7 R2'", "3×10 Rowing assis RPE7 R1'30", "3×10 Rowing haltère un bras RPE7 « par bras » R1'30",
    "3×15 Face pull R1'", "3×12 Oiseau à la machine (pec deck inversé) R1'", "3×10 Curl biceps R1'", "3×12 Extension lombaire au banc à 45° R1'"] },
  { id: 'ppl-legs-i', method: 'ppl', level: I, title: 'Legs intermédiaire (jambes)', tips: `${RIR_I} Push, Pull, Legs puis un jour de repos ; chaque muscle revient une à deux fois par semaine.`, lines: [
    VELO, "4×8 Squat à la Smith machine RPE7 R2'30", "3×10 Soulevé de terre jambes tendues RPE7 R2'", "3×12 Presse à cuisses RPE7 R1'30",
    "3×12 Leg curl assis R1'", "3×12 Leg extension R1'", "4×15 Mollets à la presse R1'"] },
  { id: 'ppl-push-c', method: 'ppl', level: C, title: 'Push confirmé (poussée)', tips: `${RIR_C} 6 séances par semaine (Push, Pull, Legs deux fois) ou 3 avec un jour de repos entre chaque.`, lines: [
    RAMEUR, "5×5 Développé couché à la Smith machine RPE8 R3'", "4×8 Développé incliné à la Smith machine RPE8 R2'", "3×8 Développé épaules assis à la Smith machine RPE8 R2'",
    "3×12 Écarté aux poulies de haut en bas R1'", "4×15 Élévation latérale à la poulie « par bras » R45\"", "3×10 Dips assis à la machine RPE8 R1'30", "3×12 Extension des triceps au-dessus de la tête R1'"] },
  { id: 'ppl-pull-c', method: 'ppl', level: C, title: 'Pull confirmé (tirage)', tips: `${RIR_C} 6 séances par semaine (Push, Pull, Legs deux fois) ou 3 avec un jour de repos entre chaque.`, lines: [
    RAMEUR, "4×6 Tractions RPE8 R2'30", "4×8 Rowing buste penché à la Smith machine RPE8 R2'", "3×10 Tirage vertical prise serrée RPE8 R1'30",
    "3×12 Tirage bras tendus à la poulie R1'", "3×15 Oiseau aux poulies croisées R1'", "3×10 Curl biceps à la poulie basse R1'", "3×12 Curl biceps à la machine R1'"] },
  { id: 'ppl-legs-c', method: 'ppl', level: C, title: 'Legs confirmé (jambes)', tips: `${RIR_C} 6 séances par semaine (Push, Pull, Legs deux fois) ou 3 avec un jour de repos entre chaque.`, lines: [
    VELO, "5×5 Squat à la Smith machine RPE8 R3'", "4×8 Soulevé de terre jambes tendues à la Smith machine RPE8 R2'30", "3×10 Hack squat RPE8 R2'",
    "3×10 Fente à la Smith machine RPE8 « par jambe » R1'30", "3×12 Leg curl allongé RPE8 R1'", "4×12 Mollets debout à la Smith machine R1'", "3×12 Relevés de jambes allongé R1'"] },

  // ——— Split par groupe musculaire : beaucoup de volume par muscle ———
  { id: 'split-pecs-triceps', method: 'split', level: C, title: 'Split : pectoraux et triceps', tips: `${RIR_C} Split sur 4 jours : pectoraux-triceps, dos-biceps, jambes, épaules-abdos. Un jour de repos après les jambes.`, lines: [
    RAMEUR, "4×8 Développé couché à la Smith machine RPE8 R2'30", "4×10 Développé incliné à la machine RPE8 R2'", "3×12 Écarté aux poulies de bas en haut R1'",
    "3×12 Écarté à la machine (butterfly) R1'", "3×10 Dips assis à la machine RPE8 R1'30", "3×12 Extension des triceps à la corde R1'", "3×12 Extension des triceps au-dessus de la tête R1'"] },
  { id: 'split-dos-biceps', method: 'split', level: C, title: 'Split : dos et biceps', tips: `${RIR_C} Split sur 4 jours : pectoraux-triceps, dos-biceps, jambes, épaules-abdos. Un jour de repos après les jambes.`, lines: [
    RAMEUR, "4×6 Tractions RPE8 R2'30", "4×8 Rowing buste penché à la Smith machine RPE8 R2'", "3×10 Tirage vertical prise inversée RPE8 R1'30",
    "3×10 Rowing un bras à la poulie « par bras » R1'30", "3×12 Tirage bras tendus à la poulie R1'", "3×10 Curl biceps R1'", "3×12 Curl biceps à la poulie basse R1'"] },
  { id: 'split-jambes', method: 'split', level: C, title: 'Split : jambes complètes', tips: `${RIR_C} Split sur 4 jours : pectoraux-triceps, dos-biceps, jambes, épaules-abdos. Un jour de repos après les jambes.`, lines: [
    VELO, "4×8 Squat à la Smith machine RPE8 R3'", "4×10 Presse à cuisses RPE8 R2'", "3×10 Soulevé de terre jambes tendues à la Smith machine RPE8 R2'",
    "3×12 Leg extension R1'", "3×12 Leg curl assis R1'", "3×15 Adducteurs à la machine R1'", "4×15 Mollets à la presse R45\""] },
  { id: 'split-epaules-abdos', method: 'split', level: C, title: 'Split : épaules et abdos', tips: `${RIR_C} Split sur 4 jours : pectoraux-triceps, dos-biceps, jambes, épaules-abdos. Un jour de repos après les jambes.`, lines: [
    RAMEUR, "4×8 Développé épaules assis à la Smith machine RPE8 R2'", "4×12 Élévations latérales à la machine R1'", "3×15 Élévation latérale à la poulie « par bras » R45\"",
    "3×15 Oiseau à la machine (pec deck inversé) R1'", "3×15 Face pull R1'", "3×12 Crunch à genoux à la corde R45\"", '3×10 Bûcheron à la poulie « par côté » R45"', '3×(30" Hollow (position creuse) + repos 30")'] },

  // ——— Force : 5 × 5 et apparentées ———
  { id: 'force-initiation', method: 'force', level: D, title: 'Initiation à la force', tips: 'Découvre les charges plus lourdes en sécurité : séries de 8, technique parfaite, effort 6 sur 10, repos complet. Ajoute 1 à 2 kg par séance tant que le mouvement reste propre.', lines: [
    RAMEUR, "3×8 Squat goblet RPE6 « descente en 3 s » R2'", "3×8 Développé couché haltères RPE6 R2'", "3×8 Rowing assis RPE6 R2'",
    "3×8 Soulevé de terre jambes tendues « dos plat » R1'30", '3×(20" Planche + repos 40")'] },
  { id: 'force-5x5-a', method: 'force', level: I, title: '5 × 5 A', tips: 'Trois séances par semaine en alternant A et B. Même charge sur les cinq séries ; quand les 5 × 5 passent, ajoute 2,5 kg la séance suivante. Échauffe-toi avec 2 ou 3 séries plus légères avant la première série de travail.', lines: [
    RAMEUR, "5×5 Squat à la Smith machine RPE7 R3'", "5×5 Développé couché à la Smith machine RPE7 R3'", "5×5 Rowing buste penché à la Smith machine RPE7 R2'30",
    '3×(30" Planche + repos 30")'] },
  { id: 'force-5x5-b', method: 'force', level: I, title: '5 × 5 B', tips: 'Trois séances par semaine en alternant A et B. Même charge sur les cinq séries ; quand les 5 × 5 passent, ajoute 2,5 kg la séance suivante. Échauffe-toi avec 2 ou 3 séries plus légères avant la première série de travail.', lines: [
    RAMEUR, "5×5 Squat à la Smith machine RPE7 R3'", "5×5 Développé épaules assis à la Smith machine RPE7 R3'", "3×5 Soulevé de terre jambes tendues à la Smith machine RPE7 R3'",
    "3×8 Traction assistée R2'", '3×10 Dead bug « par côté » R45"'] },
  { id: 'force-lourd-a', method: 'force', level: C, title: 'Force lourde : squat et développé', tips: 'Séries de 3 vers 85 à 90 % de ton maximum (effort 8 sur 10). Repos de 3 à 5 minutes : la force se construit reposé. Monte par paliers de 10, 5 puis 3 répétitions. Alterne avec « Force lourde : tirage et épaules ».', lines: [
    RAMEUR, "5×3 Squat à la Smith machine RPE8 R4'", "5×3 Développé couché à la Smith machine RPE8 R4'", "3×6 Fente à la Smith machine RPE8 « par jambe » R2'",
    "3×8 Rowing un bras à la poulie « par bras » R1'30", '3×10 Pallof press « par côté » R45"'] },
  { id: 'force-lourd-b', method: 'force', level: C, title: 'Force lourde : tirage et épaules', tips: 'Séries de 3 à 5 vers 85 % de ton maximum (effort 8 sur 10). Repos de 3 à 4 minutes. Monte par paliers avant la première série lourde. Alterne avec « Force lourde : squat et développé ».', lines: [
    RAMEUR, "5×3 Soulevé de terre jambes tendues à la Smith machine RPE8 R4'", "5×3 Développé épaules assis à la Smith machine RPE8 R3'", "4×5 Tractions RPE8 R3'",
    "4×5 Rowing buste penché à la Smith machine RPE8 R2'30", '3×(30" Hollow (position creuse) + repos 30")'] },

  // ——— Hypertrophie : volume, supersets, temps sous tension ———
  { id: 'hyp-fessiers-d', method: 'hypertrophy', level: D, title: 'Fessiers et jambes débutant', tips: `${RIR_D} Contrôle la descente et serre les fessiers une seconde en haut de chaque répétition.`, lines: [
    TAPIS, "3×12 Presse à cuisses pieds hauts RPE6 R1'30", "3×12 Pont fessier R1'", "3×12 Extension de hanche à la machine « par jambe » R1'",
    "3×15 Abducteurs à la machine R1'", "2×12 Leg curl assis R1'", "2×10 Fentes arrière « par jambe » R1'"] },
  { id: 'hyp-supersets', method: 'hypertrophy', level: I, title: 'Haut du corps en supersets', tips: `Superset : enchaîne les deux exercices sans repos (muscles opposés), puis récupère. Autant de travail en moins de temps. ${RIR_I}`, lines: [
    RAMEUR, "3×(10 Développé couché haltères + 10 Rowing haltère un bras « par bras » + repos 1'30)", "3×(10 Développé épaules à la machine + 10 Tirage vertical + repos 1'30)",
    "3×(12 Écarté à la machine (butterfly) + 12 Oiseau à la machine (pec deck inversé) + repos 1')", "3×(12 Curl biceps à la poulie basse + 12 Extension des triceps à la corde + repos 1')"] },
  { id: 'hyp-fessiers-i', method: 'hypertrophy', level: I, title: 'Fessiers et ischios en volume', tips: `${RIR_I} Descente lente sur le soulevé de terre et le hip thrust, une seconde de contraction en haut.`, lines: [
    TAPIS, "4×10 Hip thrust à la Smith machine RPE7 R2'", "3×10 Soulevé de terre jambes tendues RPE7 R1'30", "3×10 Fente bulgare « par jambe » R1'30",
    "3×12 Pull-through à la poulie basse R1'", "3×12 Leg curl allongé R1'", "3×15 Abduction de hanche à la poulie « par jambe » R45\""] },
  { id: 'hyp-pyramide', method: 'hypertrophy', level: C, title: 'Pyramide haut du corps', tips: `Pyramide : la charge monte à chaque série pendant que les répétitions baissent (12, 10, 8, 6). Dernière série du développé incliné en dégressive : à l’échec, baisse de 20 % et repars sans repos. ${RIR_C}`, lines: [
    RAMEUR, "4×12/10/8/6 Développé couché à la Smith machine R2'", "4×12/10/8/6 Tirage vertical R2'", "3×10 Développé incliné à la machine RPE9 R1'30",
    "3×12 Rowing assis prise large RPE9 R1'30", "3×(12 Élévations latérales + 12 Face pull + repos 1')", "3×(12 Curl biceps + 12 Extension des triceps à la corde + repos 1')"] },

  // ——— Circuits et métabolique ———
  { id: 'circuit-decouverte', method: 'circuit', level: D, title: 'Circuit découverte poids du corps', tips: '30 secondes d’exercice, 30 secondes de repos ; enchaîne les quatre exercices puis souffle 1 min 30 avant le tour suivant. À ton rythme, sans te précipiter.', lines: [
    "échauffement 3' Jumping jacks", '3×(30" Squat + repos 30" + 30" Pompes inclinées + repos 30" + 30" Pont fessier + repos 30" + 30" Planche + repos 1\'30)', "calme 2' Chat-vache"] },
  { id: 'circuit-machines', method: 'circuit', level: D, title: 'Circuit machines', tips: 'Passe d’une machine à l’autre sans repos, charges légères (effort 6 sur 10), puis 2 minutes de repos après le tour. Idéal quand la salle est calme.', lines: [
    "échauffement 5' vélo RPE3", "3×(15 Presse à cuisses + 15 Développé assis à la machine + 15 Leg curl assis + 15 Tirage vertical + 15 Crunch à la machine + repos 2')", "calme 5' vélo RPE2"] },
  { id: 'circuit-halteres', method: 'circuit', level: I, title: 'Circuit haltères', tips: 'Enchaîne les cinq exercices sans repos avec une paire d’haltères moyens, puis 1 min 30 de repos. Garde une technique propre même essoufflé.', lines: [
    RAMEUR, '4×(12 Thruster + 10 Rowing haltère un bras « par bras » + 12 Fentes arrière + 10 Pompes + 30" Mountain climbers + repos 1\'30)', "calme 5' vélo RPE2"] },
  { id: 'circuit-30-30', method: 'circuit', level: I, title: 'Métabolique 30/30', tips: '30 secondes vite et propre (effort 8 sur 10), 30 secondes de repos, cinq fois par exercice, 1 minute de plus entre deux exercices.', lines: [
    "échauffement 5' rameur RPE3", '5×(30" Kettlebell swing + repos 30")', "repos 1'", '5×(30" Burpees + repos 30")', "repos 1'",
    '5×(30" Squat sauté + repos 30")', "repos 1'", '5×(30" Mountain climbers + repos 30")', "calme 5' vélo RPE2"] },
  { id: 'circuit-kettlebell', method: 'circuit', level: C, title: 'Métabolique kettlebell', tips: 'Cinq tours sans repos entre les exercices, 1 minute entre les tours. Puis 8 sprints de 20 secondes sur le vélo à air, 10 secondes de repos. Effort 8 à 9 sur 10.', lines: [
    RAMEUR, "5×(15 Kettlebell swing + 10 Burpees + 12 Thruster + 20 Mountain climbers croisés + repos 1')", '8×(20" vélo à air RPE9 + repos 10")', "calme 5' vélo RPE2"] },
  { id: 'circuit-force-endurance', method: 'circuit', level: C, title: 'Force-endurance et Tabata', tips: 'Quatre tours, 1 min 30 entre deux. Tabata pour finir : 8 fois 20 secondes à fond, 10 secondes de repos.', lines: [
    RAMEUR, '4×(10 Thruster + 8 Tractions + 15 Kettlebell swing + 10 Pompes diamant + 30" Planche haute-basse + repos 1\'30)', '8×(20" Burpees + repos 10")', "calme 2' Chat-vache"] },

  // ——— Coureurs et sports d’endurance ———
  { id: 'run-bases', method: 'endurance', level: D, title: 'Renfo coureur : les bases', tips: 'Deux fois par semaine, un jour de footing facile ou de repos, jamais la veille d’une séance dure. Renforce ce qui encaisse les foulées : fessiers, mollets, tronc.', lines: [
    "échauffement 3' Jumping jacks", "3×12 Squat R1'", "3×10 Fentes arrière « par jambe » R1'", "3×12 Pont fessier R45\"", "3×15 Montées de mollets R45\"",
    '3×(30" Planche + repos 30")', '2×(30" Planche latérale genou au sol « par côté » + repos 30")', '3×10 Bird dog « par côté » R30"'] },
  { id: 'run-prevention', method: 'endurance', level: D, title: 'Prévention mollets, hanches et chevilles', tips: 'Pour les coureurs et les trailers qui reprennent ou augmentent leur volume. Mouvements lents et contrôlés, sans douleur ; finis par la mobilité.', lines: [
    "échauffement 3' Talons-fesses", "3×15 Montées de mollets « descente en 3 s » R45\"", "3×12 Relevés de jambe sur le côté « par jambe » R30\"",
    "3×12 Kickback à quatre pattes « par jambe » R30\"", "3×10 Step-up sur banc « par jambe » R1'", '3×(30" Chaise + repos 30")', "2' Mobilité des hanches 90/90", "calme 2' Étirement des fléchisseurs de hanche"] },
  { id: 'run-force', method: 'endurance', level: I, title: 'Renfo coureur : force', tips: 'Charges soutenues, peu de répétitions : la musculation peut aider à dépenser moins d’énergie à la même allure. Deux fois par semaine hors compétition, une fois en affûtage, jamais la veille d’une séance de qualité.', lines: [
    VELO, "4×6 Squat à la Smith machine RPE7 R2'30", "3×8 Fente à la Smith machine RPE7 « par jambe » R2'", "3×8 Soulevé de terre jambes tendues RPE7 R2'",
    "3×12 Mollets debout à la machine « descente en 3 s » R1'", '3×10 Pallof press « par côté » R45"', '3×(30" Planche latérale « par côté » + repos 30")'] },
  { id: 'run-pliometrie', method: 'endurance', level: I, title: 'Pliométrie du coureur', tips: 'Sauts courts et réactifs : le pied reste le moins longtemps possible au sol, réception silencieuse. Arrête dès que les sauts deviennent lourds. Sol souple, chaussures de course.', lines: [
    "échauffement 3' Corde à sauter", "4×10 Squat sauté R1'", "3×8 Fentes sautées « par jambe » R1'30", '3×(20" Sauts de patineur + repos 40")',
    "3×15 Montées de mollets une jambe « par jambe » R45\"", '3×(30" Planche + repos 30")'] },
  { id: 'run-force-lourde', method: 'endurance', level: C, title: 'Force lourde du coureur', tips: 'Charges lourdes (plus de 80 % du maximum) puis sauts explosifs : ensemble, ils peuvent aider un coureur entraîné à dépenser moins d’énergie à la même allure. Une à deux fois par semaine, à 48 h d’une séance de qualité.', lines: [
    RAMEUR, "4×4 Squat à la Smith machine RPE8 R3'", "4×4 Soulevé de terre jambes tendues à la Smith machine RPE8 R3'", "3×5 Squat sauté R1'30",
    "3×6 Fente bulgare RPE8 « par jambe » R2'", "3×10 Montées de mollets une jambe « par jambe » R1'", '3×10 Bûcheron à la poulie « par côté » R45"'] },
  { id: 'run-pliometrie-avancee', method: 'endurance', level: C, title: 'Pliométrie avancée et gainage', tips: 'Sauts plus hauts et enchaînés, réception stable deux secondes sur les squats sautés. Qualité d’abord : arrête une série dès que les réceptions s’alourdissent.', lines: [
    "échauffement 5' Corde à sauter", "4×8 Fentes sautées « par jambe » R1'30", '4×(20" Sauts de patineur + repos 40")', "4×6 Squat sauté « réception tenue 2 s » R1'30",
    '3×(30" Planche latérale jambe levée « par côté » + repos 30")', '3×(30" Hollow rocks + repos 30")'] },

  // ——— Gainage ———
  { id: 'core-bases', method: 'core', level: D, title: 'Gainage : les bases', tips: 'Rentre légèrement le ventre comme pour encaisser un petit choc et respire normalement. Arrête la série dès que le bas du dos se creuse.', lines: [
    "échauffement 2' Chat-vache", '3×(20" Planche genoux au sol + repos 40")', '3×10 Dead bug « par côté » R30"', '3×10 Bird dog « par côté » R30"',
    '3×(20" Planche latérale genou au sol « par côté » + repos 30")', '3×12 Crunch inversé R30"', '2×10 Superman R30"'] },
  { id: 'core-dos', method: 'core', level: D, title: 'Gainage pour un dos solide', tips: 'Reprend l’idée des trois exercices de Stuart McGill (crunch partiel, planche latérale, bird dog) : des tenues courtes, 8 à 10 secondes, plutôt qu’une longue. Aucune douleur : si le dos tire, réduis l’amplitude.', lines: [
    "échauffement 2' Chat-vache", '3×8 Crunch « tête et épaules à peine décollées, une jambe pliée » R30"', '6×(10" Planche latérale genou au sol « côtés alternés » + repos 10")',
    '3×8 Bird dog « tiens 8 s en haut, par côté » R30"', "calme 2' Mobilité des hanches 90/90"] },
  { id: 'core-dynamique', method: 'core', level: I, title: 'Gainage dynamique', tips: 'Bassin immobile pendant que les bras et les jambes bougent : c’est le but. Ralentis plutôt que de laisser les hanches tourner.', lines: [
    "échauffement 3' Jumping jacks", '3×(40" Planche haute-basse + repos 20")', '3×(30" Mountain climbers + repos 30")', '3×16 Planche avec touches d’épaules R30"',
    '3×(30" Planche de l’ours + repos 30")', '3×12 Planche latérale avec élévation de hanche « par côté » R30"', '3×20 Crunch bicyclette R30"'] },
  { id: 'core-abdos', method: 'core', level: I, title: 'Abdos et obliques', tips: 'Expire en contractant, sans tirer sur la nuque. Sur le bûcheron, la rotation vient du buste, les hanches restent face à la poulie.', lines: [
    "échauffement 5' rameur RPE3", '3×12 Crunch à genoux à la corde RPE7 R45"', '3×10 Bûcheron à la poulie « par côté » R45"', '3×12 Relevés de jambes allongé R45"',
    '3×20 Russian twist R45"', '3×(30" Hollow (position creuse) + repos 30")', '3×(30" Planche latérale « par côté » + repos 30")'] },
  { id: 'core-avance', method: 'core', level: C, title: 'Gainage avancé', tips: 'Positions longues et exigeantes : corps parfaitement aligné, souffle régulier. Si la forme se dégrade, arrête la série plutôt que de tenir mal.', lines: [
    "échauffement 5' rameur RPE3", '4×(30" Hollow rocks + repos 30")', '3×12 V-ups R45"', '3×(30" Planche latérale jambe levée « par côté » + repos 30")',
    '3×10 Planche latérale avec rotation « par côté » R45"', '3×(20" Planche avec levée de jambe + 20" Planche jacks + repos 40")', '3×12 Bûcheron à la poulie RPE8 « par côté » R45"',
    '3×(45" Planche bras tendus + repos 30")'] },
];

type AnyDef = Omit<Def, 'method'> & { method: CoachosMethod };
const ALL_DEFS: AnyDef[] = [...DEFS, ...ENDURANCE_DEFS, ...HYBRID_DEFS];

/** Nombre de séances CoachOS, sans lire leur notation. */
export const COACHOS_SESSION_COUNT = ALL_DEFS.length;
/** Nombre de séances CoachOS proposées selon les modules de l’espace (musculation, sports hybrides, endurance). */
export function coachosCountFor(m: Modules): number {
  return ALL_DEFS.filter((d) => inModules(coachosMethodSport(d.method), m)).length;
}
/** Les sports hybrides suivent leur pack (`hybrid` absent : aucune restriction), comme `sportsFor`. */
const inModules = (sport: Sport, m: Modules) => (isHybrid(sport) ? m.strength && (m.hybrid ?? true) : isStrength(sport) ? m.strength : m.endurance);

/** Nom d’exercice (tel qu’écrit) → clé du catalogue, sans accents ni majuscules. */
const KEY_BY_NAME: ReadonlyMap<string, string> = new Map([
  ...CATALOG_EXERCISES.map((e) => [foldText(e.name), e.key] as const),
  ...MACHINE_EXERCISES.map((e) => [foldText(e.name), e.key] as const),
]);
export const catalogKeyOf = (name: string): string | null => KEY_BY_NAME.get(foldText(name)) ?? null;

/** Les exercices d’une structure (dans l’ordre, sans doublon de nom). */
function exerciseNames(blocks: Block[]): string[] {
  const out: string[] = [];
  const walk = (b: Block) => {
    if (b.type === 'repeat') b.steps.forEach(walk);
    else if (b.exercise && !out.includes(b.exercise.name)) out.push(b.exercise.name);
  };
  blocks.forEach(walk);
  return out;
}

/**
 * Relie chaque exercice d’une structure à l’exercice du coach qui porte la même clé de catalogue (nom du coach gardé).
 * Les exercices déjà reliés, ou sans équivalent chez le coach, ne bougent pas.
 */
export function linkCatalogExercises(blocks: Block[], mine: ReadonlyMap<string, { id: string; name: string }>): Block[] {
  const fix = (b: Block): Block => {
    if (b.type === 'repeat') return { ...b, steps: b.steps.map(fix) };
    if (!b.exercise || b.exercise.id) return b;
    const key = catalogKeyOf(b.exercise.name);
    const hit = key ? mine.get(key) : undefined;
    return hit ? { ...b, exercise: { id: hit.id, name: hit.name } } : b;
  };
  return blocks.map(fix);
}

function build(d: AnyDef): CoachosSession {
  const sport = coachosMethodSport(d.method);
  const parsed = parseNotation(d.lines.join(' + '), sport);
  const blocks = parsed.blocks as Block[];
  const keys = [...new Set(exerciseNames(blocks).map(catalogKeyOf).filter((k): k is string => Boolean(k)))];
  return {
    id: `coachos-${d.id}`, sport, method: d.method, level: d.level, keys,
    workout: { sport, title: d.title, instructions: d.tips, durationSeconds: null, distanceM: null, intervals: blocks } as LibraryWorkout,
  };
}

let cache: CoachosSession[] | null = null;
/** Les séances CoachOS, par méthode puis par niveau. */
export function coachosSessions(): CoachosSession[] {
  cache ??= ALL_DEFS.map(build);
  return cache;
}
/** Les séances CoachOS des modules de l’espace (rien coché = tout). */
export function coachosSessionsFor(m: Modules): CoachosSession[] {
  return coachosSessions().filter((s) => inModules(s.sport, m));
}
export function coachosSession(id: string | null | undefined): CoachosSession | null {
  return isCoachosSessionId(id) ? coachosSessions().find((s) => s.id === id) ?? null : null;
}

/** Pour les tests : les erreurs de notation et les exercices hors catalogue, séance par séance. */
export function coachosSessionProblems(): { id: string; errors: string[]; unknown: string[] }[] {
  return ALL_DEFS.map((d) => {
    const r = parseNotation(d.lines.join(' + '), coachosMethodSport(d.method));
    return { id: d.id, errors: r.errors.map((e) => e.message), unknown: exerciseNames(r.blocks as Block[]).filter((n) => !catalogKeyOf(n)) };
  }).filter((p) => p.errors.length || p.unknown.length);
}
