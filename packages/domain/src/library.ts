import { z } from 'zod';
import { PRESETS } from './presets';
import type { Sport } from './sports';
import { workoutInputSchema } from './workout';
import { structureSchema, type Block } from './structure';
import { SPORTS } from './sports';
import { isLocalDate } from './dates';

// Bibliothèque de séances du coach (CE-B-01, D-035) : séances réutilisables, sans date ni élève.

export const LIBRARY_CATEGORIES = ['endurance', 'tempo', 'threshold', 'intervals', 'hills', 'long', 'recovery', 'technique', 'strength', 'race', 'other'] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];
export const LIBRARY_CATEGORY_LABELS: Record<LibraryCategory, string> = {
  endurance: 'Endurance', tempo: 'Tempo', threshold: 'Seuil', intervals: 'Fractionné / VMA', hills: 'Côtes', long: 'Sortie longue',
  recovery: 'Récupération', technique: 'Technique', strength: 'Renforcement', race: 'Course / test', other: 'Autre',
};

/** La séance d’une fiche de bibliothèque : le contenu d’une séance, sans date, fuseau ni ordre. */
export const libraryWorkoutSchema = workoutInputSchema.omit({ localDate: true, timeZone: true, sortOrder: true });
export type LibraryWorkout = z.output<typeof libraryWorkoutSchema>;

/**
 * D-214 · Niveau d’une séance type, sur l’échelle des exercices (Débutant, Intermédiaire, Confirmé). Absent : tous niveaux.
 * Rangé dans la charge utile du modèle (payload.level), sans migration.
 */
export const TEMPLATE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type TemplateLevel = (typeof TEMPLATE_LEVELS)[number];
export const TEMPLATE_LEVEL_LABELS: Record<TemplateLevel, string> = { beginner: 'Débutant', intermediate: 'Intermédiaire', advanced: 'Confirmé' };
/** Niveau de l’élève (bilan, quatre crans) → niveau de séance type : le compétiteur prend les séances « Confirmé ». */
export function templateLevelOf(level: string | null | undefined): TemplateLevel | null {
  return level === 'beginner' || level === 'intermediate' || level === 'advanced' ? level : level === 'competitive' ? 'advanced' : null;
}
const levelField = z.enum(TEMPLATE_LEVELS, { message: 'Niveau inconnu' });

export const createTemplateSchema = z
  .object({ category: z.enum(LIBRARY_CATEGORIES).default('other'), workout: libraryWorkoutSchema, level: levelField.nullish().transform((v) => v ?? null) })
  .strict();
export const updateTemplateSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    category: z.enum(LIBRARY_CATEGORIES).optional(),
    workout: libraryWorkoutSchema.optional(),
    /** D-214 : null retire le niveau (tous niveaux) ; absent, il ne change pas. */
    level: levelField.nullable().optional(),
    archive: z.boolean().optional(),
  })
  .strict();
/** D-214 : enregistrer la séance d’un élève comme séance type, avec sa catégorie et son niveau. */
export const templateFromWorkoutSchema = z
  .object({ category: z.enum(LIBRARY_CATEGORIES).default('other'), level: levelField.nullish().transform((v) => v ?? null) })
  .strict();

/** Catégorie proposée pour un modèle rapide, d’après son identifiant. */
const PRESET_CATEGORY: Record<string, LibraryCategory> = {
  warmup: 'other', cooldown: 'recovery', endurance: 'endurance', 'short-intervals': 'intervals', 'long-intervals': 'intervals', sets: 'intervals',
  tempo: 'tempo', hills: 'hills', 'long-run': 'long', 'sweet-spot': 'threshold', sprints: 'intervals',
};

/** Séances de départ : les modèles rapides complets (hors échauffement et retour au calme seuls), avec leur sport principal. */
export function starterLibrary(): { category: LibraryCategory; workout: LibraryWorkout }[] {
  return PRESETS.filter((p) => p.id !== 'warmup' && p.id !== 'cooldown').map((p) => {
    const sport: Sport = (p.sports.find((s) => s !== 'triathlon' && s !== 'duathlon') ?? p.sports[0] ?? 'running') as Sport;
    const blocks: Block[] = p.blocks();
    return {
      category: PRESET_CATEGORY[p.id] ?? 'other',
      workout: { sport, title: p.label, instructions: null, durationSeconds: null, distanceM: null, intervals: blocks } as LibraryWorkout,
    };
  });
}


// ---------- Séance de groupe (lot G2, D-042) ----------

const uuid = z.string().uuid({ message: 'Identifiant invalide' });
/** Une base commune → un brouillon par élève choisi (1 à 60), à la même date locale. */
export const createGroupSessionSchema = z
  .object({
    teamId: uuid,
    localDate: z.string().refine(isLocalDate, { message: 'Date invalide' }),
    workout: libraryWorkoutSchema,
    athleteIds: z.array(uuid).min(1, { message: 'Choisis au moins un élève' }).max(60, { message: '60 élèves au plus' }),
  })
  .strict();
/** Publication explicite : les lignes choisies, chacune à la révision vue dans l’aperçu. */
export const publishGroupSessionSchema = z
  .object({
    items: z.array(z.object({ athleteId: uuid, workoutId: uuid, revision: z.number().int().min(1) }).strict())
      .min(1, { message: 'Choisis au moins une séance à publier' }).max(60),
    /** Message facultatif dans le fil du groupe, relu par le coach avant l’envoi (D-049). */
    announce: z.string().trim().min(1, { message: 'Message vide' }).max(1000, { message: '1000 caractères au plus' }).nullish().transform((v) => v ?? null),
  })
  .strict();

/** Texte proposé pour annoncer une séance de groupe : sans détail individuel, les adaptations restant privées. */
export function groupAnnouncement(title: string, dateLabel: string): string {
  return `📅 Nouvelle séance de groupe : « ${title} », ${dateLabel}. Elle t’attend dans ton Programme.`;
}

/** Modifier la base commune (D-046) : répercutée sur les séances encore identiques à l’ancienne base. */
export const updateGroupBaseSchema = z
  .object({ expectedRevision: z.number().int().min(1), workout: libraryWorkoutSchema })
  .strict();

/** JSON à clés triées : deux contenus égaux donnent le même texte, quel que soit l’ordre des clés. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/**
 * La séance d’un élève suit-elle encore la base ? Même sport, titre, consignes, blocs et date.
 * Toute adaptation (contenu ou date) la sort de la base : une modification de la base ne l’écrase jamais.
 */
export function followsBase(
  base: { sport: string; title: string; instructions?: string | null; intervals?: unknown },
  rev: { sport: string; title: string; instructions: string | null; intervals: unknown; localDate: string },
  groupDate: string,
): boolean {
  return rev.sport === base.sport && rev.title === base.title && (rev.instructions ?? '') === (base.instructions ?? '')
    && rev.localDate === groupDate && canonical(rev.intervals ?? []) === canonical(base.intervals ?? []);
}

export type GroupSessionRowState = 'draft' | 'adapted' | 'published' | 'changed';
export const GROUP_ROW_LABELS: Record<GroupSessionRowState, string> = {
  draft: 'Brouillon', adapted: 'Adaptée, pas publiée', published: 'Publiée', changed: 'Modifiée depuis la publication',
};
/** État d’une ligne : adaptée = brouillon qui ne suit plus la base commune. */
export function groupRowState(working: number, published: number | null, base = working === 1): GroupSessionRowState {
  if (published === null) return base ? 'draft' : 'adapted';
  return published === working ? 'published' : 'changed';
}

// ---------- Semaines types (CE-B-02, D-051) ----------

/** D-083 : une semaine type peut couvrir plusieurs semaines (bloc ou programme type) ; D-250 : jusqu’à 52. */
export const WEEK_TEMPLATE_MAX_WEEKS = 52;
/** Une séance d’une semaine type : jour depuis le premier lundi (0 = lundi de la semaine 1 … 363) et contenu, sans élève ni date. */
export const weekDaySchema = z.object({ offset: z.number().int().min(0).max(WEEK_TEMPLATE_MAX_WEEKS * 7 - 1), workout: libraryWorkoutSchema }).strict();
export type WeekDay = z.output<typeof weekDaySchema>;
/** `weeks` absent = une semaine (semaines types d’avant D-083). */
export interface WeekTemplatePayload { days: WeekDay[]; weeks?: number; /** D-091 : consignes générales (programme importé). */ notes?: string | null }
/** Nombre de semaines couvertes : celui enregistré, sinon d’après les jours. */
export function templateWeeks(p: WeekTemplatePayload): number {
  return Math.max(p.weeks ?? 1, ...p.days.map((d) => Math.floor(d.offset / 7) + 1));
}
/** « Lun », ou « S2 · Lun » pour un bloc de plusieurs semaines. */
export function templateDayLabel(offset: number, multi: boolean): string {
  const day = WEEKDAY_SHORT[offset % 7]!;
  return multi ? `S${Math.floor(offset / 7) + 1} · ${day}` : day;
}

const monday = z.string().refine(isLocalDate, { message: 'Date invalide' });
const weekTitle = z.string().trim().min(1, { message: 'Donne un nom à la semaine type' }).max(120, { message: '120 caractères au plus' });

/** Enregistrer la semaine d’un élève comme semaine type (version de travail de chaque séance non annulée). */
export const weekFromAthleteSchema = z.object({
  athleteId: uuid, monday, title: weekTitle,
  weeks: z.number().int().min(1).max(WEEK_TEMPLATE_MAX_WEEKS, { message: `${WEEK_TEMPLATE_MAX_WEEKS} semaines au plus` }).default(1),
}).strict();
/** Appliquer une semaine type à un élève : un brouillon par séance, rien de publié. */
export const applyWeekSchema = z.object({ athleteId: uuid, monday }).strict();
/** Copier une semaine d’un élève sur une autre : un brouillon par séance, rien de publié (décision 2026-12-08-audit-interface). */
export const copyWeekSchema = z.object({ from: monday, to: monday }).strict();
/** Renommer ou archiver une semaine type. */
export const updateWeekTemplateSchema = z
  .object({ expectedRevision: z.number().int().min(1), title: weekTitle.optional(), archive: z.boolean().optional() })
  .strict();

export const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;

// ---------- Blocs réutilisables (D-074) ----------

/** Un bloc de la bibliothèque : une partie de séance (échauffement type, série type…), insérable dans n’importe quelle séance. */
export const createBlockTemplateSchema = z.object({
  title: z.string().trim().min(1, { message: 'Donne un nom au bloc' }).max(80, { message: '80 caractères au plus' }),
  /** null : utilisable dans tous les sports. */
  sport: z.enum(SPORTS).nullish().transform((v) => v ?? null),
  blocks: structureSchema.refine((b) => b.length >= 1, { message: 'Choisis au moins un bloc' }),
}).strict();
export type BlockTemplatePayload = z.output<typeof createBlockTemplateSchema>;

