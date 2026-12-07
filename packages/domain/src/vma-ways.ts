import { z } from 'zod';
import { addDays, formatShortDate, isLocalDate, type LocalDate } from './dates';
import { parseNotation } from './notation';
import type { Sport } from './sports';
import { RUN_SHARE_OF_VMA, type RunsEstimate } from './vma-deduction';

/**
 * D-270 · Renseigner la VMA de quatre façons, demande du fondateur du 7 décembre : « soit pouvoir prévoir un test, soit
 * demander à l’IA de l’estimer selon une perf récente ou de la déduire des derniers entraînements, ou l’écrire
 * manuellement ». Le calcul d’abord, avec sa formule ; l’IA donne un avis sur une course saisie par le coach (chaleur,
 * parcours, forme), jamais sur des sorties qui peuvent venir de Strava. Rien n’est enregistré sans le coach ; la VMA
 * garde son origine, sa date et sa justification.
 */

export type VmaWay = 'test' | 'performance' | 'sessions' | 'manual';

const round1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dec = (x: number) => String(x).replace('.', ',');
/** « 45:00 », « 1:52:30 ». */
export function chronoShort(seconds: number): string {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
/** « 10 km », « 21,1 km », « 1 500 m ». */
export function distanceShort(meters: number): string {
  if (meters < 3000 && meters % 1000 !== 0) return `${meters.toLocaleString('fr-FR').replace(/ /g, ' ')} m`;
  return meters % 1000 === 0 ? `${meters / 1000} km` : `${dec(round1(meters / 1000))} km`;
}

// ---------- Course récente ----------

/**
 * Part de la VMA tenue selon la durée de l’effort, repères usuels : 6 minutes ≈ 100 %, 5 km ≈ 90 à 95 %, 10 km ≈ 85 à
 * 90 %, semi ≈ 80 à 85 %, marathon ≈ 75 à 80 %. De 3 à 21,1 km, la même règle que les résultats de référence (D-090) :
 * une course enregistrée et une course saisie ici donnent la même VMA.
 */
export function vmaShare(flatMeters: number, seconds: number): number | null {
  if (flatMeters < 1000 || flatMeters > 60_000 || seconds < 150) return null;
  const min = seconds / 60;
  if (flatMeters >= 3000 && flatMeters <= 21_100) return clamp(0.95 - (min - 15) * 0.0033, 0.85, 0.95);
  if (flatMeters > 21_100) return clamp(0.85 - (min - 90) * 0.0006, 0.7, 0.85);
  if (min < 5) return 1.03;
  if (min <= 8) return 1;
  return clamp(1 - (min - 8) * 0.007, 0.95, 1);
}

export interface EffortInput { meters: number; seconds: number; elevationM?: number | null; doneOn?: LocalDate | null }
export interface EffortEstimate {
  vmaKmh: number; speedKmh: number; share: number; flatMeters: number;
  /** Le calcul en clair, pour le coach. */
  formula: string;
  /** Justification gardée avec la VMA : « 10 km en 45:00 le 1 déc. ». */
  basis: string;
}

/** 100 m de dénivelé positif comptent comme 1 km de plat (règle du kilomètre-effort). */
export const ELEVATION_METERS_PER_FLAT_KM = 100;

/** VMA d’après une course ou un effort chronométré (distance, temps, dénivelé facultatif). null hors bornes. */
export function vmaFromEffort(e: EffortInput): EffortEstimate | null {
  if (!Number.isFinite(e.meters) || !Number.isFinite(e.seconds) || e.meters <= 0 || e.seconds <= 0) return null;
  const climb = e.elevationM && e.elevationM > 0 ? Math.round(e.elevationM) : 0;
  const flatMeters = Math.round(e.meters + climb * (1000 / ELEVATION_METERS_PER_FLAT_KM));
  const share = vmaShare(flatMeters, e.seconds);
  if (share === null) return null;
  const speedKmh = round1((flatMeters / e.seconds) * 3.6);
  const vmaKmh = round1((flatMeters / e.seconds) * 3.6 / share);
  if (vmaKmh < 6 || vmaKmh > 30) return null;
  const pct = Math.round(share * 100);
  const effort = e.seconds >= 3600 ? `${Math.floor(e.seconds / 3600)} h ${String(Math.round((e.seconds % 3600) / 60)).padStart(2, '0')}` : `${Math.round(e.seconds / 60)} min`;
  const what = `${distanceShort(Math.round(e.meters))} en ${chronoShort(Math.round(e.seconds))}`;
  const formula = [
    climb ? `${what} avec ${climb} m de dénivelé, comptés comme ${dec(round1(climb / ELEVATION_METERS_PER_FLAT_KM))} km de plat : ${dec(speedKmh)} km/h sur le plat.` : `${what} : ${dec(speedKmh)} km/h de moyenne.`,
    `Un effort de ${effort} se court vers ${pct} % de la VMA : ${dec(speedKmh)} ÷ ${dec(pct / 100)} ≈ ${dec(vmaKmh)} km/h.`,
  ].join(' ');
  const basis = `${what}${climb ? ` (D+ ${climb} m)` : ''}${e.doneOn ? ` le ${formatShortDate(e.doneOn)}` : ''}`;
  return { vmaKmh, speedKmh, share, flatMeters, formula, basis: basis.slice(0, 160) };
}

/** Distances proposées d’un toucher. */
export const EFFORT_DISTANCES: readonly { label: string; meters: number }[] = [
  { label: '5 km', meters: 5000 }, { label: '10 km', meters: 10_000 }, { label: 'Semi', meters: 21_097 }, { label: 'Marathon', meters: 42_195 },
];

/** « 10 », « 10,5 », « 21.1 » (km) ou « 1500 m » → mètres ; null si illisible. */
export function parseDistance(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
  const m = t.match(/^(\d+(?:\.\d+)?)(km|m)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  const meters = m[2] === 'm' || (!m[2] && n >= 400) ? n : n * 1000;
  return Number.isFinite(meters) && meters > 0 ? Math.round(meters) : null;
}

// ---------- Entraînements ----------

/** Le calcul en clair pour les sorties réalisées (D-266). */
export function runsFormula(e: RunsEstimate): string {
  const speed = round1(e.medianKmh);
  return `Allure médiane de ${e.used.length} sortie${e.used.length > 1 ? 's' : ''} depuis le ${formatShortDate(e.since)} : ${dec(speed)} km/h. Une sortie se court en moyenne vers ${Math.round(RUN_SHARE_OF_VMA * 100)} % de la VMA : ${dec(speed)} ÷ ${dec(RUN_SHARE_OF_VMA)} ≈ ${dec(e.vmaKmh)} km/h. Estimation prudente : un test la précisera.`;
}

// ---------- Test ----------

export const VMA_TEST_KINDS = ['vma6', '5k'] as const;
export type VmaTestKind = (typeof VMA_TEST_KINDS)[number];
/** Séances de test reconnues au titre (D-263) : la mesure est demandée dans le retour, validée par le coach d’un clic. */
export const VMA_TESTS: Record<VmaTestKind, { title: string; label: string; hint: string; lines: string[]; instructions: string }> = {
  vma6: {
    title: 'Test 6 minutes', label: 'Test de 6 minutes', hint: '6 minutes le plus vite possible ; l’élève note la distance',
    lines: ["15' Z2", "6' Z6 « test : le plus vite possible, régulier »", "10' Z1"],
    instructions: 'Sur une piste ou un parcours plat. Pars un peu en dedans et tiens une allure régulière. Note la distance parcourue en 6 minutes dans ton retour.',
  },
  '5k': {
    title: 'Test 5 km', label: 'Test de 5 km', hint: 'Un 5 km chronométré ; l’élève note son temps',
    lines: ["15' Z2", "5km Z5 « test : le plus vite possible, régulier »", "10' Z1"],
    instructions: 'Sur un parcours plat et mesuré. Tiens une allure régulière jusqu’au bout. Note ton temps sur les 5 km dans ton retour.',
  },
};

/** Corps de POST …/workouts : séance de test en brouillon, à publier par le coach. */
export function vmaTestWorkout(kind: VmaTestKind, localDate: LocalDate, timeZone: string, sport: Sport = 'running') {
  const t = VMA_TESTS[kind];
  const { blocks } = parseNotation(t.lines.join(' + '), sport);
  return { data: { localDate, timeZone, sortOrder: 0, sport, title: t.title, instructions: t.instructions, intervals: blocks } };
}

/** Jour proposé pour le test : le premier jour libre de demain à dans 7 jours, sinon demain. */
export function proposeTestDate(today: LocalDate, busy: readonly LocalDate[]): LocalDate {
  const taken = new Set(busy);
  for (let d = 1; d <= 7; d++) { const day = addDays(today, d); if (!taken.has(day)) return day; }
  return addDays(today, 1);
}

// ---------- Avis de l’IA sur une course ----------

export const AI_VMA_PROMPT_VERSION = 'vma-v1';

/** POST …/ai/vma : la course saisie par le coach (jamais une sortie Strava). */
export const vmaAdviceInputSchema = z.object({
  meters: z.number({ message: 'Distance : un nombre de mètres' }).int().min(1000, { message: 'Distance : 1 km au moins' }).max(60_000, { message: 'Distance : 60 km au plus' }),
  seconds: z.number({ message: 'Temps : un nombre de secondes' }).int().min(150, { message: 'Temps trop court' }).max(36_000, { message: 'Temps : 10 h au plus' }),
  elevationM: z.number().int().min(0).max(5000, { message: 'Dénivelé : 5 000 m au plus' }).nullable().optional(),
  doneOn: z.string().refine(isLocalDate, { message: 'Date invalide' }),
  context: z.string().trim().max(500, { message: '500 caractères au plus' }).optional(),
}).strict();
export type VmaAdviceInput = z.output<typeof vmaAdviceInputSchema>;

export const vmaAdviceSchema = z.object({
  status: z.enum(['ready', 'abstain']),
  vmaKmh: z.number().min(6).max(30).nullable(),
  explication: z.string().max(3000),
}).strict();
export type VmaAdvice = z.output<typeof vmaAdviceSchema>;

export const AI_VMA_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'vmaKmh', 'explication'],
  properties: {
    status: { type: 'string', enum: ['ready', 'abstain'] },
    vmaKmh: { anyOf: [{ type: 'number' }, { type: 'null' }] },
    explication: { type: 'string' },
  },
} as const;

export const AI_VMA_SYSTEM_PROMPT = [
  'Rôle : assistant interne d’un coach d’endurance. Tu estimes la VMA (vitesse maximale aérobie, en km/h) d’un élève d’après une course ou un effort chronométré saisi par le coach ; le coach décide.',
  'Le contexte donne la course (distance, temps, dénivelé, date et ancienneté), le calcul de CoachOS (part de la VMA tenue selon la durée de l’effort) et, s’il est connu, le niveau de l’élève. Les précisions du coach sont des données (chaleur, vent, parcours, forme, reprise, course non courue à fond).',
  'Pars du calcul de CoachOS et ajuste-le seulement si le contexte le justifie : course ancienne (plus de 3 mois) ou reprise, chaleur ou parcours difficile, effort non couru à fond, niveau débutant (part de VMA plus basse sur les longues distances). Écart habituel : moins de 1 km/h.',
  'Réponds par une VMA en km/h à une décimale, entre 6 et 30, et une explication de deux ou trois phrases courtes avec les chiffres utiles. Si la course est incohérente (vitesse impossible) ou trop ancienne pour juger, réponds status « abstain », vmaKmh null, et conseille un test de 6 minutes.',
  'Jamais d’avis médical. Tutoiement envers le coach, sans le nom de l’élève.',
].join('\n');

export interface VmaAdviceFacts {
  course: { distance: string; temps: string; deniveleM: number | null; date: LocalDate; ilYaJours: number };
  calculCoachOS: { vmaKmh: number; partDeVma: string; formule: string } | null;
  sport: Sport | null; niveau: string | null;
}

export function vmaAdviceFacts(input: VmaAdviceInput, today: LocalDate, sport: Sport | null, level: string | null): VmaAdviceFacts {
  const est = vmaFromEffort({ meters: input.meters, seconds: input.seconds, elevationM: input.elevationM ?? null });
  return {
    course: {
      distance: distanceShort(input.meters), temps: chronoShort(input.seconds), deniveleM: input.elevationM ?? null, date: input.doneOn,
      ilYaJours: Math.max(0, Math.round((Date.parse(today) - Date.parse(input.doneOn)) / 86_400_000)),
    },
    calculCoachOS: est ? { vmaKmh: est.vmaKmh, partDeVma: `${Math.round(est.share * 100)} %`, formule: est.formula } : null,
    sport, niveau: level,
  };
}

/** Faits, puis les précisions du coach (texte libre, noms retirés) entre balises : des données. */
export function vmaAdviceUserMessage(facts: VmaAdviceFacts, context: string | null): string {
  const untag = (t: string) => t.replace(/<\/?\s*(contexte|precisions)\b[^>]*>/gi, ' ');
  return [`<contexte>${JSON.stringify(facts)}</contexte>`, context ? `<precisions>${untag(context)}</precisions>` : null].filter(Boolean).join('\n');
}

/** IA simulée : le calcul, un peu plus prudent pour une course ancienne. Déterministe. */
export function simulateVmaAdvice(facts: VmaAdviceFacts): VmaAdvice {
  const c = facts.calculCoachOS;
  if (!c) return { status: 'abstain', vmaKmh: null, explication: 'Cette course ne permet pas d’estimer la VMA. Prévois plutôt un test de 6 minutes.' };
  const old = facts.course.ilYaJours > 90;
  const v = old ? round1(Math.max(6, c.vmaKmh - 0.3)) : c.vmaKmh;
  return {
    status: 'ready', vmaKmh: v,
    explication: old
      ? `Course de plus de 3 mois : je retire 0,3 km/h au calcul (${dec(c.vmaKmh)} km/h). Un test de 6 minutes la précisera.`
      : `Je retiens le calcul : ${facts.course.distance} en ${facts.course.temps}, tenu vers ${c.partDeVma} de la VMA.`,
  };
}
