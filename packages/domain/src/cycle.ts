import { z } from 'zod';
import { addDays, isLocalDate, type LocalDate } from './dates';

/**
 * D-213 · « Mon cycle » : carnet de cycle gardé sur le téléphone de l’élève, jamais sur le serveur. Fonctions pures :
 * prévision des règles d’après ses propres cycles, jours difficiles qu’elle choisit (aucune règle commune : la science
 * n’en donne pas), tendances de ses symptômes, signal doux vers un médecin. Seuls des jours « Pas de grosse séance »,
 * sans raison, partent au serveur, et seulement si elle le décide.
 */

export const CYCLE_SYMPTOMS = ['fatigue', 'cramps', 'headache', 'mood', 'sleep', 'bloating', 'breasts', 'back'] as const;
export type CycleSymptom = (typeof CYCLE_SYMPTOMS)[number];
export const CYCLE_SYMPTOM_LABELS: Record<CycleSymptom, string> = {
  fatigue: 'Fatigue', cramps: 'Douleurs au ventre', headache: 'Maux de tête', mood: 'Humeur en bas',
  sleep: 'Mauvais sommeil', bloating: 'Ventre gonflé', breasts: 'Seins sensibles', back: 'Mal de dos',
};

export const CYCLE_FLOWS = ['light', 'medium', 'heavy'] as const;
export type CycleFlow = (typeof CYCLE_FLOWS)[number];
export const CYCLE_FLOW_LABELS: Record<CycleFlow, string> = { light: 'Légères', medium: 'Moyennes', heavy: 'Abondantes' };

/** Jours difficiles, comptés depuis le premier jour des règles (0). Elle coche les siens. */
export const HARD_DAY_OFFSETS = [-3, -2, -1, 0, 1, 2, 3, 4] as const;
export const HARD_DAY_LABELS: Record<number, string> = {
  [-3]: '3 jours avant', [-2]: '2 jours avant', [-1]: 'La veille', 0: '1er jour', 1: '2e jour', 2: '3e jour', 3: '4e jour', 4: '5e jour',
};

export const CYCLE_LIMITS = { cycle: [15, 60], period: [1, 10] } as const;
/** Fenêtre des jours signalés au coach : les six semaines qu’il prépare. */
export const FLAG_HORIZON_DAYS = 42;

const localDate = z.string().refine(isLocalDate, 'Date invalide');

export const cycleSettingsSchema = z.object({
  cycleLength: z.number().int().min(CYCLE_LIMITS.cycle[0]).max(CYCLE_LIMITS.cycle[1]),
  periodLength: z.number().int().min(CYCLE_LIMITS.period[0]).max(CYCLE_LIMITS.period[1]),
  hormonal: z.boolean(),
  hardDays: z.array(z.number().int().min(-3).max(4)).max(8),
}).strict();
export type CycleSettings = z.output<typeof cycleSettingsSchema>;

export const cycleDaySchema = z.object({
  flow: z.enum(CYCLE_FLOWS).optional(),
  symptoms: z.array(z.enum(CYCLE_SYMPTOMS)).max(CYCLE_SYMPTOMS.length),
}).strict();
export type CycleDay = z.output<typeof cycleDaySchema>;

/** Le carnet : ce qui est exporté et importé, tel quel. */
export const cycleCarnetSchema = z.object({
  kind: z.literal('coachos-cycle'),
  version: z.literal(1),
  settings: cycleSettingsSchema,
  /** Premiers jours des règles, du plus ancien au plus récent. */
  starts: z.array(localDate).max(400),
  days: z.record(localDate, cycleDaySchema),
}).strict();
export type CycleCarnet = z.output<typeof cycleCarnetSchema>;

export const DEFAULT_CYCLE_SETTINGS: CycleSettings = { cycleLength: 28, periodLength: 5, hormonal: false, hardDays: [0, 1] };

export function newCarnet(lastStart: LocalDate, settings: Partial<CycleSettings> = {}): CycleCarnet {
  return { kind: 'coachos-cycle', version: 1, settings: { ...DEFAULT_CYCLE_SETTINGS, ...settings }, starts: [lastStart], days: {} };
}

/** Un fichier importé : le carnet, ou une erreur à montrer telle quelle. */
export function readCarnet(raw: unknown): { ok: true; carnet: CycleCarnet } | { ok: false; error: string } {
  const p = cycleCarnetSchema.safeParse(raw);
  if (!p.success) return { ok: false, error: 'Ce fichier n’est pas un carnet « Mon cycle » de CoachOS.' };
  return { ok: true, carnet: { ...p.data, starts: [...new Set(p.data.starts)].sort() } };
}

/** Nombre de jours de a à b (b − a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const t = (d: LocalDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

const sorted = (c: CycleCarnet) => [...new Set(c.starts)].sort();

/** Durées de ses cycles notés (écarts entre deux débuts de règles), dix jours au moins. */
function gaps(c: CycleCarnet): number[] {
  const s = sorted(c);
  return s.slice(1).map((d, i) => daysBetween(s[i]!, d)).filter((n) => n >= 10);
}

/** Durée de son cycle : moyenne de ses six derniers cycles plausibles, sinon son réglage. */
export function cycleStats(c: CycleCarnet): { length: number; spread: number; observed: number } {
  const recent = gaps(c).filter((n) => n >= CYCLE_LIMITS.cycle[0] && n <= CYCLE_LIMITS.cycle[1]).slice(-6);
  if (!recent.length) return { length: c.settings.cycleLength, spread: 0, observed: 0 };
  const length = Math.round(recent.reduce((n, x) => n + x, 0) / recent.length);
  return { length, spread: Math.max(...recent) - Math.min(...recent), observed: recent.length };
}

/** Débuts de règles prévus après le dernier noté, jusqu’à `until` compris. */
export function predictedStarts(c: CycleCarnet, until: LocalDate): LocalDate[] {
  const last = sorted(c).at(-1);
  if (!last) return [];
  const { length } = cycleStats(c);
  const out: LocalDate[] = [];
  for (let d = addDays(last, length); d <= until && out.length < 60; d = addDays(d, length)) out.push(d);
  return out;
}

export interface NextPeriod {
  /** Date la plus probable, ou date attendue quand elle est en retard. */
  date: LocalDate;
  /** Fourchette honnête : plus ses cycles varient, plus elle est large. */
  from: LocalDate;
  to: LocalDate;
  /** Jours de retard sur la date attendue (0 si pas en retard). */
  late: number;
}

export function nextPeriod(c: CycleCarnet, today: LocalDate): NextPeriod | null {
  const last = sorted(c).at(-1);
  if (!last) return null;
  const { length, spread, observed } = cycleStats(c);
  const expected = addDays(last, length);
  const margin = observed >= 2 ? Math.min(4, Math.max(1, Math.round(spread / 2))) : 2;
  if (expected < today) return { date: expected, from: expected, to: expected, late: daysBetween(expected, today) };
  return { date: expected, from: addDays(expected, -margin), to: addDays(expected, margin), late: 0 };
}

/** Jour de son cycle (1 = premier jour des règles), ou null avant le premier début noté. */
export function cycleDayOf(c: CycleCarnet, date: LocalDate): number | null {
  const start = sorted(c).filter((d) => d <= date).at(-1);
  return start ? daysBetween(start, date) + 1 : null;
}

/** Ses jours difficiles entre deux dates : autour des règles notées et des règles prévues. */
export function hardDaysBetween(c: CycleCarnet, from: LocalDate, to: LocalDate): LocalDate[] {
  const offsets = [...new Set(c.settings.hardDays)];
  if (!offsets.length) return [];
  const anchors = [...sorted(c), ...predictedStarts(c, addDays(to, 3))];
  const out = new Set<LocalDate>();
  for (const s of anchors) for (const o of offsets) {
    const d = addDays(s, o);
    if (d >= from && d <= to) out.add(d);
  }
  return [...out].sort();
}

export type PeriodMark = 'logged' | 'predicted';

/** Jours de règles à montrer : notés (début + durée réglée, ou jours où elle a noté un flux) et prévus. */
export function periodDaysBetween(c: CycleCarnet, from: LocalDate, to: LocalDate): Map<LocalDate, PeriodMark> {
  const out = new Map<LocalDate, PeriodMark>();
  const len = c.settings.periodLength;
  for (const s of predictedStarts(c, to)) for (let k = 0; k < len; k++) {
    const d = addDays(s, k);
    if (d >= from && d <= to) out.set(d, 'predicted');
  }
  for (const s of sorted(c)) for (let k = 0; k < len; k++) {
    const d = addDays(s, k);
    if (d >= from && d <= to) out.set(d, 'logged');
  }
  for (const [d, e] of Object.entries(c.days)) if (e.flow && d >= from && d <= to) out.set(d, 'logged');
  return out;
}

export const TREND_PHASES = ['before', 'start', 'after'] as const;
export type TrendPhase = (typeof TREND_PHASES)[number];
export const TREND_PHASE_RANGE: Record<TrendPhase, [number, number]> = { before: [-3, -1], start: [0, 1], after: [2, 4] };
export const TREND_PHASE_LABELS: Record<TrendPhase, string> = {
  before: 'Les 3 jours avant tes règles', start: 'Les 2 premiers jours de tes règles', after: 'Du 3e au 5e jour de tes règles',
};

export interface SymptomTrend { phase: TrendPhase; symptom: CycleSymptom; count: number; of: number }

/**
 * Ce qui revient chez elle : un symptôme noté dans la même période d’au moins la moitié de ses cycles, et de deux au
 * moins. Ne compte que les cycles où elle a noté quelque chose autour de ses règles.
 */
export function symptomTrends(c: CycleCarnet, today: LocalDate): SymptomTrend[] {
  const noted = (d: LocalDate) => c.days[d]?.symptoms ?? [];
  const cycles = sorted(c).filter((s) => addDays(s, 4) <= today).filter((s) => {
    for (let k = -3; k <= 4; k++) if (noted(addDays(s, k)).length) return true;
    return false;
  });
  if (cycles.length < 2) return [];
  const out: SymptomTrend[] = [];
  for (const phase of TREND_PHASES) {
    const [a, b] = TREND_PHASE_RANGE[phase];
    for (const symptom of CYCLE_SYMPTOMS) {
      let count = 0;
      for (const s of cycles) {
        let hit = false;
        for (let k = a; k <= b && !hit; k++) hit = noted(addDays(s, k)).includes(symptom);
        if (hit) count++;
      }
      if (count >= 2 && count * 2 >= cycles.length) out.push({ phase, symptom, count, of: cycles.length });
    }
  }
  return out.sort((x, y) => y.count / y.of - x.count / x.of || TREND_PHASES.indexOf(x.phase) - TREND_PHASES.indexOf(y.phase));
}

export type CycleAlert = { kind: 'absent'; days: number } | { kind: 'irregular' };

/**
 * Signal doux vers un médecin ou une sage-femme, jamais un diagnostic : plus de règles depuis 90 jours (indicateur du
 * déficit énergétique relatif dans le sport, consensus CIO 2023), ou cycles très irréguliers. Rien sous contraception
 * hormonale : l’absence de saignement peut y être normale.
 */
export function cycleAlert(c: CycleCarnet, today: LocalDate): CycleAlert | null {
  if (c.settings.hormonal) return null;
  const last = sorted(c).at(-1);
  if (!last) return null;
  const since = daysBetween(last, today);
  if (since >= 90) return { kind: 'absent', days: since };
  const recent = gaps(c).slice(-6);
  if (recent.length >= 3 && (Math.max(...recent) - Math.min(...recent) > 20 || recent.some((n) => n > 60))) return { kind: 'irregular' };
  return null;
}

/**
 * Ce qu’il faut changer chez le coach : `desired` (ses jours difficiles à venir, moins ceux qu’elle a retirés),
 * `pushed` (ce que ce téléphone a déjà signalé), `keep` (jours qu’elle a ajoutés à la main sur ce téléphone, jamais
 * retirés par le carnet).
 */
export function flagChanges(desired: LocalDate[], pushed: LocalDate[], keep: LocalDate[] = []): { add: LocalDate[]; remove: LocalDate[] } {
  const want = new Set(desired), had = new Set(pushed), mine = new Set(keep);
  return {
    add: [...want].filter((d) => !had.has(d)).sort(),
    remove: [...had].filter((d) => !want.has(d) && !mine.has(d)).sort(),
  };
}

/** Requête « jours sans grosse séance » : ajouts et retraits, dates seules, sans raison. */
export const dayFlagsSchema = z.object({
  add: z.array(localDate).max(FLAG_HORIZON_DAYS + 20).default([]),
  remove: z.array(localDate).max(FLAG_HORIZON_DAYS + 20).default([]),
}).strict();
export type DayFlagsInput = z.output<typeof dayFlagsSchema>;
export const DAY_FLAG_LABEL = 'Pas de grosse séance';
