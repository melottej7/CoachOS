import { z } from 'zod';
import { isLocalDate } from './dates';

// Repères d’entraînement fixés par le coach (CE-B-03, D-029). Aucune donnée de santé.

/** D-263 : origine d’un repère. */
export const REFERENCE_SOURCES = ['coach', 'bilan', 'test'] as const;
export type ReferenceSource = (typeof REFERENCE_SOURCES)[number];

/** PUT /workspaces/{wid}/athletes/{aid}/references. VMA en km/h, une décimale ; null pour effacer. */
export const athleteReferencesSchema = z
  .object({
    vmaKmh: z
      .number({ message: 'VMA : un nombre en km/h' })
      .min(6, { message: 'VMA : entre 6 et 30 km/h' })
      .max(30, { message: 'VMA : entre 6 et 30 km/h' })
      .transform((v) => Math.round(v * 10) / 10)
      .nullable(),
    /** FTP en watts (vélo, D-055). Absent = inchangé. */
    ftpW: z.number({ message: 'FTP : un nombre en watts' }).int({ message: 'FTP : un nombre entier de watts' })
      .min(50, { message: 'FTP : entre 50 et 600 W' }).max(600, { message: 'FTP : entre 50 et 600 W' }).nullable().optional(),
    /** CSS en secondes pour 100 m (natation, D-055). Absent = inchangé. */
    cssSecPer100: z.number({ message: 'CSS : une allure pour 100 m' }).int()
      .min(50, { message: 'CSS : entre 0:50 et 5:00 /100 m' }).max(300, { message: 'CSS : entre 0:50 et 5:00 /100 m' }).nullable().optional(),
    /** D-263 : origine des repères qui changent (coach par défaut, estimation du bilan, test validé) et date de la mesure. */
    origin: z.enum(REFERENCE_SOURCES).optional(),
    measuredOn: z.string().refine(isLocalDate, { message: 'Date invalide' }).nullable().optional(),
  })
  .strict();

/** « fixée par ton coach », « estimée d’après ton bilan », « mesurée par un test ». */
export const REFERENCE_SOURCE_LABELS: Record<ReferenceSource, { you: string; coach: string }> = {
  coach: { you: 'fixée par ton coach', coach: 'fixée par toi' },
  bilan: { you: 'estimée d’après ton bilan', coach: 'estimée d’après le bilan' },
  test: { you: 'mesurée par un test', coach: 'mesurée par un test' },
};
export interface ReferenceOrigin { source: ReferenceSource | null; on: string | null }
export interface ReferenceDetails { vmaKmh: number | null; ftpW: number | null; cssSecPer100: number | null; vma: ReferenceOrigin; ftp: ReferenceOrigin; css: ReferenceOrigin }

/** « 1:45 » ou « 105 » → 105 secondes ; null si illisible. */
export function parseSwimPace(text: string): number | null {
  const t = text.trim().replace(/\s*\/\s*100\s*m?$/i, '');
  const m = t.match(/^(\d{1,2})[:'’](\d{2})$/);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  return /^\d{2,3}$/.test(t) ? Number(t) : null;
}
export type AthleteReferencesInput = z.output<typeof athleteReferencesSchema>;
