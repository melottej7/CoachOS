import { z } from 'zod';
import { coachosSession, coachosSessions, coachosSessionsFor, type CoachosSession, type CoachosSessionId } from './coachos-sessions';
import type { TemplateLevel, WeekDay } from './library';
import type { Modules, Sport } from './sports';
import { generatedProgramDefs, LEGERE, type ProgramDef } from './coachos-programs-plans';

/**
 * Décision 2026-12-08-programmes-coachos · Programmes CoachOS : plusieurs semaines de séances CoachOS déjà rangées, par
 * spécialité et par niveau, avec une semaine plus légère toutes les 3 à 4 semaines et, en CrossFit, un WOD de référence au
 * début et à la fin pour mesurer le progrès. Le coach le copie dans ses semaines types ou le donne à un élève à partir d’un
 * lundi : tout arrive en brouillons, rien n’est publié. Chaque séance rappelle à l’élève sa semaine et son but.
 * Revue du 8 décembre 2026 : la musculation, la course (de 30 minutes au marathon), le vélo et le triathlon ont les leurs.
 * Décision 2026-12-09-programmes-coachos-x10 : aux 19 programmes écrits à la main s’ajoutent ceux construits par règles
 * (coachos-programs-plans.ts), par objectif, niveau, séances par semaine et durée ; plus de 200 en tout, dans les dix sports.
 */

export type CoachosProgramId = `coachos-prog-${string}`;
export const isCoachosProgramId = (v: string | null | undefined): v is CoachosProgramId => typeof v === 'string' && /^coachos-prog-[a-z0-9-]{2,60}$/.test(v);
export const copyCoachosProgramSchema = z
  .object({ programId: z.string().max(80).refine(isCoachosProgramId, { message: 'Programme CoachOS inconnu' }) })
  .strict();

export interface CoachosProgramWeek { week: number; focus: string; sessions: { offset: number; sessionId: CoachosSessionId; title: string }[] }
export interface CoachosProgram {
  id: CoachosProgramId;
  sport: Sport;
  level: TemplateLevel;
  /** Objectif, pour le filtre de la bibliothèque : « 10 km », « Force », « Premier Hyrox »… */
  goal: string;
  title: string;
  summary: string;
  notes: string;
  weeks: number;
  /** Séances par semaine courante (hors semaines allégées, d’affûtage ou de test) : « 3 » ou « 4 à 5 ». */
  perWeek: { min: number; max: number };
  plan: CoachosProgramWeek[];
  /** Les jours de la semaine type, prêts à placer chez un élève. */
  days: WeekDay[];
  /** Clés du catalogue de tous les exercices du programme. */
  keys: string[];
}

const D = 'beginner', I = 'intermediate', C = 'advanced';
const LUN = 0, MAR = 1, MER = 2, JEU = 3, VEN = 4, SAM = 5, DIM = 6;

const HANDMADE: ProgramDef[] = [
  // ——— Musculation (revue du 8 décembre 2026) ———
  { id: 'muscu-debuter-8', goal: 'Débuter', sport: 'strength', level: D, title: 'Débuter la musculation en 8 semaines',
    summary: 'Trois séances full body par semaine : machines guidées d’abord, puis haltères et premières charges plus lourdes. Une semaine plus légère au milieu.',
    notes: 'Trois séances par semaine, un jour de repos entre deux. Note tes charges à chaque séance : quand toutes les séries passent avec 2 à 3 répétitions en réserve, ajoute un peu de poids. Une douleur articulaire : arrête l’exercice et préviens ton coach.',
    weeks: [
      { focus: 'Apprendre les mouvements', days: [[LUN, 'fb-machines-a'], [MER, 'fb-machines-b'], [VEN, 'fb-machines-a']] },
      { focus: 'Apprendre les mouvements', days: [[LUN, 'fb-machines-b'], [MER, 'fb-machines-a'], [VEN, 'fb-machines-b']] },
      { focus: 'Un peu plus de charge', days: [[LUN, 'fb-machines-a'], [MER, 'fb-machines-b'], [VEN, 'fb-machines-a']] },
      { focus: LEGERE, days: [[LUN, 'fb-machines-b'], [JEU, 'fb-machines-a']] },
      { focus: 'Passer aux haltères', days: [[LUN, 'fb-halteres'], [MER, 'fb-machines-b'], [VEN, 'force-initiation']] },
      { focus: 'Passer aux haltères', days: [[LUN, 'fb-machines-a'], [MER, 'force-initiation'], [VEN, 'fb-halteres']] },
      { focus: 'Monter d’un cran', days: [[LUN, 'fb-inter-a'], [MER, 'fb-halteres'], [VEN, 'fb-inter-b']] },
      { focus: 'Monter d’un cran', days: [[LUN, 'fb-inter-b'], [MER, 'force-initiation'], [VEN, 'fb-inter-a']] },
    ] },
  { id: 'renfo-coureur-8', goal: 'Sportif d’endurance', sport: 'strength', level: D, title: 'Renforcement du coureur en 8 semaines',
    summary: 'Deux séances courtes par semaine à côté de la course : fondations et prévention, puis sauts, puis force en salle. De quoi encaisser plus de kilomètres.',
    notes: 'Deux séances par semaine, un jour de footing facile ou de repos, jamais la veille d’une séance de course dure. Mouvements lents et propres. Une douleur au tendon ou au genou : arrête l’exercice et préviens ton coach.',
    weeks: [
      { focus: 'Les fondations', days: [[MAR, 'run-bases'], [VEN, 'run-prevention']] },
      { focus: 'Les fondations', days: [[MAR, 'run-bases'], [VEN, 'run-prevention']] },
      { focus: 'Les fondations', days: [[MAR, 'run-bases'], [VEN, 'run-prevention']] },
      { focus: LEGERE, days: [[MER, 'run-prevention']] },
      { focus: 'Ajouter des sauts', days: [[MAR, 'run-bases'], [VEN, 'run-pliometrie']] },
      { focus: 'Ajouter des sauts', days: [[MAR, 'run-prevention'], [VEN, 'run-pliometrie']] },
      { focus: 'La force en salle', days: [[MAR, 'run-force'], [VEN, 'run-pliometrie']] },
      { focus: 'La force en salle', days: [[MAR, 'run-force'], [VEN, 'run-prevention']] },
    ] },
  { id: 'muscu-force-8', goal: 'Force', sport: 'strength', level: I, title: 'Force 5 × 5 en 8 semaines',
    summary: 'Trois séances par semaine en alternant A et B : squat à chaque séance, développés, rowing et soulevé de terre jambes tendues. Une semaine plus légère après trois semaines de montée.',
    notes: 'Lundi, mercredi, vendredi en alternant A et B. Même charge sur les cinq séries ; quand les 5 × 5 passent, ajoute 2,5 kg la séance suivante (1 à 2 kg au développé épaules). Deux séances ratées de suite : baisse de 10 % et remonte.',
    weeks: [
      { focus: 'Trouver ses charges de départ', days: [[LUN, 'force-5x5-a'], [MER, 'force-5x5-b'], [VEN, 'force-5x5-a']] },
      { focus: 'Monter de 2,5 kg par séance', days: [[LUN, 'force-5x5-b'], [MER, 'force-5x5-a'], [VEN, 'force-5x5-b']] },
      { focus: 'Monter de 2,5 kg par séance', days: [[LUN, 'force-5x5-a'], [MER, 'force-5x5-b'], [VEN, 'force-5x5-a']] },
      { focus: LEGERE, days: [[LUN, 'force-5x5-b'], [JEU, 'force-5x5-a']] },
      { focus: 'Charges plus lourdes', days: [[LUN, 'force-5x5-b'], [MER, 'force-5x5-a'], [VEN, 'force-5x5-b']] },
      { focus: 'Charges plus lourdes', days: [[LUN, 'force-5x5-a'], [MER, 'force-5x5-b'], [VEN, 'force-5x5-a']] },
      { focus: 'Charges plus lourdes', days: [[LUN, 'force-5x5-b'], [MER, 'force-5x5-a'], [VEN, 'force-5x5-b']] },
      { focus: 'Consolider ses nouvelles charges', days: [[LUN, 'force-5x5-a'], [MER, 'force-5x5-b'], [VEN, 'force-5x5-a']] },
    ] },
  { id: 'muscu-masse-8', goal: 'Prise de muscle', sport: 'strength', level: I, title: 'Prise de muscle haut et bas en 8 semaines',
    summary: 'Quatre séances par semaine : haut et bas du corps en début de semaine, supersets et fessiers en volume ensuite. Chaque muscle travaille deux fois par semaine.',
    notes: 'Lundi haut, mardi bas, jeudi haut en supersets, vendredi fessiers et ischios. Finis chaque série à 1 ou 2 répétitions de l’échec et note tes charges : on monte quand le haut de la fourchette passe partout. Dors bien : le muscle se construit au repos.',
    weeks: [
      { focus: 'Installer les quatre séances', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: 'Ajouter des répétitions', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: 'Ajouter des répétitions', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: LEGERE, days: [[LUN, 'hb-haut-i'], [JEU, 'hb-bas-i']] },
      { focus: 'Plus de charge', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: 'Plus de charge', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: 'Plus de charge', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
      { focus: 'Battre ses charges de la semaine 1', days: [[LUN, 'hb-haut-i'], [MAR, 'hb-bas-i'], [JEU, 'hyp-supersets'], [VEN, 'hyp-fessiers-i']] },
    ] },
  { id: 'muscu-ppl-6', goal: 'Prise de muscle', sport: 'strength', level: C, title: 'Push-pull-legs en 6 semaines',
    summary: 'Six séances par semaine pour les pratiquants réguliers : poussée, tirage, jambes, deux fois. Une semaine plus légère à trois séances.',
    notes: 'Push, pull, legs, push, pull, legs, puis un jour de repos. Effort 8 à 9 sur 10 sur les séries de travail ; échauffe-toi par paliers sur le premier exercice. Grosse fatigue qui s’installe : passe à trois séances cette semaine-là.',
    weeks: [
      { focus: 'Installer le rythme', days: [[LUN, 'ppl-push-c'], [MAR, 'ppl-pull-c'], [MER, 'ppl-legs-c'], [JEU, 'ppl-push-c'], [VEN, 'ppl-pull-c'], [SAM, 'ppl-legs-c']] },
      { focus: 'Monter les charges', days: [[LUN, 'ppl-push-c'], [MAR, 'ppl-pull-c'], [MER, 'ppl-legs-c'], [JEU, 'ppl-push-c'], [VEN, 'ppl-pull-c'], [SAM, 'ppl-legs-c']] },
      { focus: 'Monter les charges', days: [[LUN, 'ppl-push-c'], [MAR, 'ppl-pull-c'], [MER, 'ppl-legs-c'], [JEU, 'ppl-push-c'], [VEN, 'ppl-pull-c'], [SAM, 'ppl-legs-c']] },
      { focus: LEGERE, days: [[LUN, 'ppl-push-c'], [MER, 'ppl-pull-c'], [VEN, 'ppl-legs-c']] },
      { focus: 'Plus lourd', days: [[LUN, 'ppl-push-c'], [MAR, 'ppl-pull-c'], [MER, 'ppl-legs-c'], [JEU, 'ppl-push-c'], [VEN, 'ppl-pull-c'], [SAM, 'ppl-legs-c']] },
      { focus: 'Battre ses records', days: [[LUN, 'ppl-push-c'], [MAR, 'ppl-pull-c'], [MER, 'ppl-legs-c'], [JEU, 'ppl-push-c'], [VEN, 'ppl-pull-c'], [SAM, 'ppl-legs-c']] },
    ] },
  // ——— Remise en forme ———
  { id: 'rf-reprise-8', goal: 'Reprise', sport: 'fitness', level: D, title: 'Reprise en 8 semaines',
    summary: 'Trois séances par semaine pour reprendre sans se blesser : marche, premiers renforcements, puis course et circuits. Une semaine plus légère au milieu.',
    notes: 'Trois séances par semaine, jamais deux jours de suite. Tu dois pouvoir parler pendant la marche et la course. Une douleur qui dure, un essoufflement inhabituel ou un malaise : arrête et préviens ton coach.',
    weeks: [
      { focus: 'Reprendre le rythme', days: [[LUN, 'rf-reprise-marche'], [MER, 'rf-reprise-renfo'], [SAM, 'rf-reprise-marche']] },
      { focus: 'Reprendre le rythme', days: [[LUN, 'rf-reprise-marche'], [MER, 'rf-reprise-renfo'], [SAM, 'rf-reprise-marche']] },
      { focus: 'Premières minutes de course', days: [[LUN, 'rf-cardio-marche-course'], [MER, 'rf-reprise-renfo'], [SAM, 'rf-reprise-marche']] },
      { focus: LEGERE, days: [[MAR, 'rf-reprise-marche'], [VEN, 'rf-reprise-renfo']] },
      { focus: 'Renforcer tout le corps', days: [[LUN, 'rf-cardio-marche-course'], [MER, 'rf-renfo-jambes'], [SAM, 'rf-circuit-decouverte']] },
      { focus: 'Renforcer tout le corps', days: [[LUN, 'rf-cardio-marche-course'], [MER, 'rf-renfo-haut'], [SAM, 'rf-circuit-decouverte']] },
      { focus: 'Monter d’un cran', days: [[LUN, 'rf-reprise-marche-active'], [MER, 'rf-renfo-jambes'], [SAM, 'rf-maison-20']] },
      { focus: 'Monter d’un cran', days: [[LUN, 'rf-reprise-marche-active'], [MER, 'rf-renfo-haut'], [SAM, 'rf-circuit-decouverte']] },
    ] },
  { id: 'rf-tonique-6', goal: 'Tonique', sport: 'fitness', level: I, title: 'Tonique en 6 semaines',
    summary: 'Quatre séances par semaine : renforcement en supersets, fractionné, circuit haltères et cardio à la maison. Défi chronométré en fin de programme.',
    notes: 'Quatre séances par semaine, un jour de repos après deux séances de suite. Note tes charges et tes tours : on monte quand tout passe facilement. Le défi de la dernière semaine se refait plus tard pour mesurer tes progrès.',
    weeks: [
      { focus: 'Installer les quatre séances', days: [[LUN, 'rf-renfo-supersets'], [MAR, 'rf-cardio-30-30'], [JEU, 'rf-circuit-halteres'], [SAM, 'rf-maison-cardio']] },
      { focus: 'Installer les quatre séances', days: [[LUN, 'rf-renfo-supersets'], [MAR, 'rf-cardio-30-30'], [JEU, 'rf-circuit-halteres'], [SAM, 'rf-maison-cardio']] },
      { focus: 'Un peu plus de charge', days: [[LUN, 'rf-renfo-supersets'], [MAR, 'rf-cardio-30-30'], [JEU, 'rf-circuit-halteres'], [SAM, 'rf-maison-cardio']] },
      { focus: LEGERE, days: [[LUN, 'rf-renfo-supersets'], [JEU, 'rf-reprise-marche-active']] },
      { focus: 'Intensifier', days: [[LUN, 'rf-renfo-supersets'], [MAR, 'rf-cardio-30-30'], [JEU, 'rf-circuit-halteres'], [SAM, 'rf-maison-cardio']] },
      { focus: 'Le défi de fin', days: [[LUN, 'rf-renfo-supersets'], [MAR, 'rf-cardio-30-30'], [JEU, 'rf-circuit-halteres'], [SAM, 'rf-maison-defi']] },
    ] },
  { id: 'rf-autonomie-6', goal: 'Autonomie', sport: 'fitness', level: D, title: 'Équilibre et autonomie en 6 semaines',
    summary: 'Pour les plus de 65 ans ou une reprise fragile : équilibre et force trois fois par semaine (repère de l’OMS), plus la marche.',
    notes: 'Trois séances par semaine, une chaise ou un mur toujours à portée de main. Les autres jours, marche un peu. Un vertige, une douleur ou une chute : arrête et préviens ton coach.',
    weeks: [
      { focus: 'Trouver ses appuis', days: [[LUN, 'rf-autonomie-equilibre'], [MER, 'rf-reprise-marche'], [VEN, 'rf-autonomie-equilibre']] },
      { focus: 'Trouver ses appuis', days: [[LUN, 'rf-autonomie-equilibre'], [MER, 'rf-reprise-marche'], [VEN, 'rf-autonomie-equilibre']] },
      { focus: 'Lâcher l’appui quelques secondes', days: [[LUN, 'rf-autonomie-equilibre'], [MER, 'rf-reprise-renfo'], [VEN, 'rf-autonomie-equilibre']] },
      { focus: 'Se relever et porter', days: [[LUN, 'rf-autonomie-equilibre'], [MER, 'rf-reprise-marche'], [VEN, 'rf-autonomie-porter']] },
      { focus: 'Se relever et porter', days: [[LUN, 'rf-autonomie-equilibre'], [MER, 'rf-reprise-renfo'], [VEN, 'rf-autonomie-porter']] },
      { focus: 'Tenir les acquis', days: [[LUN, 'rf-autonomie-porter'], [MER, 'rf-reprise-marche'], [VEN, 'rf-autonomie-equilibre']] },
    ] },

  // ——— Hyrox ———
  { id: 'hyrox-premier-10', goal: 'Premier Hyrox', sport: 'hyrox', level: D, title: 'Premier Hyrox en 10 semaines',
    summary: 'Quatre séances par semaine : ateliers, course sous fatigue, force et endurance ; deux demi-simulations, affûtage la dernière semaine. Pour qui court déjà 20 à 30 minutes.',
    notes: 'À commencer 10 semaines avant ta course. Quatre séances par semaine ; les semaines plus légères servent à assimiler, ne les remplis pas. La dernière semaine, on garde la fraîcheur pour le jour J, en fin de semaine 10.',
    weeks: [
      { focus: 'Découvrir les ateliers', days: [[LUN, 'hyrox-allure-base'], [MAR, 'hyrox-ateliers-1-4'], [JEU, 'hyrox-force-bases'], [SAM, 'hyrox-ateliers-5-8']] },
      { focus: 'Découvrir les ateliers', days: [[LUN, 'hyrox-allure-base'], [MAR, 'hyrox-ateliers-1-4'], [JEU, 'hyrox-force-bases'], [SAM, 'hyrox-ateliers-5-8']] },
      { focus: 'Première course sous fatigue', days: [[LUN, 'hyrox-allure-base'], [MAR, 'hyrox-fatigue-premiere'], [JEU, 'hyrox-force-bases'], [SAM, 'hyrox-ateliers-mi-volume']] },
      { focus: LEGERE, days: [[LUN, 'hyrox-allure-base'], [JEU, 'hyrox-ateliers-1-4'], [SAM, 'hyrox-ateliers-5-8']] },
      { focus: 'Trouver l’allure Hyrox', days: [[LUN, 'hyrox-allure-kilometres'], [MAR, 'hyrox-fatigue-traineaux'], [JEU, 'hyrox-force-traineaux'], [SAM, 'hyrox-allure-base']] },
      { focus: 'Préparer la fin de course', days: [[LUN, 'hyrox-allure-tempo'], [MAR, 'hyrox-fatigue-fin-de-course'], [JEU, 'hyrox-force-traineaux'], [SAM, 'hyrox-allure-base']] },
      { focus: 'La première moitié de la course', days: [[LUN, 'hyrox-allure-kilometres'], [MAR, 'hyrox-force-traineaux'], [SAM, 'hyrox-simulation-premiere-moitie']] },
      { focus: LEGERE, days: [[LUN, 'hyrox-allure-base'], [MER, 'hyrox-ateliers-mi-volume'], [SAM, 'hyrox-fatigue-premiere']] },
      { focus: 'La seconde moitié de la course', days: [[LUN, 'hyrox-allure-tempo'], [MAR, 'hyrox-fatigue-traineaux'], [SAM, 'hyrox-simulation-seconde-moitie']] },
      { focus: 'Affûtage : frais pour le jour J', days: [[LUN, 'hyrox-allure-base'], [MER, 'hyrox-fatigue-premiere']] },
    ] },
  { id: 'hyrox-chrono-8', goal: 'Battre son temps', sport: 'hyrox', level: C, title: 'Hyrox chrono en 8 semaines',
    summary: 'Cinq séances par semaine pour battre son temps : seuil, force lourde, kilomètres compromis, ergomètres ; simulation complète en semaine 5, affûtage en semaine 8.',
    notes: 'Cinq séances par semaine, repos le mercredi ou le dimanche selon la semaine. La simulation complète de la semaine 5 donne tes repères : temps de chaque kilomètre et de chaque atelier. Note-les dans ton retour.',
    weeks: [
      { focus: 'Construire le moteur', days: [[LUN, 'hyrox-allure-kilometres'], [MAR, 'hyrox-force-lourde'], [MER, 'hyrox-allure-base'], [JEU, 'hyrox-fatigue-6-tours'], [SAM, 'hyrox-allure-ergos']] },
      { focus: 'Construire le moteur', days: [[LUN, 'hyrox-allure-tempo'], [MAR, 'hyrox-force-lourde'], [MER, 'hyrox-allure-base'], [JEU, 'hyrox-fatigue-6-tours'], [SAM, 'hyrox-allure-ergos']] },
      { focus: 'Plus de volume sous fatigue', days: [[LUN, 'hyrox-allure-kilometres'], [MAR, 'hyrox-force-lourde'], [MER, 'hyrox-allure-base'], [JEU, 'hyrox-fatigue-fin-de-course'], [SAM, 'hyrox-fatigue-6-tours']] },
      { focus: LEGERE, days: [[LUN, 'hyrox-allure-base'], [MER, 'hyrox-ateliers-mi-volume'], [SAM, 'hyrox-allure-kilometres']] },
      { focus: 'Simulation complète', days: [[LUN, 'hyrox-allure-base'], [MAR, 'hyrox-force-lourde'], [JEU, 'hyrox-allure-kilometres'], [SAM, 'hyrox-simulation-complete']] },
      { focus: 'Intensifier', days: [[LUN, 'hyrox-allure-tempo'], [MAR, 'hyrox-force-lourde'], [MER, 'hyrox-allure-base'], [JEU, 'hyrox-fatigue-6-tours'], [SAM, 'hyrox-allure-ergos']] },
      { focus: 'Dernier gros bloc', days: [[LUN, 'hyrox-allure-kilometres'], [MAR, 'hyrox-fatigue-fin-de-course'], [JEU, 'hyrox-allure-ergos'], [SAM, 'hyrox-simulation-premiere-moitie']] },
      { focus: 'Affûtage : frais pour le jour J', days: [[LUN, 'hyrox-allure-base'], [MER, 'hyrox-fatigue-traineaux']] },
    ] },

  // ——— CrossFit ———
  { id: 'cf-debuter-6', goal: 'Débuter', sport: 'crossfit', level: D, title: 'Débuter le CrossFit en 6 semaines',
    summary: 'Trois séances par semaine : les gestes de base d’abord, puis les premiers WOD, la traction et le cardio. Premier WOD de référence (Cindy) en fin de programme.',
    notes: 'Trois séances par semaine, un jour de repos entre deux. Charges légères et mouvements adaptés (élastique, box basse) : c’est prévu. Fin de programme : Cindy, ton premier WOD de référence, à refaire dans 2 à 3 mois.',
    weeks: [
      { focus: 'Les fondamentaux', days: [[LUN, 'cf-fond-squats'], [MER, 'cf-fond-developpes'], [VEN, 'cf-fond-souleves']] },
      { focus: 'Premiers WOD', days: [[LUN, 'cf-fond-squats'], [MER, 'cf-wod-couplet'], [VEN, 'cf-gym-traction']] },
      { focus: 'Premiers WOD', days: [[LUN, 'cf-fond-developpes'], [MER, 'cf-wod-triplet'], [VEN, 'cf-engine-base']] },
      { focus: LEGERE, days: [[LUN, 'cf-fond-souleves'], [JEU, 'cf-engine-base']] },
      { focus: 'Enchaîner', days: [[LUN, 'cf-fond-squats'], [MER, 'cf-wod-couplet'], [VEN, 'cf-gym-traction']] },
      { focus: 'Ton premier WOD de référence', days: [[LUN, 'cf-fond-developpes'], [MER, 'cf-wod-triplet'], [SAM, 'cf-ref-cindy']] },
    ] },
  { id: 'cf-complet-8', goal: 'Complet', sport: 'crossfit', level: I, title: 'CrossFit complet en 8 semaines',
    summary: 'Cinq séances par semaine : force, WOD, gymnastique, haltérophilie, engine. Cindy en semaine 1 et en semaine 8 pour mesurer le progrès ; Helen et Karen en route.',
    notes: 'Cinq séances par semaine, repos le jeudi et le dimanche. Cindy en semaine 1 et en semaine 8 : même version (tractions, élastique), compare tes tours. Monte le squat d’une semaine à l’autre si les 5 × 5 passent.',
    weeks: [
      { focus: 'Tester son niveau', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-chipper'], [MER, 'cf-gym-kipping'], [VEN, 'cf-halt-epaule'], [SAM, 'cf-ref-cindy']] },
      { focus: 'Force et technique', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-e2mom'], [MER, 'cf-engine-intervalles'], [VEN, 'cf-halt-arrache'], [SAM, 'cf-wod-haltere']] },
      { focus: 'Force et technique', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-chipper'], [MER, 'cf-gym-kipping'], [VEN, 'cf-halt-epaule'], [SAM, 'cf-ref-helen']] },
      { focus: LEGERE, days: [[LUN, 'cf-engine-base'], [MER, 'cf-gym-kipping'], [VEN, 'cf-wod-haltere']] },
      { focus: 'Intensifier', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-e2mom'], [MER, 'cf-engine-intervalles'], [VEN, 'cf-halt-arrache'], [SAM, 'cf-ref-karen']] },
      { focus: 'Intensifier', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-chipper'], [MER, 'cf-gym-kipping'], [VEN, 'cf-halt-epaule'], [SAM, 'cf-wod-haltere']] },
      { focus: 'Dernier bloc', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-e2mom'], [MER, 'cf-engine-intervalles'], [VEN, 'cf-halt-arrache'], [SAM, 'cf-engine-base']] },
      { focus: 'Re-tester : Cindy', days: [[LUN, 'cf-engine-base'], [MER, 'cf-gym-kipping'], [SAM, 'cf-ref-cindy']] },
    ] },
  { id: 'cf-competiteur-6', goal: 'Compétiteur', sport: 'crossfit', level: C, title: 'CrossFit confirmé en 6 semaines',
    summary: 'Cinq séances par semaine : force lourde, haltérophilie en complexe, gymnastique avancée, WOD longs et lourds. Fran en semaine 1 et en semaine 6.',
    notes: 'Cinq séances par semaine, à fond sur les WOD, propre sur l’haltérophilie. Fran en semaine 1 et en semaine 6 : même charge, compare ton temps. La semaine 4 est plus légère, respecte-la.',
    weeks: [
      { focus: 'Tester son niveau : Fran', days: [[LUN, 'cf-force-souleve'], [MAR, 'cf-wod-lourd'], [MER, 'cf-gym-avance'], [VEN, 'cf-halt-complexe'], [SAM, 'cf-ref-fran']] },
      { focus: 'Volume et engine', days: [[LUN, 'cf-force-souleve'], [MAR, 'cf-engine-e4mom'], [MER, 'cf-gym-avance'], [VEN, 'cf-halt-complexe'], [SAM, 'cf-wod-long']] },
      { focus: 'Volume et engine', days: [[LUN, 'cf-force-squat'], [MAR, 'cf-wod-lourd'], [MER, 'cf-engine-e4mom'], [VEN, 'cf-halt-complexe'], [SAM, 'cf-ref-jackie']] },
      { focus: LEGERE, days: [[LUN, 'cf-engine-intervalles'], [MER, 'cf-gym-kipping'], [VEN, 'cf-wod-haltere']] },
      { focus: 'Intensifier', days: [[LUN, 'cf-force-souleve'], [MAR, 'cf-wod-lourd'], [MER, 'cf-gym-avance'], [VEN, 'cf-halt-complexe'], [SAM, 'cf-wod-long']] },
      { focus: 'Re-tester : Fran', days: [[LUN, 'cf-engine-base'], [MER, 'cf-halt-complexe'], [SAM, 'cf-ref-fran']] },
    ] },
  // ——— Course à pied, vélo et triathlon (revue du 8 décembre 2026) ———
  { id: 'course-debuter-8', goal: 'Débuter', sport: 'running', level: D, title: 'Courir 30 minutes en 8 semaines',
    summary: 'Trois séances par semaine, de la marche-course à 30 minutes de course sans s’arrêter. Le temps de course grandit chaque semaine, jamais trop vite.',
    notes: 'Trois séances par semaine, jamais deux jours de suite. Cours si lentement que tu pourrais parler : c’est la bonne allure. Une séance trop dure se refait avant d’avancer. Douleur qui dure ou essoufflement inhabituel : arrête et préviens ton coach.',
    weeks: [
      { focus: 'Alterner marche et course', days: [[LUN, 'course-marche-course-1'], [MER, 'course-marche-course-1'], [SAM, 'course-marche-course-1']] },
      { focus: 'Alterner marche et course', days: [[LUN, 'course-marche-course-1'], [MER, 'course-marche-course-2'], [SAM, 'course-marche-course-1']] },
      { focus: 'Courir 3 minutes d’affilée', days: [[LUN, 'course-marche-course-2'], [MER, 'course-marche-course-2'], [SAM, 'course-marche-course-2']] },
      { focus: LEGERE, days: [[MAR, 'course-marche-course-2'], [SAM, 'course-marche-course-2']] },
      { focus: 'Courir 10 minutes d’affilée', days: [[LUN, 'course-marche-course-3'], [MER, 'course-marche-course-3'], [SAM, 'course-marche-course-3']] },
      { focus: 'Courir 15 minutes d’affilée', days: [[LUN, 'course-marche-course-3'], [MER, 'course-marche-course-4'], [SAM, 'course-marche-course-4']] },
      { focus: 'Courir 15 minutes d’affilée', days: [[LUN, 'course-marche-course-4'], [MER, 'course-marche-course-4'], [SAM, 'course-marche-course-4']] },
      { focus: 'Les 30 minutes', days: [[LUN, 'course-marche-course-4'], [MER, 'course-30-min'], [SAM, 'course-30-min']] },
    ] },
  { id: 'course-10k-8', goal: '10 km', sport: 'running', level: I, title: '10 km en 8 semaines',
    summary: 'Quatre séances par semaine : VMA le mardi, footing le jeudi, seuil ou allure 10 km le samedi, sortie longue le dimanche. Test de VMA au départ, affûtage la dernière semaine.',
    notes: 'Le test de la première semaine fixe tes allures : saisis ta VMA dans « Mes zones ». Footings en aisance, en parlant ; la qualité est le mardi et le samedi. La course se court le dimanche de la semaine 8.',
    weeks: [
      { focus: 'Mesurer sa VMA', days: [[MAR, 'course-test-vma'], [JEU, 'course-footing-40'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-1h']] },
      { focus: 'Construire la base', days: [[MAR, 'course-vma-30-30'], [JEU, 'course-footing-40'], [SAM, 'course-seuil-3x8'], [DIM, 'course-sl-1h']] },
      { focus: 'Développer la VMA', days: [[MAR, 'course-vma-400'], [JEU, 'course-footing-lignes'], [SAM, 'course-seuil-3x8'], [DIM, 'course-sl-1h']] },
      { focus: LEGERE, days: [[MAR, 'course-fartlek'], [JEU, 'course-footing-40'], [DIM, 'course-sl-1h']] },
      { focus: 'Allure 10 km', days: [[MAR, 'course-vma-1000'], [JEU, 'course-footing-lignes'], [SAM, 'course-allure-10k'], [DIM, 'course-sl-1h']] },
      { focus: 'Allure 10 km', days: [[MAR, 'course-vma-400'], [JEU, 'course-footing-40'], [SAM, 'course-tempo-20'], [DIM, 'course-footing-progressif']] },
      { focus: 'Dernier gros bloc', days: [[MAR, 'course-vma-1000'], [JEU, 'course-footing-lignes'], [SAM, 'course-allure-10k'], [DIM, 'course-sl-1h']] },
      { focus: 'Affûtage : moins de volume, des jambes vives', days: [[MAR, 'course-vma-30-30'], [JEU, 'course-footing-40'], [SAM, 'course-veille']] },
    ] },
  { id: 'course-semi-10', goal: 'Semi-marathon', sport: 'running', level: I, title: 'Semi-marathon en 10 semaines',
    summary: 'Quatre séances par semaine : VMA, footing, seuil puis allure semi, et une sortie longue qui monte à 1 h 30. Deux semaines plus légères, affûtage la dernière.',
    notes: 'Saisis ta VMA dans « Mes zones » après le test de la première semaine. Le seuil se court à allure semi : régulier, jamais à fond. Sortie longue lente ; essaies-y ta boisson et tes gels de course. Le semi se court le dimanche de la semaine 10.',
    weeks: [
      { focus: 'Mesurer sa VMA', days: [[MAR, 'course-test-vma'], [JEU, 'course-footing-40'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-1h']] },
      { focus: 'Construire la base', days: [[MAR, 'course-vma-30-30'], [JEU, 'course-footing-40'], [SAM, 'course-seuil-3x8'], [DIM, 'course-sl-1h']] },
      { focus: 'Construire la base', days: [[MAR, 'course-cotes-courtes'], [JEU, 'course-footing-lignes'], [SAM, 'course-tempo-20'], [DIM, 'course-sl-1h30']] },
      { focus: LEGERE, days: [[MAR, 'course-fartlek'], [JEU, 'course-footing-40'], [DIM, 'course-sl-1h']] },
      { focus: 'Seuil et sortie longue', days: [[MAR, 'course-vma-1000'], [JEU, 'course-footing-lignes'], [SAM, 'course-seuil-3x8'], [DIM, 'course-sl-1h30']] },
      { focus: 'Seuil et sortie longue', days: [[MAR, 'course-vma-400'], [JEU, 'course-footing-40'], [SAM, 'course-seuil-2x15'], [DIM, 'course-footing-progressif']] },
      { focus: 'Allure semi', days: [[MAR, 'course-vma-1000'], [JEU, 'course-footing-lignes'], [SAM, 'course-allure-semi'], [DIM, 'course-sl-1h30']] },
      { focus: LEGERE, days: [[MAR, 'course-fartlek'], [JEU, 'course-footing-40'], [DIM, 'course-sl-1h']] },
      { focus: 'Dernier gros bloc', days: [[MAR, 'course-vma-1000'], [JEU, 'course-footing-lignes'], [SAM, 'course-allure-semi'], [DIM, 'course-sl-1h30']] },
      { focus: 'Affûtage : moins de volume, des jambes vives', days: [[MAR, 'course-seuil-3x8'], [JEU, 'course-footing-40'], [SAM, 'course-veille']] },
    ] },
  { id: 'course-marathon-12', goal: 'Marathon', sport: 'running', level: C, title: 'Marathon en 12 semaines',
    summary: 'Cinq séances par semaine pour un coureur déjà entraîné : VMA ou seuil, allure marathon, footings et une sortie longue qui monte à 2 h 20. Affûtage sur les deux dernières semaines.',
    notes: 'Pour qui court déjà quatre fois par semaine et a fini un semi. Saisis ta VMA dans « Mes zones » après le test. L’allure marathon doit paraître facile à l’entraînement. Teste tes gels en sortie longue, jamais de nouveauté le jour J. Marathon le dimanche de la semaine 12.',
    weeks: [
      { focus: 'Mesurer sa VMA', days: [[MAR, 'course-test-vma'], [MER, 'course-footing-40'], [JEU, 'course-tempo-20'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-1h30']] },
      { focus: 'Construire le volume', days: [[MAR, 'course-vma-1000'], [MER, 'course-footing-vallonne'], [JEU, 'course-seuil-3x8'], [SAM, 'course-recup'], [DIM, 'course-sl-1h30']] },
      { focus: 'Construire le volume', days: [[MAR, 'course-cotes-longues'], [MER, 'course-footing-vallonne'], [JEU, 'course-seuil-2x15'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-progressive']] },
      { focus: LEGERE, days: [[MAR, 'course-fartlek'], [JEU, 'course-footing-40'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-1h30']] },
      { focus: 'Allure marathon', days: [[MAR, 'course-vma-pyramide'], [MER, 'course-footing-vallonne'], [JEU, 'course-allure-marathon'], [SAM, 'course-recup'], [DIM, 'course-sl-marathon']] },
      { focus: 'Allure marathon', days: [[MAR, 'course-seuil-1000'], [MER, 'course-footing-vallonne'], [JEU, 'course-allure-marathon'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-progressive']] },
      { focus: 'Allure marathon', days: [[MAR, 'course-vma-45-15'], [MER, 'course-footing-vallonne'], [JEU, 'course-seuil-2x15'], [SAM, 'course-recup'], [DIM, 'course-sl-marathon']] },
      { focus: LEGERE, days: [[MAR, 'course-fartlek'], [JEU, 'course-footing-40'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-1h30']] },
      { focus: 'Les plus grosses semaines', days: [[MAR, 'course-seuil-1000'], [MER, 'course-footing-vallonne'], [JEU, 'course-allure-marathon'], [SAM, 'course-recup'], [DIM, 'course-sl-2h15']] },
      { focus: 'Les plus grosses semaines', days: [[MAR, 'course-vma-1000'], [MER, 'course-footing-vallonne'], [JEU, 'course-allure-semi'], [SAM, 'course-footing-lignes'], [DIM, 'course-sl-marathon-long']] },
      { focus: 'Affûtage : on réduit le volume', days: [[MAR, 'course-seuil-3x8'], [JEU, 'course-allure-marathon'], [SAM, 'course-footing-40'], [DIM, 'course-sl-1h30']] },
      { focus: 'Semaine du marathon', days: [[MAR, 'course-tempo-d'], [JEU, 'course-footing-40'], [SAM, 'course-veille']] },
    ] },
  { id: 'velo-ftp-8', goal: 'FTP', sport: 'cycling', level: I, title: 'Progresser à vélo en 8 semaines',
    summary: 'Quatre sorties par semaine : test FTP au départ et à la fin, sweet spot, seuil et PMA en semaine, sortie longue le dimanche.',
    notes: 'Saisis ta FTP dans « Mes zones » après le test : tous les watts des séances en découlent. Environ 80 % du temps reste facile ; la qualité est le mardi et le samedi. Le test de la semaine 8 mesure ton progrès.',
    weeks: [
      { focus: 'Mesurer sa FTP', days: [[MAR, 'velo-test-ftp'], [JEU, 'velo-ef-1h'], [SAM, 'velo-velocite'], [DIM, 'velo-ef-2h']] },
      { focus: 'Tempo et endurance', days: [[MAR, 'velo-sweet-spot'], [JEU, 'velo-ef-1h'], [SAM, 'velo-force-cote'], [DIM, 'velo-ef-2h']] },
      { focus: 'Tempo et endurance', days: [[MAR, 'velo-pma-5x3'], [JEU, 'velo-recup'], [SAM, 'velo-sweet-spot'], [DIM, 'velo-ef-2h']] },
      { focus: LEGERE, days: [[MAR, 'velo-tempo-d'], [JEU, 'velo-ef-1h'], [DIM, 'velo-ef-2h']] },
      { focus: 'Seuil', days: [[MAR, 'velo-seuil-2x15'], [JEU, 'velo-ef-1h'], [SAM, 'velo-pma-5x3'], [DIM, 'velo-ef-2h']] },
      { focus: 'Seuil', days: [[MAR, 'velo-seuil-2x15'], [JEU, 'velo-velocite'], [SAM, 'velo-force-cote'], [DIM, 'velo-ef-2h']] },
      { focus: 'Seuil et PMA', days: [[MAR, 'velo-pma-5x3'], [JEU, 'velo-recup'], [SAM, 'velo-seuil-2x15'], [DIM, 'velo-ef-2h']] },
      { focus: 'Nouveau test FTP', days: [[MAR, 'velo-velocite'], [JEU, 'velo-recup'], [SAM, 'velo-test-ftp'], [DIM, 'velo-ef-1h']] },
    ] },
  { id: 'tri-sprint-10', goal: 'Sprint (S)', sport: 'triathlon', level: D, title: 'Premier triathlon sprint en 10 semaines',
    summary: 'Cinq séances par semaine : deux en natation, une en course, une à vélo et un enchaînement ou une sortie longue à vélo le dimanche. Transitions et simulation avant la course.',
    notes: 'Format S : 750 m de natation, 20 km de vélo, 5 km de course. La natation demande le plus de temps : ne saute pas ces séances. Les enchaînements apprennent aux jambes à courir après le vélo. La course se fait le dimanche de la semaine 10.',
    weeks: [
      { focus: 'Découvrir les trois sports', days: [[MAR, 'nat-decouverte'], [MER, 'course-footing-40'], [JEU, 'velo-ef-1h'], [SAM, 'nat-technique-crawl'], [DIM, 'velo-velocite']] },
      { focus: 'Nager plus longtemps', days: [[MAR, 'nat-technique-crawl'], [MER, 'course-footing-40'], [JEU, 'velo-ef-1h'], [SAM, 'nat-endurance-d'], [DIM, 'tri-enchainement-d']] },
      { focus: 'Premiers efforts soutenus', days: [[MAR, 'nat-technique-crawl'], [MER, 'course-tempo-d'], [JEU, 'velo-tempo-d'], [SAM, 'nat-endurance-d'], [DIM, 'tri-enchainement-d']] },
      { focus: LEGERE, days: [[MAR, 'nat-technique-crawl'], [JEU, 'course-footing-40'], [DIM, 'velo-ef-1h']] },
      { focus: 'Construire l’endurance', days: [[MAR, 'nat-endurance-d'], [MER, 'course-cotes-d'], [JEU, 'velo-tempo-d'], [SAM, 'nat-technique-crawl'], [DIM, 'velo-ef-2h']] },
      { focus: 'Construire l’endurance', days: [[MAR, 'nat-endurance-d'], [MER, 'course-tempo-d'], [JEU, 'velo-ef-1h'], [SAM, 'nat-technique-crawl'], [DIM, 'tri-enchainement-d']] },
      { focus: 'Construire l’endurance', days: [[MAR, 'nat-endurance-d'], [MER, 'course-sl-1h'], [JEU, 'velo-tempo-d'], [SAM, 'nat-technique-crawl'], [DIM, 'velo-ef-2h']] },
      { focus: LEGERE, days: [[MAR, 'nat-technique-crawl'], [JEU, 'course-footing-40'], [SAM, 'tri-transitions']] },
      { focus: 'Répéter la course', days: [[MAR, 'nat-endurance-d'], [MER, 'course-tempo-d'], [JEU, 'velo-ef-1h'], [SAM, 'nat-technique-crawl'], [DIM, 'tri-simulation-sprint']] },
      { focus: 'Affûtage et transitions', days: [[MAR, 'nat-endurance-d'], [MER, 'course-footing-40'], [JEU, 'tri-transitions'], [SAM, 'course-veille']] },
    ] },
];

/** Consigne de semaine ajoutée en tête de chaque séance : l’élève sait où il en est. */
const weekLine = (week: number, total: number, focus: string) => `Semaine ${week} sur ${total} · ${focus}`;

let index: Map<string, CoachosSession> | null = null;
/** Les séances par identifiant : le catalogue en lit plus de dix mille. */
const session = (id: string): CoachosSession | undefined => (index ??= new Map(coachosSessions().map((x) => [x.id, x]))).get(id);

function build(d: ProgramDef): CoachosProgram {
  const plan: CoachosProgramWeek[] = [];
  d.weeks.forEach((w, k) => {
    const sessions: CoachosProgramWeek['sessions'] = [];
    for (const [day, sid] of w.days) {
      const s = session(`coachos-${sid}`);
      if (s) sessions.push({ offset: k * 7 + day, sessionId: s.id, title: s.workout.title });
    }
    plan.push({ week: k + 1, focus: w.focus, sessions });
  });
  // Les semaines courantes : ni allégées, ni la dernière (course, test ou défi, souvent plus légère) ; une séance de moins
  // que les plus chargées, au plus.
  const counts = d.weeks.filter((w, k) => w.focus !== LEGERE && (k < d.weeks.length - 1 || d.weeks.length === 1)).map((w) => w.days.length);
  const top = Math.max(...counts);
  const usual = counts.filter((n) => n >= top - 1);
  // Les séances complètes (une dizaine de milliers pour tout le catalogue) ne sont construites qu’à la demande : la
  // bibliothèque n’affiche que le plan, seule la copie chez le coach a besoin des jours.
  let full: { days: WeekDay[]; keys: string[] } | null = null;
  const expand = () => {
    if (full) return full;
    const days: WeekDay[] = [];
    const keys = new Set<string>();
    for (const w of plan) for (const x of w.sessions) {
      const s = session(x.sessionId)!;
      s.keys.forEach((k) => keys.add(k));
      const instructions = [weekLine(w.week, d.weeks.length, w.focus), s.workout.instructions].filter(Boolean).join('\n\n');
      days.push({ offset: x.offset, workout: { ...s.workout, instructions } } as WeekDay);
    }
    return (full = { days, keys: [...keys] });
  };
  return {
    id: `coachos-prog-${d.id}`, sport: d.sport, level: d.level, goal: d.goal, title: d.title, summary: d.summary, notes: d.notes,
    weeks: d.weeks.length, perWeek: { min: Math.min(...usual), max: top }, plan,
    get days() { return expand().days; },
    get keys() { return expand().keys; },
  };
}

let generated: ProgramDef[] | null = null;
const allDefs = (): ProgramDef[] => [...HANDMADE, ...(generated ??= generatedProgramDefs())];
/** Ordre des objectifs : celui du catalogue construit (Débuter, 5 km, 10 km…), puis ceux des seuls programmes écrits à la main. */
const goalOrder = (): string[] => [...new Set([...(generated ??= generatedProgramDefs()), ...HANDMADE].map((d) => `${d.sport}:${d.goal}`))];
const SPORT_ORDER: Sport[] = ['running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon', 'strength', 'fitness', 'hyrox', 'crossfit'];
const LEVEL_ORDER: TemplateLevel[] = ['beginner', 'intermediate', 'advanced'];

let cache: CoachosProgram[] | null = null;
/** Les programmes CoachOS, par spécialité, objectif, niveau, séances par semaine et durée. */
export function coachosPrograms(): CoachosProgram[] {
  if (cache) return cache;
  const built = allDefs().map(build);
  const goalRank = new Map(goalOrder().map((k, i) => [k, i]));
  cache = built.sort((a, b) => SPORT_ORDER.indexOf(a.sport) - SPORT_ORDER.indexOf(b.sport)
    || goalRank.get(`${a.sport}:${a.goal}`)! - goalRank.get(`${b.sport}:${b.goal}`)!
    || LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level)
    || a.perWeek.max - b.perWeek.max || a.weeks - b.weeks);
  return cache;
}
/** Les programmes des modules de l’espace : ceux dont les séances sont proposées (rien coché = tout). */
export function coachosProgramsFor(m: Modules): CoachosProgram[] {
  const sports = new Set(coachosSessionsFor(m).map((s) => s.sport));
  return coachosPrograms().filter((p) => sports.has(p.sport));
}
export function coachosProgram(id: string | null | undefined): CoachosProgram | null {
  return isCoachosProgramId(id) ? coachosPrograms().find((p) => p.id === id) ?? null : null;
}
/** « 3 séances par semaine » ou « 4 à 5 séances par semaine ». */
export const describePerWeek = (p: Pick<CoachosProgram, 'perWeek'>): string =>
  `${p.perWeek.min === p.perWeek.max ? p.perWeek.min : `${p.perWeek.min} à ${p.perWeek.max}`} séances par semaine`;

/** Sports dont un programme peut prendre les séances : le triathlon et le duathlon reprennent celles de chaque sport, le trail celles de la course. */
export const sportsOf = (sport: Sport): Sport[] =>
  sport === 'triathlon' ? ['triathlon', 'swimming', 'cycling', 'running'] : sport === 'duathlon' ? ['duathlon', 'cycling', 'running']
    : sport === 'trail' ? ['trail', 'running'] : [sport];

/** Pour les tests : séances introuvables, semaines vides ou jours en double. */
export function coachosProgramProblems(): { id: string; problems: string[] }[] {
  return allDefs().map((d) => {
    const problems: string[] = [];
    d.weeks.forEach((w, k) => {
      if (!w.days.length) problems.push(`semaine ${k + 1} vide`);
      for (const [, sid] of w.days) if (!coachosSession(`coachos-${sid}`)) problems.push(`séance inconnue : ${sid}`);
      if (new Set(w.days.map(([day]) => day)).size !== w.days.length) problems.push(`semaine ${k + 1} : deux séances le même jour`);
      if (w.days.some(([, sid]) => !sportsOf(d.sport).includes(coachosSession(`coachos-${sid}`)?.sport as Sport))) problems.push(`semaine ${k + 1} : séance d’un autre sport`);
    });
    return { id: d.id, problems };
  }).filter((p) => p.problems.length);
}
