import { z } from 'zod';
import { isLocalDate } from './dates';
import { SPORTS } from './workout';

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
}).strict();
export type AthleteSessionInput = z.output<typeof athleteSessionSchema>;
