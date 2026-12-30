import { z } from 'zod';
import {
  formatChrono, GOAL_DISTANCE_LABELS, GOAL_DISTANCES, RECENT_HOURS, RECENT_HOURS_LABELS, WEEKLY_SESSIONS_LABELS,
  type GoalDistance, type RecentHours, type WeeklySessions,
} from './athlete-profile';
import type { BilanAnswers, BilanSource } from './bilan';
import { formatLongDate, isLocalDate, type LocalDate } from './dates';
import { distanceFromTitle } from './feasibility';
import { isStrength, type Sport } from './sports';

/**
 * Bilan approfondi, « Pour aller plus loin » (décision 2026-12-30-bilan-approfondi). Il s’ouvre après l’essentiel et reste
 * facultatif, question par question : le parcours (courses, plus grosse période, sports d’avant, encadrement), l’objectif
 * (pourquoi, première fois ou non, autres courses, confiance) et le quotidien (âge, volume, séances souhaitées, côtes, ce
 * qui fait tenir ou décrocher). Aucune question de santé (D-084). Les textes libres ne vont jamais à l’IA.
 */

export const AGE_BANDS = ['lt18', '18to29', '30to39', '40to49', '50to59', '60plus'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];
export const AGE_BAND_LABELS: Record<AgeBand, string> = {
  lt18: 'Moins de 18 ans', '18to29': '18 à 29 ans', '30to39': '30 à 39 ans', '40to49': '40 à 49 ans', '50to59': '50 à 59 ans', '60plus': '60 ans et plus',
};
/** 50 ans et plus : hausse plus douce et une semaine allégée sur trois (méthodologie de Foulée, annexe H). */
export const isFiftyPlus = (b: AgeBand | null | undefined) => b === '50to59' || b === '60plus';

export const PEAK_WHENS = ['now', 'lt1y', '1to3y', '3to10y', 'gt10y'] as const;
export type PeakWhen = (typeof PEAK_WHENS)[number];
export const PEAK_WHEN_LABELS: Record<PeakWhen, string> = {
  now: 'En ce moment', lt1y: 'Il y a moins d’un an', '1to3y': 'Il y a 1 à 3 ans', '3to10y': 'Il y a 3 à 10 ans', gt10y: 'Il y a plus de 10 ans',
};
export const PEAK_LENGTHS = ['weeks', '1to3m', 'gt3m'] as const;
export type PeakLength = (typeof PEAK_LENGTHS)[number];
export const PEAK_LENGTH_LABELS: Record<PeakLength, string> = { weeks: 'Quelques semaines', '1to3m': '1 à 3 mois', gt3m: 'Plus de 3 mois' };

export const PAST_SPORTS = ['running', 'cycling', 'swimming', 'team', 'racket', 'combat', 'dance_gym', 'strength', 'outdoor', 'other'] as const;
export type PastSport = (typeof PAST_SPORTS)[number];
export const PAST_SPORT_LABELS: Record<PastSport, string> = {
  running: 'Course ou athlétisme', cycling: 'Vélo', swimming: 'Natation', team: 'Sport collectif', racket: 'Tennis, badminton, padel', combat: 'Sport de combat',
  dance_gym: 'Danse ou gymnastique', strength: 'Musculation', outdoor: 'Randonnée, escalade, ski', other: 'Autre',
};
export const PAST_YEARS = ['lt2', '2to5', '5to10', 'gt10'] as const;
export type PastYears = (typeof PAST_YEARS)[number];
export const PAST_YEARS_LABELS: Record<PastYears, string> = { lt2: 'Moins de 2 ans', '2to5': '2 à 5 ans', '5to10': '5 à 10 ans', gt10: 'Plus de 10 ans' };

export const COACHINGS = ['never', 'plan', 'club', 'coach'] as const;
export type Coaching = (typeof COACHINGS)[number];
export const COACHING_LABELS: Record<Coaching, string> = {
  never: 'Non, c’est la première fois', plan: 'Oui, un plan trouvé (application, livre, internet)', club: 'Oui, en club ou en groupe', coach: 'Oui, avec un coach',
};
/** Même information, dans une phrase de fiche. */
export const COACHING_SHORT: Record<Coaching, string> = { never: 'Jamais', plan: 'Un plan trouvé seul', club: 'En club ou en groupe', coach: 'Avec un coach' };

/** Raisons d’un arrêt. Jamais de santé : « autre raison » se dit de vive voix. */
export const BREAK_REASONS = ['time', 'motivation', 'family', 'work', 'plan', 'alone', 'season', 'other'] as const;
export type BreakReason = (typeof BREAK_REASONS)[number];
export const BREAK_REASON_LABELS: Record<BreakReason, string> = {
  time: 'Manque de temps', motivation: 'Plus l’envie', family: 'Vie de famille', work: 'Travail ou études', plan: 'Entraînement mal adapté', alone: 'Seul·e, sans cadre',
  season: 'Coupure après un objectif', other: 'Autre raison, à voir de vive voix',
};

export const AMBITIONS = ['finish', 'enjoy', 'time', 'rank'] as const;
export type Ambition = (typeof AMBITIONS)[number];
export const AMBITION_LABELS: Record<Ambition, string> = { finish: 'Aller au bout', enjoy: 'Prendre du plaisir', time: 'Battre un chrono', rank: 'Viser une place' };

export const GOAL_DONES = ['never', 'once', 'several'] as const;
export type GoalDone = (typeof GOAL_DONES)[number];
export const GOAL_DONE_LABELS: Record<GoalDone, string> = { never: 'Jamais', once: 'Une fois', several: 'Plusieurs fois' };

export const RACE_PRIORITIES = ['main', 'prep'] as const;
export type RacePriority = (typeof RACE_PRIORITIES)[number];
export const RACE_PRIORITY_LABELS: Record<RacePriority, string> = { main: 'Aussi importante', prep: 'De préparation' };

export const HILLS = ['near', 'travel', 'flat'] as const;
export type Hills = (typeof HILLS)[number];
export const HILLS_LABELS: Record<Hills, string> = { near: 'Oui, tout près', travel: 'Oui, en me déplaçant', flat: 'Non, c’est plat' };
export const HILLS_SHORT: Record<Hills, string> = { near: 'Tout près', travel: 'En se déplaçant', flat: 'Aucune, c’est plat' };

export const DRIVES = ['progress', 'deadline', 'group', 'structure', 'pleasure', 'feedback'] as const;
export type Drive = (typeof DRIVES)[number];
export const DRIVE_LABELS: Record<Drive, string> = {
  progress: 'Voir mes progrès', deadline: 'Une échéance', group: 'M’entraîner avec d’autres', structure: 'Un cadre précis', pleasure: 'Le plaisir, le grand air', feedback: 'Les retours du coach',
};
export const DRIVE_SHORT: Record<Drive, string> = {
  progress: 'voir ses progrès', deadline: 'une échéance', group: 's’entraîner avec d’autres', structure: 'un cadre précis', pleasure: 'le plaisir, le grand air', feedback: 'les retours du coach',
};
export const OBSTACLES = ['time', 'busy', 'alone', 'weather', 'boredom', 'no_progress', 'too_hard'] as const;
export type Obstacle = (typeof OBSTACLES)[number];
export const OBSTACLE_LABELS: Record<Obstacle, string> = {
  time: 'Le manque de temps', busy: 'Les imprévus', alone: 'M’entraîner seul·e', weather: 'La météo, la nuit', boredom: 'La routine', no_progress: 'Ne pas voir de progrès', too_hard: 'Un programme trop dur',
};
export const OBSTACLE_SHORT: Record<Obstacle, string> = {
  time: 'le manque de temps', busy: 'les imprévus', alone: 's’entraîner sans compagnie', weather: 'la météo, la nuit', boredom: 'la routine', no_progress: 'ne pas voir de progrès', too_hard: 'un programme trop dur',
};
export const COACH_STYLES = ['direct', 'support', 'explain', 'space'] as const;
export type CoachStyle = (typeof COACH_STYLES)[number];
export const COACH_STYLE_LABELS: Record<CoachStyle, string> = { direct: 'Va droit au but', support: 'Encourage-moi', explain: 'Explique-moi le pourquoi', space: 'Laisse-moi de l’air' };
export const COACH_STYLE_SHORT: Record<CoachStyle, string> = { direct: 'Droit au but', support: 'Des encouragements', explain: 'Le pourquoi des séances', space: 'De l’autonomie' };

export const BACKGROUND_RACES_MAX = 5;
export const FIRST_RACE_YEAR = 1950;

export interface PastRace { event: GoalDistance; year: number; seconds: number | null; name: string | null; km: number | null; climbM: number | null }
export interface OtherRace { name: string; date: LocalDate; event: GoalDistance | null; priority: RacePriority }

/** Réponses gardées ; une clé absente ou nulle : pas répondu. */
export interface Background {
  raced?: boolean | null; races?: PastRace[] | null;
  peakHours?: RecentHours | null; peakWhen?: PeakWhen | null; peakLength?: PeakLength | null;
  pastSports?: PastSport[] | null; pastYears?: PastYears | null; pastNote?: string | null;
  coaching?: Coaching | null; coachingNote?: string | null; breakReasons?: BreakReason[] | null;
  goalWhy?: string | null; goalVision?: string | null; ambition?: Ambition | null;
  goalKm?: number | null; goalClimbM?: number | null; goalDone?: GoalDone | null; goalBestSeconds?: number | null;
  confidence?: number | null; otherRaces?: OtherRace[] | null;
  ageBand?: AgeBand | null; weeklyKm?: number | null; sessionsWanted?: number | null; hills?: Hills | null; fixedSessions?: string | null;
  drives?: Drive[] | null; obstacles?: Obstacle[] | null; coachStyle?: CoachStyle | null; expectations?: string | null;
}
export type BackgroundField = keyof Background;

const opt = <T extends z.ZodType>(t: T) => t.nullable().optional();
const text = (max: number) => opt(z.string().max(max, { message: `${max} caractères au plus` }));
const seconds = z.number().int().min(60, { message: 'Chrono trop court' }).max(360_000, { message: 'Chrono trop long' });
const km = z.number().min(0.1, { message: 'Entre 0,1 et 1 000 km' }).max(1000, { message: 'Entre 0,1 et 1 000 km' });
const climb = z.number().int().min(0).max(30_000, { message: '30 000 m au plus' });
const manyOf = <T extends readonly [string, ...string[]]>(v: T) => opt(z.array(z.enum(v)).max(v.length));

const answersShape = {
  raced: opt(z.boolean()),
  races: opt(z.array(z.object({
    event: z.enum(GOAL_DISTANCES, { message: 'Choisis l’épreuve' }), year: z.number().int().min(FIRST_RACE_YEAR).max(2100), seconds: seconds.nullable().default(null),
    name: z.string().max(80, { message: '80 caractères au plus' }).nullable().default(null), km: km.nullable().default(null), climbM: climb.nullable().default(null),
  }).strict()).max(BACKGROUND_RACES_MAX, { message: `${BACKGROUND_RACES_MAX} courses au plus` })),
  peakHours: opt(z.enum(RECENT_HOURS)), peakWhen: opt(z.enum(PEAK_WHENS)), peakLength: opt(z.enum(PEAK_LENGTHS)),
  pastSports: manyOf(PAST_SPORTS), pastYears: opt(z.enum(PAST_YEARS)), pastNote: text(200),
  coaching: opt(z.enum(COACHINGS)), coachingNote: text(400), breakReasons: manyOf(BREAK_REASONS),
  goalWhy: text(500), goalVision: text(400), ambition: opt(z.enum(AMBITIONS)),
  goalKm: opt(km), goalClimbM: opt(climb), goalDone: opt(z.enum(GOAL_DONES)), goalBestSeconds: opt(seconds),
  confidence: opt(z.number().int().min(1).max(5)),
  otherRaces: opt(z.array(z.object({
    name: z.string().trim().min(1, { message: 'Donne le nom de la course' }).max(120, { message: '120 caractères au plus' }),
    date: z.string().refine(isLocalDate, { message: 'Date invalide' }), event: z.enum(GOAL_DISTANCES).nullable().default(null), priority: z.enum(RACE_PRIORITIES).default('prep'),
  }).strict()).max(BACKGROUND_RACES_MAX, { message: `${BACKGROUND_RACES_MAX} courses au plus` })),
  ageBand: opt(z.enum(AGE_BANDS)), weeklyKm: opt(z.number().int().min(0).max(1500, { message: '1 500 km au plus' })),
  sessionsWanted: opt(z.number().int().min(1).max(10)), hills: opt(z.enum(HILLS)), fixedSessions: text(200),
  drives: manyOf(DRIVES), obstacles: manyOf(OBSTACLES), coachStyle: opt(z.enum(COACH_STYLES)), expectations: text(400),
} satisfies Record<BackgroundField, z.ZodType>;
export const BACKGROUND_FIELDS = Object.keys(answersShape) as BackgroundField[];

/**
 * PATCH …/athlete-background (élève) et …/athletes/{aid}/athlete-background (coach) : seules les réponses envoyées
 * changent, écran par écran ; `null` efface une réponse. `done` : l’élève a terminé et prévient son coach.
 */
export const backgroundPatchSchema = z.object({ answers: z.object(answersShape).strict(), done: z.boolean().default(false) }).strict();
export type BackgroundPatch = z.output<typeof backgroundPatchSchema>;

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** Réponses gardées + réponses envoyées, sans vide ni contradiction (« aucune course » efface la liste). */
export function mergeBackground(prev: Background, patch: Background): Background {
  const out: Record<string, unknown> = { ...prev };
  for (const [k, raw] of Object.entries(patch)) {
    if (raw === undefined) continue;
    const v = typeof raw === 'string' ? raw.trim() : Array.isArray(raw) && typeof raw[0] === 'string' ? [...new Set(raw)] : raw;
    if (isEmpty(v)) delete out[k]; else out[k] = v;
  }
  const b = out as Background;
  if (patch.raced === false) delete b.races;
  if (b.races?.length) b.raced = true;
  if (b.raced !== true) delete b.races;
  if (b.races) b.races = [...b.races].sort((x, y) => y.year - x.year);
  if (b.otherRaces) b.otherRaces = [...b.otherRaces].sort((x, y) => x.date.localeCompare(y.date));
  if (!b.pastSports?.length) { delete b.pastYears; delete b.pastNote; }
  if (b.goalDone !== 'once' && b.goalDone !== 'several') delete b.goalBestSeconds;
  return b;
}

/** Provenance de chaque réponse, comme pour l’essentiel (D-054) : ce qui change prend la source de qui l’écrit. */
export function backgroundSources(
  prev: Background, next: Background, sources: Partial<Record<BackgroundField, BilanSource>>, source: BilanSource,
): Partial<Record<BackgroundField, BilanSource>> {
  const out: Partial<Record<BackgroundField, BilanSource>> = {};
  for (const f of BACKGROUND_FIELDS) {
    if (isEmpty(next[f])) continue;
    out[f] = JSON.stringify(prev[f] ?? null) === JSON.stringify(next[f]) ? sources[f] ?? source : source;
  }
  return out;
}

// ---------- L’objectif visé quand les réponses ont été données ----------

/** Réponses qui parlent de l’objectif : sans valeur s’il change (un marathon devenu trail). */
const GOAL_FIELDS: readonly BackgroundField[] = ['goalWhy', 'ambition', 'goalKm', 'goalClimbM', 'goalDone', 'goalBestSeconds', 'confidence'];
/** Changer la date ou le chrono ne change pas l’objectif. */
export const backgroundGoalKey = (a: { goalKind?: string | null; goalGeneral?: string | null; goalDistance?: string | null }) => [a.goalKind ?? '', a.goalGeneral ?? '', a.goalDistance ?? ''].join('|');
/** Les réponses encore valables pour l’objectif d’aujourd’hui (`goalNow` : sa clé). */
export function currentBackground(b: Background, goalFor: string | null, goalNow: string): Background {
  if (goalFor === null || goalFor === goalNow) return b;
  return Object.fromEntries(Object.entries(b).filter(([k]) => !GOAL_FIELDS.includes(k as BackgroundField))) as Background;
}

// ---------- Écrans ----------

export type BackgroundStep = 'races' | 'peak' | 'pastSports' | 'coaching' | 'breakWhy' | 'why' | 'ambition' | 'event' | 'confidence' | 'otherRaces' | 'now' | 'habits' | 'recap';
export type BackgroundSection = 'past' | 'goal' | 'daily';
export const BACKGROUND_SECTION_LABELS: Record<BackgroundSection, string> = { past: 'Ton parcours', goal: 'Ton objectif', daily: 'Ton quotidien' };
const SECTION: Record<Exclude<BackgroundStep, 'recap'>, BackgroundSection> = {
  races: 'past', peak: 'past', pastSports: 'past', coaching: 'past', breakWhy: 'past', why: 'goal', ambition: 'goal', event: 'goal', confidence: 'goal', otherRaces: 'goal', now: 'daily', habits: 'daily',
};
export const backgroundSection = (s: BackgroundStep): BackgroundSection | null => (s === 'recap' ? null : SECTION[s]);

/** Musculation et remise en forme n’ont pas de courses. */
export const hasRaces = (s: Sport | null | undefined) => Boolean(s && s !== 'strength' && s !== 'fitness');
export const hasDeclaredGoal = (a: BilanAnswers) => (a.goalKind === 'general' ? Boolean(a.goalGeneral) : Boolean(a.goalDistance || a.nextEventDate || a.nextEventName || a.mainGoal));
const datedRace = (a: BilanAnswers) => a.goalKind !== 'general' && hasRaces(a.sport) && Boolean(a.goalDistance || a.nextEventDate);

const OPEN_KM: readonly GoalDistance[] = ['trail', 'cyclo', 'tt', 'swim_open', 'other'];
/** Épreuves dont la distance ne se devine pas : kilomètres demandés, et dénivelé hors natation. */
export const needsKm = (e: GoalDistance | null | undefined) => Boolean(e && OPEN_KM.includes(e));
export const needsClimb = (e: GoalDistance | null | undefined, s: Sport | null | undefined) => e === 'trail' || e === 'cyclo' || (e === 'other' && (s === 'running' || s === 'trail' || s === 'cycling'));
/** Distance qu’on peut avoir déjà faite (« autre » et trail varient trop : la question vaut pour l’épreuve elle-même). */
const sameEvent = (b: Background, e: GoalDistance | null | undefined) => (e && e !== 'other' ? (b.races ?? []).filter((r) => r.event === e) : []);
/** Déjà fait cette épreuve : dit par les courses citées, sinon par la réponse. */
export function goalPast(a: BilanAnswers, b: Background): { done: GoalDone | null; bestSeconds: number | null; bestYear: number | null } {
  const same = sameEvent(b, a.goalDistance);
  if (!same.length) return { done: b.goalDone ?? null, bestSeconds: b.goalBestSeconds ?? null, bestYear: null };
  // Un trail ne se compare pas à un autre au chrono.
  const timed = a.goalDistance === 'trail' || a.goalDistance === 'cyclo' ? [] : same.filter((r) => r.seconds !== null).sort((x, y) => x.seconds! - y.seconds!);
  return { done: same.length > 1 ? 'several' : 'once', bestSeconds: timed[0]?.seconds ?? null, bestYear: timed[0]?.year ?? null };
}
/** L’écran « Ta course » demande s’il l’a déjà faite, sauf si ses courses le disent. */
export const asksGoalDone = (a: BilanAnswers, b: Background) => Boolean(a.goalDistance && a.goalDistance !== 'other' && !sameEvent(b, a.goalDistance).length);

export function backgroundSteps(a: BilanAnswers, b: Background): BackgroundStep[] {
  const s: BackgroundStep[] = [];
  if (hasRaces(a.sport)) s.push('races');
  if (a.practiceStatus !== 'beginner') s.push('peak');
  s.push('pastSports', 'coaching');
  if (a.practiceStatus === 'resumed' || a.practiceStatus === 'stopped') s.push('breakWhy');
  s.push('why');
  if (datedRace(a)) {
    s.push('ambition');
    if (needsKm(a.goalDistance) || asksGoalDone(a, b)) s.push('event');
  }
  if (hasDeclaredGoal(a)) s.push('confidence');
  if (hasRaces(a.sport)) s.push('otherRaces');
  s.push('now', 'habits', 'recap');
  return s;
}

const STEP_FIELDS: Record<Exclude<BackgroundStep, 'recap'>, readonly BackgroundField[]> = {
  races: ['raced', 'races'], peak: ['peakHours', 'peakWhen', 'peakLength'], pastSports: ['pastSports', 'pastYears', 'pastNote'], coaching: ['coaching', 'coachingNote'], breakWhy: ['breakReasons'],
  why: ['goalWhy', 'goalVision'], ambition: ['ambition'], event: ['goalKm', 'goalClimbM', 'goalDone', 'goalBestSeconds'], confidence: ['confidence'], otherRaces: ['otherRaces'],
  now: ['ageBand', 'weeklyKm', 'sessionsWanted', 'hills', 'fixedSessions'], habits: ['drives', 'obstacles', 'coachStyle', 'expectations'],
};
export const backgroundStepFields = (s: BackgroundStep): readonly BackgroundField[] => (s === 'recap' ? [] : STEP_FIELDS[s]);
export const backgroundAnswered = (s: BackgroundStep, b: Background) => backgroundStepFields(s).some((f) => !isEmpty(b[f]));
export function backgroundProgress(a: BilanAnswers, b: Background): { answered: number; total: number } {
  const steps = backgroundSteps(a, b).filter((s) => s !== 'recap');
  return { answered: steps.filter((s) => backgroundAnswered(s, b)).length, total: steps.length };
}
/** Reprise : la première question sans réponse, sinon le récapitulatif. */
export const resumeBackground = (a: BilanAnswers, b: Background): BackgroundStep => backgroundSteps(a, b).find((s) => s !== 'recap' && !backgroundAnswered(s, b)) ?? 'recap';

// ---------- Mise en mots ----------

const fr = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
/** « 42 km · 2 100 m D+ ». */
export const describeCourse = (kms: number | null | undefined, climbM: number | null | undefined) =>
  [kms ? `${fr(kms)} km` : null, climbM ? `${thousands(climbM)} m D+` : null].filter(Boolean).join(' · ') || null;
const KM: Partial<Record<GoalDistance, number>> = { '5k': 5, '10k': 10, half: 21.1, marathon: 42.195, tri_s: 25.75, tri_m: 51.5, tri_l: 113, tri_xl: 226, du_s: 27.5, du_m: 55 };
/** L’épreuve, sauf si le nom de la course la dit déjà (« Marathon de Gand », « Semi de Namur »). */
const eventLabel = (e: GoalDistance | null, name: string | null) => {
  if (!e || e === 'other') return null;
  const inName = name ? distanceFromTitle(name) : null;
  return name && (name.toLowerCase().includes(GOAL_DISTANCE_LABELS[e].toLowerCase()) || (inName !== null && Math.abs(inName - (KM[e] ?? 0)) < 0.2)) ? null : GOAL_DISTANCE_LABELS[e];
};
export const describeRace = (r: PastRace) =>
  [eventLabel(r.event, r.name) ?? (r.event === 'other' && !r.km && !r.name ? GOAL_DISTANCE_LABELS.other : null), describeCourse(r.km, r.climbM), r.name, String(r.year), r.seconds ? formatChrono(r.seconds) : null].filter(Boolean).join(' · ');
export const describeOtherRace = (r: OtherRace) =>
  [r.name, eventLabel(r.event, r.name), formatLongDate(r.date).toLowerCase(), RACE_PRIORITY_LABELS[r.priority].toLowerCase()].filter(Boolean).join(' · ');
export const describePeak = (b: Background) =>
  [b.peakHours ? `${RECENT_HOURS_LABELS[b.peakHours]} par semaine` : null, b.peakWhen ? PEAK_WHEN_LABELS[b.peakWhen].toLowerCase() : null, b.peakLength ? `pendant ${PEAK_LENGTH_LABELS[b.peakLength].toLowerCase()}` : null]
    .filter(Boolean).join(' · ') || null;

const EVENT_SPORT: Record<GoalDistance, Sport | null> = {
  '5k': 'running', '10k': 'running', half: 'running', marathon: 'running', trail: 'trail', cyclo: 'cycling', tt: 'cycling', swim_short: 'swimming', swim_open: 'swimming',
  tri_s: 'triathlon', tri_m: 'triathlon', tri_l: 'triathlon', tri_xl: 'triathlon', du_s: 'duathlon', du_m: 'duathlon',
  hyrox_open: 'hyrox', hyrox_pro: 'hyrox', hyrox_doubles: 'hyrox', hyrox_relay: 'hyrox', cf_open: 'crossfit', cf_local: 'crossfit', other: null,
};
export const sportOfEvent = (e: GoalDistance | null, fallback: Sport): Sport => (e ? EVENT_SPORT[e] : null) ?? fallback;
/** Épreuves proposées pour une course, celles de ses sports d’abord, « autre » à la fin. */
export function raceEventGroups(sports: readonly Sport[]): { sport: Sport; events: GoalDistance[] }[] {
  const order = [...new Set<Sport>([...sports.filter((s) => hasRaces(s)), 'running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon', 'hyrox', 'crossfit'])];
  return order.map((sport) => ({ sport, events: GOAL_DISTANCES.filter((e) => EVENT_SPORT[e] === sport) }));
}

export const raceKm = (r: Pick<PastRace, 'event' | 'km'>) => r.km ?? KM[r.event] ?? null;
/** Plus longue course déjà courue dans ce sport (km), d’après ses courses citées : elle compte dans la faisabilité. */
export const longestPastRace = (b: Background | null, sport: Sport) => Math.max(0, ...(b?.races ?? []).filter((r) => sportOfEvent(r.event, sport) === sport).map((r) => raceKm(r) ?? 0)) || null;

/** Titre d’objectif pour le calendrier : la distance s’y lit (« Kasteelloop (10 km) »), le programme en a besoin. */
export function raceGoalTitle(r: OtherRace): string {
  const known = r.event && r.event !== 'other' ? GOAL_DISTANCE_LABELS[r.event] : null;
  return (known && distanceFromTitle(r.name) === null && !r.name.toLowerCase().includes(known.toLowerCase()) ? `${r.name} (${known})` : r.name).slice(0, 200);
}

// ---------- À creuser en entretien ----------

export interface InterviewPoint { key: string; tone: 'watch' | 'ask' | 'good'; text: string }
const NOW_MIN: Record<WeeklySessions, number> = { '0to1': 1, '2to3': 3, '4to5': 5, '6plus': 7 };
const weeksTo = (from: LocalDate, to: LocalDate) => Math.floor((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / (7 * 86_400_000));
const daysTo = (from: LocalDate, to: LocalDate) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;

/**
 * Ce qu’un coach relève en lisant le bilan avant d’appeler : contradictions, premières fois, écarts entre l’envie et
 * aujourd’hui. Règles fixes, sans IA ; des pistes de conversation, jamais un verdict. Les plus importantes d’abord.
 */
export function interviewPoints(a: BilanAnswers, b: Background, today: LocalDate): InterviewPoint[] {
  const out: InterviewPoint[] = [];
  const add = (key: string, tone: InterviewPoint['tone'], t: string) => { out.push({ key, tone, text: t }); };
  const goalName = a.goalDistance && a.goalDistance !== 'other' ? GOAL_DISTANCE_LABELS[a.goalDistance].toLowerCase() : null;
  const race = datedRace(a);
  const weeks = race && a.nextEventDate && a.nextEventDate > today ? weeksTo(today, a.nextEventDate) : null;
  const past = goalPast(a, b);

  if (b.ageBand === 'lt18') add('minor', 'watch', 'Moins de 18 ans : associe un parent au suivi.');
  if (race && goalName && past.done === 'never') {
    add('first', 'watch', `Première fois sur cette épreuve (${goalName})${weeks !== null ? `, dans ${plural(weeks, 'semaine')}` : ''} : aller au bout en forme passe avant le chrono.`);
  }
  if (race && a.goalTargetSeconds && past.bestSeconds) {
    const gain = 1 - a.goalTargetSeconds / past.bestSeconds;
    const both = `vise ${formatChrono(a.goalTargetSeconds)}, meilleur chrono ${formatChrono(past.bestSeconds)}${past.bestYear ? ` en ${past.bestYear}` : ''}`;
    if (gain >= 0.08) add('gain', 'watch', `Gros écart de chrono : ${both} (${Math.round(gain * 100)} % de mieux). ${past.bestYear ? 'Prévois une étape.' : 'Demande de quand il date et prévois une étape.'}`);
    else if (gain >= 0) add('gain', 'good', `Chrono visé cohérent avec son passé : ${both}.`);
    else add('gain', 'ask', `Chrono visé moins rapide que son record : ${both}. Retour en forme, ou prudence ?`);
  }
  if (race && b.ambition === 'time' && !a.goalTargetSeconds) add('target', 'ask', 'Veut battre un chrono sans en donner : fixez-le ensemble.');
  if (race && (b.ambition === 'finish' || b.ambition === 'enjoy') && a.goalTargetSeconds) add('target', 'ask', `Veut surtout ${b.ambition === 'finish' ? 'aller au bout' : 'prendre du plaisir'}, mais donne un chrono (${formatChrono(a.goalTargetSeconds)}) : qu’est-ce qui compte vraiment ?`);
  if (b.confidence && b.confidence <= 2) add('confidence', 'watch', `Y croit peu (${b.confidence} sur 5) : propose une première étape à sa portée.`);

  // Séances voulues : au-delà de ses jours libres, de ce qui est fait aujourd’hui, ou des deux.
  const days = a.availableDays?.length ?? 0;
  const tooManyDays = Boolean(b.sessionsWanted && days && b.sessionsWanted > days);
  const tooManyNow = Boolean(b.sessionsWanted && a.weeklySessions && b.sessionsWanted > NOW_MIN[a.weeklySessions]);
  if (tooManyDays || tooManyNow) {
    const seen = [tooManyNow ? `en fait ${WEEKLY_SESSIONS_LABELS[a.weeklySessions!]} aujourd’hui` : null, tooManyDays ? `a ${plural(days, 'jour')} disponible${days > 1 ? 's' : ''}` : null].filter(Boolean).join(' et ');
    add('sessions', tooManyNow ? 'watch' : 'ask', `Souhaite ${plural(b.sessionsWanted!, 'séance')} par semaine, ${seen} : ${tooManyNow ? 'monte par paliers' : ''}${tooManyNow && tooManyDays ? ', et voyez quels jours' : tooManyDays ? 'deux séances certains jours, ou moins de séances ?' : ''}${tooManyNow ? '.' : ''}`);
  }
  if (b.peakHours && a.recentHours) {
    const gap = RECENT_HOURS.indexOf(b.peakHours) - RECENT_HOURS.indexOf(a.recentHours);
    if (gap >= 2) add('peak', 'good', `A déjà tenu ${RECENT_HOURS_LABELS[b.peakHours].toLowerCase()} par semaine${b.peakWhen && b.peakWhen !== 'now' ? ` (${PEAK_WHEN_LABELS[b.peakWhen].toLowerCase()})` : ''}, contre ${RECENT_HOURS_LABELS[a.recentHours].toLowerCase()} aujourd’hui : il y a de la marge, à retrouver peu à peu.`);
    else if (gap <= 0) add('peak', 'watch', `N’a jamais fait plus qu’aujourd’hui (${RECENT_HOURS_LABELS[a.recentHours].toLowerCase()} par semaine) : chaque hausse est nouvelle.`);
  }
  if (b.goalClimbM && b.goalClimbM >= 500 && b.hills === 'flat') add('hills', 'watch', `${thousands(b.goalClimbM)} m de dénivelé au programme, mais pas de côtes près de chez l’élève : tapis incliné, escaliers ou sorties dédiées.`);

  if (race && a.nextEventDate) {
    for (const r of b.otherRaces ?? []) {
      if (r.date < today) continue;
      const d = daysTo(r.date, a.nextEventDate);
      if (d === 0) continue; // la même course, citée deux fois
      if (d > 0 && d <= 21) add(`race-${r.date}`, 'watch', `« ${r.name} » tombe ${plural(d, 'jour')} avant l’objectif : à courir comme une séance, ou à laisser.`);
      else if (d < 0 && d >= -14) add(`race-${r.date}`, 'ask', `« ${r.name} » tombe ${plural(-d, 'jour')} après l’objectif : prévois la récupération.`);
      else if (r.priority === 'main') add(`race-${r.date}`, 'ask', `« ${r.name} » compte autant que l’objectif : laquelle passe en premier ?`);
    }
  }
  const why = b.breakReasons ?? [];
  if (why.includes('time') || why.includes('work') || why.includes('family')) add('break', 'watch', 'A arrêté faute de temps : commence par un nombre de séances facile à tenir.');
  else if (why.includes('motivation') || why.includes('alone')) add('break', 'ask', 'A arrêté faute d’envie ou de cadre : demande ce qui avait changé, et prends des nouvelles souvent au début.');
  else if (why.includes('plan')) add('break', 'ask', 'A arrêté un entraînement mal adapté : demande ce qui n’allait pas.');
  if (b.coaching === 'never') add('coaching', 'ask', 'Premier programme suivi : explique comment lire une séance et à quoi servent les retours.');
  if (isFiftyPlus(b.ageBand)) add('fifty', 'watch', '50 ans et plus : hausse plus douce et une semaine allégée sur trois (l’IA de programme en tient compte).');
  return out;
}

/**
 * Ce que l’IA peut lire : réponses fermées et chiffres seulement. Jamais les textes libres ni les noms de courses.
 */
export function backgroundFacts(a: BilanAnswers, b: Background): Record<string, unknown> | null {
  const past = goalPast(a, b);
  const facts: Record<string, unknown> = {
    trancheAge: b.ageBand ? AGE_BAND_LABELS[b.ageBand] : null,
    seancesSouhaitees: b.sessionsWanted ?? null, kmParSemaine: b.weeklyKm ?? null, cotes: b.hills ? HILLS_SHORT[b.hills] : null,
    coursesFaites: b.races?.length ? b.races.map((r) => ({ epreuve: GOAL_DISTANCE_LABELS[r.event], annee: r.year, tempsSecondes: r.seconds, km: raceKm(r), denivele: r.climbM })) : b.raced === false ? [] : null,
    plusGrossePeriode: describePeak(b),
    sportsAvant: b.pastSports?.map((x) => PAST_SPORT_LABELS[x]) ?? null, anneesDeSport: b.pastYears ? PAST_YEARS_LABELS[b.pastYears] : null,
    dejaEncadre: b.coaching ? COACHING_SHORT[b.coaching] : null, raisonsArret: b.breakReasons?.map((x) => BREAK_REASON_LABELS[x]) ?? null,
    ambition: b.ambition ? AMBITION_LABELS[b.ambition] : null, parcoursVise: describeCourse(b.goalKm, b.goalClimbM),
    dejaFaitCetteEpreuve: past.done ? GOAL_DONE_LABELS[past.done] : null, meilleurChronoSecondes: past.bestSeconds, confianceSur5: b.confidence ?? null,
    autresCourses: b.otherRaces?.map((r) => ({ date: r.date, epreuve: r.event ? GOAL_DISTANCE_LABELS[r.event] : null, importance: RACE_PRIORITY_LABELS[r.priority] })) ?? null,
    faitTenir: b.drives?.map((x) => DRIVE_SHORT[x]) ?? null, faitDecrocher: b.obstacles?.map((x) => OBSTACLE_SHORT[x]) ?? null,
  };
  const kept = Object.fromEntries(Object.entries(facts).filter(([, v]) => v !== null));
  return Object.keys(kept).length ? kept : null;
}
