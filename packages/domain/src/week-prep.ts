import { z } from 'zod';
import { isLocalDate } from './dates';

/**
 * Décision 2026-12-08-preparer-la-semaine · « Préparer la semaine » pour tout l’effectif : chaque élève actif est rangé
 * dans un seul état pour la semaine visée, puis le coach agit en lot sur ceux qui vont bien et ouvre un par un ceux
 * qui sont à regarder. Rien n’est publié sans son geste.
 */
export const WEEK_PREP_STATES = ['look', 'empty', 'draft', 'ready'] as const;
export type WeekPrepState = (typeof WEEK_PREP_STATES)[number];
export const WEEK_PREP_LABELS: Record<WeekPrepState, string> = {
  look: 'À regarder', empty: 'À préparer', draft: 'Prête à publier', ready: 'Publiée',
};

/** Une séance de la semaine visée, version de travail. */
export interface PrepSession { id: string; workingRevision: number; publishedRevision: number | null; canceled: boolean }

/** Brouillon à publier : jamais publié (et pas retiré), ou changé depuis la publication. */
export const isPendingDraft = (s: PrepSession) =>
  s.publishedRevision === null ? !s.canceled : s.publishedRevision !== s.workingRevision;

/**
 * L’état d’un élève pour la semaine : à regarder d’abord (sa semaine en cours demande l’œil du coach), puis vide,
 * puis brouillons à publier, puis publiée.
 */
export function weekPrepState(p: { needsLook: boolean; sessions: PrepSession[] }): WeekPrepState {
  if (p.needsLook) return 'look';
  if (p.sessions.some(isPendingDraft)) return 'draft';
  if (!p.sessions.some((s) => !s.canceled)) return 'empty';
  return 'ready';
}

/** Au plus un effectif de 200 élèves par lot. */
export const WEEK_PREP_BATCH_MAX = 200;
const monday = z.string().refine(isLocalDate, { message: 'Date invalide' });
const ids = z.array(z.uuid()).min(1).max(WEEK_PREP_BATCH_MAX);

/** Reprendre la semaine précédente en brouillons pour plusieurs élèves (semaine visée vide seulement). */
export const prepCopySchema = z.object({ to: monday, athleteIds: ids }).strict();

/** Publier en un geste les brouillons vus à l’écran, élève par élève. */
export const prepPublishSchema = z.object({
  items: z.array(z.object({
    athleteId: z.uuid(),
    changes: z.array(z.object({ id: z.uuid(), revision: z.number().int().min(1) }).strict()).min(1).max(30),
  }).strict()).min(1).max(WEEK_PREP_BATCH_MAX),
}).strict();
