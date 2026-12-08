import { z } from 'zod';
import { isLocalDate } from './dates';
import { SPORTS } from './workout';
import type { Sport } from './sports';

// Profil sportif déclaré par l’athlète (D-021). Aucune donnée de santé.

export const LEVELS = ['beginner', 'intermediate', 'advanced', 'competitive'] as const;
export const EXPERIENCES = ['lt1', '1to3', '3to5', 'gt5'] as const;
export const WEEKLY_SESSIONS = ['0to1', '2to3', '4to5', '6plus'] as const;
export const WEEKLY_HOURS = ['lt2', '2to4', '4to6', '6to10', 'gt10'] as const;

export type Level = (typeof LEVELS)[number];
export type Experience = (typeof EXPERIENCES)[number];
export type WeeklySessions = (typeof WEEKLY_SESSIONS)[number];
export type WeeklyHours = (typeof WEEKLY_HOURS)[number];

export const LEVEL_LABELS: Record<Level, { label: string; hint: string }> = {
  beginner: { label: 'Je débute', hint: 'Je commence ou je reprends après une longue pause.' },
  intermediate: { label: 'Intermédiaire', hint: 'Je m’entraîne régulièrement sans viser de chrono.' },
  advanced: { label: 'Confirmé·e', hint: 'Je suis un plan et je connais mes allures ou zones.' },
  competitive: { label: 'Compétiteur·rice', hint: 'Je prépare des compétitions avec des objectifs de résultat.' },
};
export const EXPERIENCE_LABELS: Record<Experience, string> = { lt1: 'Moins d’un an', '1to3': '1 à 3 ans', '3to5': '3 à 5 ans', gt5: 'Plus de 5 ans' };
export const WEEKLY_SESSIONS_LABELS: Record<WeeklySessions, string> = { '0to1': '0 ou 1', '2to3': '2 ou 3', '4to5': '4 ou 5', '6plus': '6 ou plus' };
export const WEEKLY_HOURS_LABELS: Record<WeeklyHours, string> = { lt2: 'Moins de 2 h', '2to4': '2 à 4 h', '4to6': '4 à 6 h', '6to10': '6 à 10 h', gt10: 'Plus de 10 h' };
export const DAY_LABELS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'] as const; // index + 1 = jour ISO

const optionalText = (max: number) =>
  z
    .string()
    .max(max, { message: `${max} caractères au plus` })
    .nullish()
    .transform((v) => {
      const t = v?.trim() ?? '';
      return t === '' ? null : t;
    });

// ---------- Bilan (CE-B-04, CE-B-05, D-054), inspiré du questionnaire de Foulée ----------
// Une question par écran, questions conditionnelles, pratique réelle des 4 dernières semaines. Aucune donnée de santé.

export const PRACTICE_STATUSES = ['regular', 'resumed', 'stopped', 'beginner'] as const;
export const BREAK_LENGTHS = ['lt1m', '1to3m', '3to6m', '6to12m', '1to3y', 'gt3y'] as const;
export const RESUMED_SINCE = ['lt1m', '1to3m', 'gt3m'] as const;
export const LONGEST_RECENT = ['lt20', '20to30', '30to45', '45to60', '60to90', '90to120', 'gt120'] as const;
export type PracticeStatus = (typeof PRACTICE_STATUSES)[number];
export type BreakLength = (typeof BREAK_LENGTHS)[number];
export type ResumedSince = (typeof RESUMED_SINCE)[number];
export type LongestRecent = (typeof LONGEST_RECENT)[number];

export const PRACTICE_STATUS_LABELS: Record<PracticeStatus, string> = {
  regular: 'Je pratique régulièrement, sans coupure depuis au moins 3 mois',
  resumed: 'J’ai repris après un arrêt',
  stopped: 'J’ai arrêté, et je n’ai pas encore repris',
  beginner: 'Je débute : je n’ai jamais pratiqué régulièrement',
};
export const BREAK_LENGTH_LABELS: Record<BreakLength, string> = {
  lt1m: 'Moins d’1 mois', '1to3m': '1 à 3 mois', '3to6m': '3 à 6 mois', '6to12m': '6 mois à 1 an', '1to3y': '1 à 3 ans', gt3y: 'Plus de 3 ans',
};
export const RESUMED_SINCE_LABELS: Record<ResumedSince, string> = { lt1m: 'Depuis moins d’1 mois', '1to3m': 'Depuis 1 à 3 mois', gt3m: 'Depuis plus de 3 mois' };
export const LONGEST_RECENT_LABELS: Record<LongestRecent, string> = {
  lt20: 'Moins de 20 minutes', '20to30': '20 à 30 minutes', '30to45': '30 à 45 minutes', '45to60': '45 minutes à 1 h',
  '60to90': '1 h à 1 h 30', '90to120': '1 h 30 à 2 h', gt120: 'Plus de 2 h',
};

const optEnum = <T extends readonly [string, ...string[]]>(v: T) => z.enum(v).nullish().transform((x) => x ?? null);

// ---------- Temps, matériel et préférences (D-066) ----------

/** Matériel et accès utiles pour construire les séances. Aucun capteur de fréquence cardiaque (décision santé en attente). */
export const EQUIPMENT = ['gps_watch', 'power_meter', 'home_trainer', 'road_bike', 'offroad_bike', 'treadmill', 'track', 'pool', 'open_water', 'gym', 'bodyweight', 'dumbbells', 'kettlebell', 'bands', 'pullup_bar', 'bench', 'mat'] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  gps_watch: 'Montre GPS', power_meter: 'Capteur de puissance', home_trainer: 'Home trainer', road_bike: 'Vélo de route', offroad_bike: 'VTT ou gravel',
  treadmill: 'Tapis de course', track: 'Accès à une piste d’athlétisme', pool: 'Accès à une piscine', open_water: 'Eau libre (lac, mer)', gym: 'Salle de renforcement',
  // D-096 : matériel de musculation à la maison.
  bodyweight: 'Rien : poids du corps', dumbbells: 'Haltères', kettlebell: 'Kettlebell', bands: 'Élastiques', pullup_bar: 'Barre de traction', bench: 'Banc', mat: 'Tapis de sol',
};
const BY_SPORT: Record<Sport, Equipment[]> = {
  running: ['gps_watch', 'treadmill', 'track', 'gym'],
  trail: ['gps_watch', 'treadmill', 'track', 'gym'],
  cycling: ['gps_watch', 'power_meter', 'home_trainer', 'road_bike', 'offroad_bike', 'gym'],
  swimming: ['pool', 'open_water', 'gps_watch', 'gym'],
  triathlon: [...EQUIPMENT],
  duathlon: ['gps_watch', 'power_meter', 'home_trainer', 'road_bike', 'offroad_bike', 'treadmill', 'track', 'gym'],
  strength: ['bodyweight', 'dumbbells', 'kettlebell', 'bands', 'pullup_bar', 'bench', 'mat'],
  fitness: ['bodyweight', 'dumbbells', 'kettlebell', 'bands', 'mat', 'gym'],
  hyrox: ['gym', 'treadmill', 'kettlebell', 'dumbbells', 'bodyweight', 'mat'],
  crossfit: ['gym', 'kettlebell', 'dumbbells', 'pullup_bar', 'bands', 'bodyweight', 'mat'],
};
/** Matériel proposé pour un sport. */
export const equipmentFor = (sport: Sport | null | undefined): Equipment[] => (sport ? BY_SPORT[sport] : [...EQUIPMENT]);

export const PREFERRED_TIMES = ['morning', 'noon', 'afternoon', 'evening', 'variable'] as const;
export type PreferredTime = (typeof PREFERRED_TIMES)[number];
export const PREFERRED_TIME_LABELS: Record<PreferredTime, string> = { morning: 'Le matin', noon: 'Le midi', afternoon: 'L’après-midi', evening: 'Le soir', variable: 'Ça dépend' };

/** Temps disponible pour une séance un jour de semaine (lundi à vendredi). */
export const WEEKDAY_MINUTES = ['lt45', '45to60', '60to90', 'gt90'] as const;
export type WeekdayMinutes = (typeof WEEKDAY_MINUTES)[number];
export const WEEKDAY_MINUTES_LABELS: Record<WeekdayMinutes, string> = { lt45: 'Moins de 45 min', '45to60': '45 min à 1 h', '60to90': '1 h à 1 h 30', gt90: 'Plus d’1 h 30' };
/** Plafond en minutes, pour signaler une séance trop longue en semaine (null : pas de plafond). */
export const WEEKDAY_MINUTES_CAP: Record<WeekdayMinutes, number | null> = { lt45: 45, '45to60': 60, '60to90': 90, gt90: null };

/** PUT /workspaces/{wid}/athlete-profile. Propriétés inconnues refusées (pas de champ santé caché). */
/** D-110 : où l’élève fait sa musculation (plusieurs choix) ; le matériel n’est demandé que pour la maison. */
export const TRAINING_PLACES = ['gym', 'home', 'outdoor'] as const;
export type TrainingPlace = (typeof TRAINING_PLACES)[number];
export const TRAINING_PLACE_LABELS: Record<TrainingPlace, string> = {
  gym: 'En salle de sport', home: 'À la maison', outdoor: 'En extérieur (street workout, parc)',
};
export const TRAINING_PLACE_HINTS: Record<TrainingPlace, string> = {
  gym: 'Machines, barres et poids libres : tout est sur place.', home: 'Tu choisis ensuite ton matériel.', outdoor: 'Barres de traction, barres parallèles, poids du corps.',
};
/** Matériel de musculation à la maison (demandé seulement si « à la maison »). */
export const HOME_EQUIPMENT: readonly Equipment[] = ['bodyweight', 'dumbbells', 'kettlebell', 'bands', 'pullup_bar', 'bench', 'mat'];

/** D-108 : ce que l’élève veut travailler en musculation (plusieurs choix). Aucun objectif de poids (données de santé exclues, D-084). */
export const STRENGTH_FOCUS = ['general', 'strength', 'muscle', 'sport_prep', 'mobility', 'fitness'] as const;
export type StrengthFocus = (typeof STRENGTH_FOCUS)[number];
export const STRENGTH_FOCUS_LABELS: Record<StrengthFocus, string> = {
  general: 'Me renforcer de manière générale', strength: 'Gagner en force', muscle: 'Prendre du muscle',
  sport_prep: 'Me préparer pour un autre sport', mobility: 'Mobilité et posture', fitness: 'Forme et endurance musculaire',
};
/** D-108 : repères de niveau propres à la musculation. */
export const STRENGTH_LEVEL_HINTS: Record<Level, string> = {
  beginner: 'Je découvre la musculation ou je reprends après une longue pause.',
  intermediate: 'Je m’entraîne régulièrement, je connais les mouvements de base.',
  advanced: 'Je suis un programme et je connais mes charges.',
  competitive: 'Je prépare une compétition ou je vise des charges précises.',
};

/**
 * D-244 · Objectif guidé : général (une intention, sans date) ou précis et daté (une course ou une échéance, une date,
 * un chrono visé facultatif). Les précisions restent en texte libre (`mainGoal`). Aucun chiffre de poids ni de santé.
 */
export const GOAL_KINDS = ['general', 'dated'] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export const GOAL_KIND_LABELS: Record<GoalKind, string> = { general: 'Un objectif général', dated: 'Un objectif précis et daté' };
export const GOAL_KIND_HINTS: Record<GoalKind, string> = {
  general: 'Me remettre en forme, perdre du poids, m’entraîner régulièrement…',
  dated: 'Une course ou une échéance, à une date, avec un chrono si tu en vises un.',
};
export const GOAL_GENERALS = ['fitness', 'weight', 'regular', 'comeback', 'progress', 'other'] as const;
export type GoalGeneral = (typeof GOAL_GENERALS)[number];
export const GOAL_GENERAL_LABELS: Record<GoalGeneral, string> = {
  fitness: 'Me remettre en forme', weight: 'Perdre du poids', regular: 'M’entraîner régulièrement', comeback: 'Reprendre après une pause',
  progress: 'Progresser, être plus performant', other: 'Autre',
};
/** D-262 : épreuves propres à chaque sport (vélo, natation, triathlon, duathlon) en plus des distances de course. */
export const GOAL_DISTANCES = [
  '5k', '10k', 'half', 'marathon', 'trail', 'cyclo', 'tt', 'swim_short', 'swim_open', 'tri_s', 'tri_m', 'tri_l', 'tri_xl', 'du_s', 'du_m',
  'hyrox_open', 'hyrox_pro', 'hyrox_doubles', 'hyrox_relay', 'cf_open', 'cf_local', 'other',
] as const;
export type GoalDistance = (typeof GOAL_DISTANCES)[number];
export const GOAL_DISTANCE_LABELS: Record<GoalDistance, string> = {
  '5k': '5 km', '10k': '10 km', half: 'Semi-marathon', marathon: 'Marathon', trail: 'Trail',
  cyclo: 'Cyclosportive ou longue sortie', tt: 'Contre-la-montre', swim_short: '1 500 m ou moins', swim_open: 'Eau libre, traversée',
  tri_s: 'Triathlon S (sprint)', tri_m: 'Triathlon M (olympique)', tri_l: 'Triathlon L (70.3)', tri_xl: 'Triathlon XL (Ironman)',
  du_s: 'Duathlon S', du_m: 'Duathlon M',
  hyrox_open: 'Hyrox Open', hyrox_pro: 'Hyrox Pro', hyrox_doubles: 'Hyrox Doubles', hyrox_relay: 'Hyrox Relais',
  cf_open: 'CrossFit Open', cf_local: 'Compétition locale', other: 'Autre distance',
};
const GOAL_DISTANCES_BY_SPORT: Record<Sport, readonly GoalDistance[]> = {
  running: ['5k', '10k', 'half', 'marathon', 'other'], trail: ['trail', '10k', 'half', 'other'], cycling: ['cyclo', 'tt', 'other'],
  swimming: ['swim_short', 'swim_open', 'other'], triathlon: ['tri_s', 'tri_m', 'tri_l', 'tri_xl', 'other'], duathlon: ['du_s', 'du_m', 'other'],
  strength: ['other'], fitness: ['other'], hyrox: ['hyrox_open', 'hyrox_pro', 'hyrox_doubles', 'hyrox_relay', 'other'], crossfit: ['cf_open', 'cf_local', 'other'],
};
/** Épreuves proposées pour un sport ; une réponse déjà donnée reste proposée. Sans sport : celles de la course. */
export function goalDistancesFor(sport: Sport | null | undefined, current?: GoalDistance | null): GoalDistance[] {
  const list = [...GOAL_DISTANCES_BY_SPORT[sport ?? 'running']];
  return current && !list.includes(current) ? [current, ...list] : list;
}

/**
 * D-262 · Bilan plus complet (questionnaire de Foulée, adapté à chaque sport). Volume des 4 dernières semaines, repère
 * récent (chrono en course, FTP en vélo, 400 m en natation), investissement, temps du week-end, goût pour le fractionné.
 */
export const RECENT_HOURS = ['lt1', '1to2', '2to4', '4to6', '6to10', 'gt10'] as const;
export type RecentHours = (typeof RECENT_HOURS)[number];
export const RECENT_HOURS_LABELS: Record<RecentHours, string> = {
  lt1: 'Moins d’1 h', '1to2': '1 à 2 h', '2to4': '2 à 4 h', '4to6': '4 à 6 h', '6to10': '6 à 10 h', gt10: 'Plus de 10 h',
};
/** Minutes par semaine retenues pour chaque tranche (milieu de tranche, prudent aux extrêmes). */
export const RECENT_HOURS_MIN: Record<RecentHours, number> = { lt1: 40, '1to2': 90, '2to4': 180, '4to6': 300, '6to10': 450, gt10: 660 };

export const REF_RUN_DISTANCES = ['5k', '10k', 'half', 'marathon', 'test6'] as const;
export type RefRunDistance = (typeof REF_RUN_DISTANCES)[number];
export const REF_RUN_DISTANCE_LABELS: Record<RefRunDistance, string> = { '5k': '5 km', '10k': '10 km', half: 'Semi-marathon', marathon: 'Marathon', test6: 'Test de 6 minutes' };
export const REF_RUN_METERS: Record<Exclude<RefRunDistance, 'test6'>, number> = { '5k': 5000, '10k': 10000, half: 21097, marathon: 42195 };
export const REF_AGES = ['lt3m', '3to12m', 'gt1y'] as const;
export type RefAge = (typeof REF_AGES)[number];
export const REF_AGE_LABELS: Record<RefAge, string> = { lt3m: 'Moins de 3 mois', '3to12m': '3 à 12 mois', gt1y: 'Plus d’un an' };
/** Repères demandés selon le sport principal : course, vélo, natation. */
export type RefKind = 'run' | 'bike' | 'swim';
const REF_KINDS: Record<Sport, RefKind[]> = {
  running: ['run'], trail: ['run'], cycling: ['bike'], swimming: ['swim'], triathlon: ['swim', 'bike', 'run'], duathlon: ['run', 'bike'], strength: [],
  fitness: [], hyrox: [], crossfit: [],
};
export const refKindsFor = (sport: Sport | null | undefined): RefKind[] => (sport ? REF_KINDS[sport] : []);

export const COMMITMENTS = ['relaxed', 'serious', 'all_in'] as const;
export type Commitment = (typeof COMMITMENTS)[number];
export const COMMITMENT_LABELS: Record<Commitment, string> = { relaxed: 'Tranquille', serious: 'Sérieux', all_in: 'À fond' };
export const COMMITMENT_HINTS: Record<Commitment, string> = {
  relaxed: 'M’entraîner avec plaisir, sans pression.', serious: 'Progresser avec régularité.', all_in: 'Tout donner pour mon objectif.',
};
export const WEEKEND_MINUTES = ['lt60', '60to90', '90to120', '120to180', 'gt180'] as const;
export type WeekendMinutes = (typeof WEEKEND_MINUTES)[number];
export const WEEKEND_MINUTES_LABELS: Record<WeekendMinutes, string> = {
  lt60: 'Moins d’1 h', '60to90': '1 h à 1 h 30', '90to120': '1 h 30 à 2 h', '120to180': '2 à 3 h', gt180: 'Plus de 3 h',
};
/** Plafond de la séance la plus longue (null : pas de plafond). */
export const WEEKEND_MINUTES_CAP: Record<WeekendMinutes, number | null> = { lt60: 60, '60to90': 90, '90to120': 120, '120to180': 180, gt180: null };
export const INTERVALS_TASTES = ['like', 'ok', 'dislike'] as const;
export type IntervalsTaste = (typeof INTERVALS_TASTES)[number];
export const INTERVALS_TASTE_LABELS: Record<IntervalsTaste, string> = { like: 'J’aime', ok: 'Ça me va', dislike: 'Plutôt pas' };

/** Temps écrit « 6:40 », « 6'40 » ou « 6 min 40 » (minutes et secondes, pour le 400 m nagé) ; null si illisible. */
export function parseMinSec(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, '').replace(/[’′]/g, "'");
  const m = t.match(/^(\d{1,2})(?::|'|min)(\d{2})(?:s|")?$/);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  return null;
}

/**
 * Chrono visé écrit comme on le dit : « 3h20 », « 3:20:00 », « 45' », « 45 min », « 45:30 ». Deux nombres « a:b » :
 * heures et minutes si a < 10 (« 3:20 »), sinon minutes et secondes (« 45:30 ») ; aucune course visée ne dure moins de 10 minutes.
 */
export function parseChrono(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, '').replace(/[’′]/g, "'").replace(/″/g, '"');
  if (!t) return null;
  let m = t.match(/^(\d{1,2})h(?:(\d{1,2})(?:'|m|min)?(?:(\d{1,2})(?:"|s)?)?)?$/);
  if (m) return Number(m[1]) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  m = t.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  m = t.match(/^(\d{1,3}):(\d{2})$/);
  if (m) return Number(m[1]) < 10 ? Number(m[1]) * 3600 + Number(m[2]) * 60 : Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d{1,3})(?:'|m|min)(?:(\d{1,2})(?:"|s)?)?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  return null;
}

/** « 3 h 20 », « 45 min », « 45 min 30 s ». */
export function formatChrono(seconds: number): string {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  if (h) return `${h} h ${String(m).padStart(2, '0')}${s ? ` min ${s} s` : ''}`;
  return `${m} min${s ? ` ${s} s` : ''}`;
}

export const athleteProfileSchema = z
  .object({
    practiceStatus: optEnum(PRACTICE_STATUSES),
    breakLength: optEnum(BREAK_LENGTHS),
    resumedSince: optEnum(RESUMED_SINCE),
    longestRecent: optEnum(LONGEST_RECENT),
    sport: z.enum(SPORTS, { message: 'Choisir un sport' }),
    /** D-108 : autres sports pratiqués avec le coach (le principal est `sport`). */
    otherSports: z.array(z.enum(SPORTS)).max(SPORTS.length).default([]).transform((a) => [...new Set(a)]),
    strengthFocus: z.array(z.enum(STRENGTH_FOCUS)).max(STRENGTH_FOCUS.length).default([]).transform((a) => [...new Set(a)]),
    trainingPlaces: z.array(z.enum(TRAINING_PLACES)).max(TRAINING_PLACES.length).default([]).transform((a) => [...new Set(a)]),
    level: z.enum(LEVELS, { message: 'Choisir un niveau' }),
    experience: z.enum(EXPERIENCES, { message: 'Choisir une ancienneté' }),
    weeklySessions: z.enum(WEEKLY_SESSIONS, { message: 'Choisir un nombre de séances' }),
    weeklyHours: z.enum(WEEKLY_HOURS).nullish().transform((v) => v ?? null),
    availableDays: z
      .array(z.number().int().min(1).max(7))
      .max(7)
      .default([])
      .transform((days) => [...new Set(days)].sort()),
    mainGoal: optionalText(300),
    goalKind: optEnum(GOAL_KINDS),
    goalGeneral: optEnum(GOAL_GENERALS),
    goalDistance: optEnum(GOAL_DISTANCES),
    goalTargetSeconds: z.number().int().min(600, { message: 'Chrono trop court' }).max(172_800, { message: 'Chrono trop long' }).nullish().transform((v) => v ?? null),
    nextEventName: optionalText(120),
    nextEventDate: z
      .string()
      .refine(isLocalDate, { message: 'Date invalide' })
      .nullish()
      .transform((v) => v ?? null),
    /** D-066 : temps disponible en semaine, moment préféré, jour préféré pour la séance longue, matériel, contraintes utiles. */
    weekdayMinutes: optEnum(WEEKDAY_MINUTES),
    preferredTime: optEnum(PREFERRED_TIMES),
    longDay: z.number().int().min(1).max(7).nullish().transform((v) => v ?? null),
    equipment: z.array(z.enum(EQUIPMENT)).max(EQUIPMENT.length).default([]).transform((e) => [...new Set(e)].sort()),
    practicalConstraints: optionalText(300),
    /** D-262 : volume récent, repère récent par sport, investissement, temps du week-end, goût pour le fractionné. */
    recentHours: optEnum(RECENT_HOURS),
    refRunDistance: optEnum(REF_RUN_DISTANCES),
    refRunSeconds: z.number().int().min(600, { message: 'Chrono trop court' }).max(36_000, { message: 'Chrono trop long' }).nullish().transform((v) => v ?? null),
    refRunTestM: z.number().int().min(800, { message: 'Entre 800 et 2 600 m' }).max(2600, { message: 'Entre 800 et 2 600 m' }).nullish().transform((v) => v ?? null),
    refFtpW: z.number().int().min(50, { message: 'FTP : entre 50 et 600 W' }).max(600, { message: 'FTP : entre 50 et 600 W' }).nullish().transform((v) => v ?? null),
    refSwim400S: z.number().int().min(180, { message: 'Entre 3 et 20 minutes' }).max(1200, { message: 'Entre 3 et 20 minutes' }).nullish().transform((v) => v ?? null),
    refAge: optEnum(REF_AGES),
    commitment: optEnum(COMMITMENTS),
    weekendMinutes: optEnum(WEEKEND_MINUTES),
    intervalsTaste: optEnum(INTERVALS_TASTES),
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.practiceStatus === 'resumed' || v.practiceStatus === 'stopped') && !v.breakLength) {
      ctx.addIssue({ code: 'custom', path: ['breakLength'], message: 'Indique la durée de l’arrêt' });
    }
    if (v.practiceStatus === 'resumed' && !v.resumedSince) ctx.addIssue({ code: 'custom', path: ['resumedSince'], message: 'Indique depuis quand tu as repris' });
    if (v.goalKind === 'general' && !v.goalGeneral) ctx.addIssue({ code: 'custom', path: ['goalGeneral'], message: 'Choisis ton objectif' });
    if (v.goalKind === 'dated' && !v.nextEventDate) ctx.addIssue({ code: 'custom', path: ['nextEventDate'], message: 'Indique la date' });
  })
  // D-244 : seules les réponses du type d’objectif choisi sont gardées.
  .transform((v) => (v.goalKind === 'general'
    ? { ...v, goalDistance: null, goalTargetSeconds: null, nextEventName: null, nextEventDate: null }
    : v.goalKind === 'dated' ? { ...v, goalGeneral: null } : v))
  // D-262 : un chrono va avec une course, une distance avec le test de 6 minutes ; sans repère, pas d’ancienneté.
  .transform((v) => {
    const run = v.refRunDistance;
    const out = { ...v, refRunSeconds: run && run !== 'test6' ? v.refRunSeconds : null, refRunTestM: run === 'test6' ? v.refRunTestM : null };
    const any = (out.refRunSeconds ?? out.refRunTestM ?? out.refFtpW ?? out.refSwim400S) !== null;
    return { ...out, refRunDistance: out.refRunSeconds !== null || out.refRunTestM !== null ? run : null, refAge: any ? v.refAge : null };
  });

export type AthleteProfileInput = z.output<typeof athleteProfileSchema>;

