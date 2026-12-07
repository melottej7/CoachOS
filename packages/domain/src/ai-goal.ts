import { z } from 'zod';
import { formatChrono, GOAL_DISTANCE_LABELS, GOAL_GENERAL_LABELS, type GoalDistance, type GoalGeneral, type GoalKind } from './athlete-profile';
import type { LocalDate } from './dates';
import { AI_PROGRAM_MAX_WEEKS } from './ai-program';
import type { Sport } from './sports';

/**
 * D-245 · Analyse de l’objectif de l’élève par l’IA, à la demande du coach. L’IA lit le profil (outils en lecture) et
 * l’objectif guidé (D-244), puis rend : réalisme, durée et nombre de séances conseillés, axes de travail, points
 * d’attention et une demande prête pour « Programme avec l’IA ». Elle est gardée tant que l’objectif ne change pas.
 * Jamais d’avis médical ni de chiffre de poids.
 */

export const AI_GOAL_PROMPT_VERSION = 'goal-v2'; // v2 (D-250) : durée conseillée jusqu’à 52 semaines

export interface GoalInput {
  goalKind: GoalKind | null; goalGeneral: GoalGeneral | null; goalDistance: GoalDistance | null; goalTargetSeconds: number | null;
  nextEventName: string | null; nextEventDate: string | null; mainGoal: string | null;
}

/** L’élève a-t-il donné un objectif (guidé, ou ancien texte, ou course datée) ? */
export const hasGoal = (g: GoalInput) => Boolean(g.goalKind || g.mainGoal?.trim() || g.nextEventDate);

/** Clé de l’objectif : une analyse dont la clé diffère est « à refaire ». */
export const goalKey = (g: GoalInput) => JSON.stringify([g.goalKind, g.goalGeneral, g.goalDistance, g.goalTargetSeconds, g.nextEventName?.trim() || null, g.nextEventDate, g.mainGoal?.trim() || null]);

export const GOAL_REALISM = ['realiste', 'ambitieux', 'difficile', 'a_preciser'] as const;
export type GoalRealism = (typeof GOAL_REALISM)[number];
export const GOAL_REALISM_LABELS: Record<GoalRealism, string> = { realiste: 'Réaliste', ambitieux: 'Ambitieux', difficile: 'Difficile', a_preciser: 'À préciser' };

/** Sortie de l’IA. Bornes larges (garde-fous, D-239) : un texte long ne fait jamais rejeter l’analyse. */
export const goalAnalysisSchema = z.object({
  status: z.enum(['ready', 'abstain']),
  realisme: z.enum(GOAL_REALISM),
  resume: z.string().max(2000),
  explication: z.string().max(6000),
  semaines: z.number().int().min(1).max(AI_PROGRAM_MAX_WEEKS),
  seancesParSemaine: z.number().int().min(1).max(7),
  axes: z.array(z.string().max(1000)).max(10),
  attention: z.array(z.string().max(1000)).max(10),
  demande: z.string().max(10_000),
}).strict();
export type GoalAnalysis = z.output<typeof goalAnalysisSchema>;

export const AI_GOAL_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'realisme', 'resume', 'explication', 'semaines', 'seancesParSemaine', 'axes', 'attention', 'demande'],
  properties: {
    status: { type: 'string', enum: ['ready', 'abstain'] },
    realisme: { type: 'string', enum: [...GOAL_REALISM] },
    resume: { type: 'string' },
    explication: { type: 'string' },
    semaines: { type: 'integer', enum: Array.from({ length: AI_PROGRAM_MAX_WEEKS }, (_, i) => i + 1) },
    seancesParSemaine: { type: 'integer', enum: [1, 2, 3, 4, 5, 6, 7] },
    axes: { type: 'array', items: { type: 'string' } },
    attention: { type: 'array', items: { type: 'string' } },
    demande: { type: 'string' },
  },
} as const;

export const AI_GOAL_SYSTEM_PROMPT = [
  'Rôle : assistant interne d’un coach d’endurance et de musculation. Tu analyses l’objectif d’un élève pour aider le coach à préparer son programme ; le coach décide.',
  'Lis d’abord le profil avec lireEleve (niveau, expérience, séances et heures par semaine, jours disponibles, repères), puis, si utile, lireSeancesPrevues et lireChargesRecentes. Quelques appels suffisent.',
  'Réalisme : « realiste », « ambitieux » ou « difficile » au vu du niveau, du volume actuel, du délai et du chrono visé ; « a_preciser » s’il manque de quoi juger. Explique en quelques phrases courtes, avec les chiffres utiles (délai en semaines, allure du chrono visé, volume actuel).',
  `Durée conseillée du programme : ${AI_PROGRAM_MAX_WEEKS} semaines au plus ; si l’échéance est plus loin, propose le premier bloc et dis-le. Séances par semaine : dans les jours disponibles et proche du volume actuel, avec une progression prudente.`,
  'Axes : 3 à 5 axes de travail concrets (ex. endurance fondamentale, allure spécifique, seuil, sortie longue, renforcement). Points d’attention : 2 à 4 (charge, récupération, régularité, matériel). Jamais d’avis médical, de régime ni de chiffre de poids : pour la perte de poids, parle d’activité régulière et renvoie la nutrition vers un professionnel de santé.',
  'Demande : rédige la demande que le coach pourra envoyer telle quelle à « Programme avec l’IA », détaillée, à la deuxième personne du coach vers l’IA : objectif, échéance, chrono visé, durée, séances par semaine et jours, séances clés, progression, points d’attention.',
  'Si aucun objectif n’est donné, réponds status « abstain » et explique dans explication ce qu’il faut demander à l’élève. Tutoiement envers le coach, phrases courtes, sans le nom de l’élève.',
].join('\n');

export interface GoalFacts {
  eleve: string;
  sport: Sport | null;
  aujourdHui: LocalDate;
  objectif: { type: 'général' | 'daté' | 'texte'; general: string | null; distance: string | null; date: LocalDate | null; semainesAvantEcheance: number | null; chronoVise: string | null };
}

export function goalFacts(ref: string, sport: Sport | null, today: LocalDate, g: GoalInput): GoalFacts {
  const weeks = g.nextEventDate ? Math.max(0, Math.round((Date.parse(g.nextEventDate) - Date.parse(today)) / 604_800_000)) : null;
  return {
    eleve: ref, sport, aujourdHui: today,
    objectif: {
      type: g.goalKind === 'general' ? 'général' : g.goalKind === 'dated' ? 'daté' : 'texte',
      general: g.goalGeneral ? GOAL_GENERAL_LABELS[g.goalGeneral] : null,
      distance: g.goalDistance ? GOAL_DISTANCE_LABELS[g.goalDistance] : null,
      date: g.goalKind === 'general' ? null : g.nextEventDate as LocalDate | null,
      semainesAvantEcheance: g.goalKind === 'general' ? null : weeks,
      chronoVise: g.goalTargetSeconds ? formatChrono(g.goalTargetSeconds) : null,
    },
  };
}

/** Faits, puis le nom de la course et les précisions de l’élève (texte libre, noms retirés) entre balises : des données. */
export function goalUserMessage(facts: GoalFacts, eventName: string | null, details: string | null): string {
  const untag = (t: string) => t.replace(/<\/?\s*(contexte|course|precisions)\b[^>]*>/gi, ' ');
  return [`<contexte>${JSON.stringify(facts)}</contexte>`, eventName ? `<course>${untag(eventName)}</course>` : null, details ? `<precisions>${untag(details)}</precisions>` : null].filter(Boolean).join('\n');
}

/** IA simulée : une analyse simple et prudente, déterministe. */
export function simulateGoalAnalysis(facts: GoalFacts, sessionsNow: number | null): GoalAnalysis {
  const o = facts.objectif;
  const weeks = Math.min(AI_PROGRAM_MAX_WEEKS, Math.max(4, o.semainesAvantEcheance ?? 8));
  const per = Math.min(5, Math.max(2, sessionsNow ?? 3));
  const what = o.type === 'général' ? (o.general ?? 'un objectif général') : [o.distance, o.date ? `le ${o.date}` : null, o.chronoVise ? `en ${o.chronoVise}` : null].filter(Boolean).join(' ') || 'un objectif daté';
  const short = o.semainesAvantEcheance !== null && o.semainesAvantEcheance < 6;
  return {
    status: 'ready',
    realisme: o.type === 'texte' ? 'a_preciser' : short ? 'ambitieux' : 'realiste',
    resume: `Objectif : ${what}.`,
    explication: o.semainesAvantEcheance !== null ? `${o.semainesAvantEcheance} semaines avant l’échéance ; ${per} séances par semaine pour progresser sans brusquer.` : `${per} séances par semaine, en progression douce, pour installer la régularité.`,
    semaines: weeks,
    seancesParSemaine: per,
    axes: ['Endurance fondamentale', o.type === 'daté' ? 'Allure spécifique de l’objectif' : 'Régularité', 'Renforcement'],
    attention: ['Progresser de 10 % au plus par semaine', 'Une semaine plus légère toutes les 3 ou 4 semaines'],
    demande: `Programme de ${weeks} semaines, ${per} séances par semaine. Objectif : ${what}. Progression prudente, une semaine allégée toutes les 3 ou 4 semaines.`,
  };
}

