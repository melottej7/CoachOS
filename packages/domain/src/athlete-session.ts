import { z } from 'zod';
import { isLocalDate } from './dates';
import { SPORTS } from './workout';
import { ACTIVITY_FORMATS } from './activity-file';
import { feedbackActivitySchema } from './feedback';

/**
 * D-255 · Séance ajoutée par l’élève : ce qu’il a fait hors de son programme (une sortie vélo, une séance de salle),
 * pour que son coach le voie. Une activité faite : aujourd’hui ou dans les 60 derniers jours, jamais dans le futur.
 */
export const ATHLETE_SESSION_PAST_DAYS = 60;

export const athleteSessionSchema = z.object({
  localDate: z.string().refine(isLocalDate, { message: 'Date invalide' }),
  sport: z.enum(SPORTS, { message: 'Choisis un sport' }),
  title: z.string().trim().max(120, { message: '120 caractères au plus' }).nullish().transform((v) => (v ? v : null)),
  durationMinutes: z.number({ message: 'Indique la durée' }).int({ message: 'Minutes entières' }).min(1, { message: '1 minute au moins' }).max(1440, { message: '24 h au plus' }),
  distanceKm: z.number().min(0.01, { message: 'Distance positive' }).max(1000, { message: '1000 km au plus' }).nullish().transform((v) => v ?? null),
  comment: z.string().trim().max(1000, { message: '1000 caractères au plus' }).nullish().transform((v) => (v ? v : null)),
  /** Décision 2026-12-10-seance-libre-rapide : le ressenti en un toucher (échelle d’effort 0 à 10), facultatif. */
  rpe: z.number().int({ message: 'Nombre entier' }).min(0, { message: 'Entre 0 et 10' }).max(10, { message: 'Entre 0 et 10' }).nullish().transform((v) => v ?? null),
  /** Décision 2026-12-10-seance-libre-strava : activités choisies dans Strava ou lues dans un fichier de montre (résumés). */
  activities: z.array(feedbackActivitySchema).max(10, { message: '10 activités au plus' }).default([]),
  /** Durée et distance reprises telles quelles de ces activités ; null = saisies ou corrigées à la main. */
  measureFile: z.enum(ACTIVITY_FORMATS).nullish().transform((v) => v ?? null),
}).strict();
export type AthleteSessionInput = z.output<typeof athleteSessionSchema>;

/**
 * D-258 · L’élève déplace lui-même une séance publiée (glisser d’un jour à l’autre, ou « Changer de jour »). Elle reste
 * publiée, à la nouvelle date ; son coach la voit « Déplacée par l’élève ». Pas plus de 7 jours en arrière (une séance
 * faite un autre jour) ni plus de 60 jours devant.
 */
export const ATHLETE_MOVE_PAST_DAYS = 7;
export const ATHLETE_MOVE_AHEAD_DAYS = 60;

export const athleteMoveSchema = z.object({
  publishedRevision: z.number().int().positive(),
  localDate: z.string().refine(isLocalDate, { message: 'Date invalide' }),
}).strict();

/** Décision 2026-12-08-vue-par-eleve : l’élève a ouvert cette version publiée de sa séance. */
export const athleteSeenSchema = z.object({ publishedRevision: z.number().int().positive() }).strict();
