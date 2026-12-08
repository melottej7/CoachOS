import { z } from 'zod';
import { coachosSession, coachosSessionsFor, type CoachosSessionId } from './coachos-sessions';
import type { TemplateLevel, WeekDay } from './library';
import type { Modules, Sport } from './sports';

/**
 * Décision 2026-12-08-programmes-coachos · Programmes CoachOS : plusieurs semaines de séances CoachOS déjà rangées, par
 * spécialité et par niveau, avec une semaine plus légère toutes les 3 à 4 semaines et, en CrossFit, un WOD de référence au
 * début et à la fin pour mesurer le progrès. Le coach le copie dans ses semaines types ou le donne à un élève à partir d’un
 * lundi : tout arrive en brouillons, rien n’est publié. Chaque séance rappelle à l’élève sa semaine et son but.
 */

type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;
interface WeekDef { focus: string; days: [Day, string][] }
interface ProgramDef {
  /** Identifiant stable, sans le préfixe « coachos-prog- ». Ne jamais renommer : les copies des coachs s’y réfèrent. */
  id: string;
  sport: Sport;
  level: TemplateLevel;
  title: string;
  /** Une ou deux phrases pour le coach. */
  summary: string;
  /** Consignes du programme, lues par l’élève sur sa première séance. */
  notes: string;
  weeks: WeekDef[];
}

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
const LUN = 0, MAR = 1, MER = 2, JEU = 3, VEN = 4, SAM = 5;
const LEGERE = 'Semaine plus légère : moins de séances pour assimiler';

const DEFS: ProgramDef[] = [
  // ——— Remise en forme ———
  { id: 'rf-reprise-8', sport: 'fitness', level: D, title: 'Reprise en 8 semaines',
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
  { id: 'rf-tonique-6', sport: 'fitness', level: I, title: 'Tonique en 6 semaines',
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
  { id: 'rf-autonomie-6', sport: 'fitness', level: D, title: 'Équilibre et autonomie en 6 semaines',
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
  { id: 'hyrox-premier-10', sport: 'hyrox', level: D, title: 'Premier Hyrox en 10 semaines',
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
  { id: 'hyrox-chrono-8', sport: 'hyrox', level: C, title: 'Hyrox chrono en 8 semaines',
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
  { id: 'cf-debuter-6', sport: 'crossfit', level: D, title: 'Débuter le CrossFit en 6 semaines',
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
  { id: 'cf-complet-8', sport: 'crossfit', level: I, title: 'CrossFit complet en 8 semaines',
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
  { id: 'cf-competiteur-6', sport: 'crossfit', level: C, title: 'CrossFit confirmé en 6 semaines',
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
];

/** Consigne de semaine ajoutée en tête de chaque séance : l’élève sait où il en est. */
const weekLine = (week: number, total: number, focus: string) => `Semaine ${week} sur ${total} · ${focus}`;

function build(d: ProgramDef): CoachosProgram {
  const plan: CoachosProgramWeek[] = [];
  const days: WeekDay[] = [];
  const keys = new Set<string>();
  d.weeks.forEach((w, k) => {
    const sessions: CoachosProgramWeek['sessions'] = [];
    for (const [day, sid] of w.days) {
      const s = coachosSession(`coachos-${sid}`);
      if (!s) continue;
      const offset = k * 7 + day;
      sessions.push({ offset, sessionId: s.id, title: s.workout.title });
      s.keys.forEach((x) => keys.add(x));
      const instructions = [weekLine(k + 1, d.weeks.length, w.focus), s.workout.instructions].filter(Boolean).join('\n\n');
      days.push({ offset, workout: { ...s.workout, instructions } } as WeekDay);
    }
    plan.push({ week: k + 1, focus: w.focus, sessions });
  });
  // Les semaines courantes : ni allégées, ni d’affûtage ou de test (une séance de moins que les plus chargées, au plus).
  const counts = d.weeks.filter((w) => w.focus !== LEGERE).map((w) => w.days.length);
  const top = Math.max(...counts);
  const usual = counts.filter((n) => n >= top - 1);
  return {
    id: `coachos-prog-${d.id}`, sport: d.sport, level: d.level, title: d.title, summary: d.summary, notes: d.notes,
    weeks: d.weeks.length, perWeek: { min: Math.min(...usual), max: top }, plan, days, keys: [...keys],
  };
}

let cache: CoachosProgram[] | null = null;
/** Les programmes CoachOS, par spécialité puis par niveau. */
export function coachosPrograms(): CoachosProgram[] {
  cache ??= DEFS.map(build);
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

/** Pour les tests : séances introuvables, semaines vides ou jours en double. */
export function coachosProgramProblems(): { id: string; problems: string[] }[] {
  return DEFS.map((d) => {
    const problems: string[] = [];
    d.weeks.forEach((w, k) => {
      if (!w.days.length) problems.push(`semaine ${k + 1} vide`);
      for (const [, sid] of w.days) if (!coachosSession(`coachos-${sid}`)) problems.push(`séance inconnue : ${sid}`);
      if (new Set(w.days.map(([day]) => day)).size !== w.days.length) problems.push(`semaine ${k + 1} : deux séances le même jour`);
      if (w.days.some(([, sid]) => coachosSession(`coachos-${sid}`)?.sport !== d.sport)) problems.push(`semaine ${k + 1} : séance d’un autre sport`);
    });
    return { id: d.id, problems };
  }).filter((p) => p.problems.length);
}
