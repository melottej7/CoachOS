import { z } from 'zod';
import { aiText } from './ai-text';
import { addDays, addMonths, formatMonth, monthStart, type LocalDate } from './dates';
import { SPORT_LABELS, type Sport } from './sports';
import type { StatsSummary } from './stats';

/**
 * Décision 2026-12-08-bilan-du-mois · Le bilan du mois d’un élève, rédigé par l’IA dans la voix du coach (sa méthode
 * suit la demande), à partir de faits chiffrés seulement : séances prévues, faites, manquées, régularité, volume prévu,
 * effort moyen déclaré, semaines d’affilée, sports, jours avant l’objectif. Ni nom, ni texte de retour ou de message,
 * ni point de la semaine, ni rien de Strava (les volumes réalisés n’y figurent donc pas). Rien n’est envoyé :
 * le brouillon va dans la conversation, le coach le relit et l’envoie lui-même.
 */
export const AI_MONTH_REPORT_PROMPT_VERSION = 'bilan-mois-v1';

export interface MonthReportFacts {
  /** « novembre 2026 » ; `partial` : le mois n’est pas fini. */
  month: string;
  partial: boolean;
  /** Séances publiées passées du mois (hors annulées), faites (en entier ou en partie), non faites, sans retour. */
  due: number; done: number; missed: number; noFeedback: number;
  completion: number | null;
  /** Même lecture pour le mois d’avant. */
  previousCompletion: number | null;
  plannedMinutes: number;
  plannedKm: number;
  avgEffort: number | null;
  previousAvgEffort: number | null;
  streakWeeks: number;
  sports: Sport[];
  goal: { sport: Sport; inDays: number } | null;
  /** Décision 2026-12-08-packs-metier : la spécialité du coach. */
  focus?: string;
}

/** Le mois proposé par défaut : le précédent pendant les dix premiers jours, sinon le mois en cours. */
export function defaultReportMonth(today: LocalDate): LocalDate {
  const first = monthStart(today);
  return Number(today.slice(8, 10)) <= 10 ? addMonths(first, -1) : first;
}

/** Bornes de lecture : du 1er au dernier jour du mois, arrêtées à aujourd’hui pour le mois en cours. */
export function reportBounds(first: LocalDate, today: LocalDate): { from: LocalDate; to: LocalDate; partial: boolean } {
  const last = addDays(addMonths(first, 1), -1);
  return { from: first, to: last < today ? last : today, partial: last >= today };
}

const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export function monthReportFacts(i: {
  first: LocalDate; partial: boolean; summary: StatsSummary; previous: StatsSummary; goal: { sport: Sport; inDays: number } | null; focus?: string;
}): MonthReportFacts {
  const s = i.summary;
  return {
    month: formatMonth(i.first), partial: i.partial,
    due: s.due, done: s.done, missed: s.missed, noFeedback: s.noFeedback, completion: s.completion, previousCompletion: i.previous.completion,
    plannedMinutes: Math.round(s.plannedSeconds / 60), plannedKm: Math.round(s.plannedMeters / 100) / 10,
    avgEffort: r1(s.avgRpe), previousAvgEffort: r1(i.previous.avgRpe), streakWeeks: s.streakWeeks,
    sports: s.bySport.map((x) => x.sport), goal: i.goal && i.goal.inDays >= 0 ? i.goal : null,
    ...(i.focus ? { focus: i.focus } : {}),
  };
}

/** Rien à raconter sans séance passée dans le mois : aucun appel. */
export const monthReportHasSubstance = (f: MonthReportFacts) => f.due > 0;

export const monthReportRequestSchema = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }).strict();

export const monthReportOutputSchema = z.object({
  status: z.enum(['ready', 'abstain']),
  message: aiText(1200),
  pourLeCoach: aiText(300),
}).strict();
export type MonthReportOutput = z.output<typeof monthReportOutputSchema>;

export const AI_MONTH_REPORT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'message', 'pourLeCoach'],
  properties: { status: { type: 'string', enum: ['ready', 'abstain'] }, message: { type: 'string' }, pourLeCoach: { type: 'string' } },
} as const;

export const AI_MONTH_REPORT_SYSTEM_PROMPT = [
  'Rôle : tu rédiges, pour un coach sportif, le bilan du mois qu’il enverra à un de ses élèves. Tu écris à sa place, dans sa voix : suis le style et la méthode du coach donnés plus haut.',
  'Le contexte donne des faits chiffrés du mois : séances prévues passées, faites, non faites, sans retour, régularité (et celle du mois d’avant), volume prévu, effort moyen déclaré sur 10 (et celui du mois d’avant), semaines d’affilée avec au moins une séance faite, sports, jours avant l’objectif.',
  '« message » : 4 à 7 phrases adressées à l’élève, au tutoiement, sans formule de politesse finale ni signature, sans prénom. D’abord ce qui va bien, chiffré ; puis un point à travailler s’il y en a un ; enfin le cap du mois qui vient (objectif, régularité, récupération). Si le mois n’est pas fini, dis « depuis le début du mois ».',
  '« pourLeCoach » : une phrase pour le coach seul (ce qui t’a frappé, ou vide).',
  'N’invente aucun fait ni chiffre absent du contexte. Jamais d’avis médical, de diagnostic ni de question de santé. status « abstain » si les faits ne suffisent pas à écrire un bilan honnête.',
].join('\n');

const pct = (n: number | null) => (n === null ? 'inconnue' : `${n} %`);

export function monthReportUserMessage(f: MonthReportFacts): string {
  return [
    f.focus ? `Spécialité du coach : ${f.focus}.` : null,
    `Mois : ${f.month}${f.partial ? ' (en cours)' : ''}.`,
    `Séances prévues passées : ${f.due} ; faites : ${f.done} ; non faites : ${f.missed} ; sans retour : ${f.noFeedback}.`,
    `Régularité : ${pct(f.completion)} (mois d’avant : ${pct(f.previousCompletion)}).`,
    `Volume prévu : ${f.plannedMinutes} min${f.plannedKm ? `, ${String(f.plannedKm).replace('.', ',')} km` : ''}.`,
    `Effort moyen déclaré : ${f.avgEffort ?? 'non noté'} sur 10 (mois d’avant : ${f.previousAvgEffort ?? 'non noté'}).`,
    `Semaines d’affilée avec au moins une séance faite : ${f.streakWeeks}.`,
    `Sports : ${f.sports.length ? f.sports.map((s) => SPORT_LABELS[s]).join(', ') : 'aucun réalisé'}.`,
    f.goal ? `Objectif : ${SPORT_LABELS[f.goal.sport]}, dans ${f.goal.inDays} jours.` : 'Pas d’objectif daté.',
  ].filter(Boolean).join('\n');
}

/** Sans clé ou en test : un bilan honnête tiré des seuls chiffres. */
export function simulateMonthReport(f: MonthReportFacts): MonthReportOutput {
  if (!monthReportHasSubstance(f)) return { status: 'abstain', message: '', pourLeCoach: '' };
  const since = f.partial ? 'Depuis le début du mois' : `En ${f.month.split(' ')[0]}`;
  const bits = [
    `${since}, tu as fait ${f.done} séance${f.done > 1 ? 's' : ''} sur ${f.due} prévue${f.due > 1 ? 's' : ''}${f.completion !== null ? ` (${f.completion} %)` : ''}.`,
    f.completion !== null && f.previousCompletion !== null && f.completion > f.previousCompletion ? `C’est mieux que le mois d’avant (${f.previousCompletion} %) : bravo pour la régularité.` : null,
    f.streakWeeks >= 3 ? `${f.streakWeeks} semaines d’affilée sans trou : c’est ce qui fait progresser.` : null,
    f.missed > 0 ? `${f.missed} séance${f.missed > 1 ? 's' : ''} n’${f.missed > 1 ? 'ont' : 'a'} pas été faite${f.missed > 1 ? 's' : ''} : dis-moi si le planning ne colle pas, on l’ajuste.` : null,
    f.noFeedback > 0 ? `Pense à remplir ton retour après chaque séance, il m’aide à doser la suite.` : null,
    f.avgEffort !== null && f.avgEffort >= 7.5 ? `L’effort ressenti a été élevé (${String(f.avgEffort).replace('.', ',')} sur 10) : on garde de vraies séances faciles.` : null,
    f.goal ? `Cap sur ton objectif dans ${f.goal.inDays} jours : on continue sur cette lancée.` : 'Le mois prochain, on garde le cap.',
  ].filter(Boolean);
  return { status: 'ready', message: bits.join(' '), pourLeCoach: f.noFeedback > 1 ? `${f.noFeedback} séances sans retour : le bilan s’appuie sur peu de ressenti.` : '' };
}

/** Garde-fou : aucun nom ne doit apparaître dans le brouillon (le modèle n’en a reçu aucun). */
export function cleanMonthReport(out: MonthReportOutput, names: string[]): MonthReportOutput {
  const strip = (t: string) => names.filter((n) => n.length > 1).reduce((acc, n) => acc.split(n).join(''), t).replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  return { status: out.status, message: strip(out.message), pourLeCoach: strip(out.pourLeCoach) };
}
