import { z } from 'zod';
import { addDays, weekStart, type LocalDate } from './dates';

/**
 * « Point de la semaine » (décision 2026-12-08-point-de-la-semaine) : quatre questions fermées que l’élève remplit en
 * fin de semaine quand son coach l’a activé. Version « sans le corps », choisie par le fondateur le 8 décembre 2026 pour
 * rester dans D-084 (aucune donnée de santé) : ni sommeil, ni douleur, ni courbatures, ni humeur ; aucun texte libre.
 * Chaque réponse va de 1 à 5, 5 étant toujours le plus favorable : une baisse se lit de la même façon partout.
 */
export const CHECKIN_ITEMS = ['energy', 'drive', 'load', 'time'] as const;
export type CheckinItem = (typeof CHECKIN_ITEMS)[number];
export type CheckinAnswers = Record<CheckinItem, number>;
export interface Checkin extends CheckinAnswers { weekStart: LocalDate }

export const CHECKIN_INFO: Record<CheckinItem, { label: string; question: string; low: string; high: string }> = {
  energy: { label: 'Énergie', question: 'Ton énergie pour t’entraîner cette semaine', low: 'À plat', high: 'Au top' },
  drive: { label: 'Envie', question: 'Ton envie de t’entraîner', low: 'Aucune', high: 'Très envie' },
  load: { label: 'Programme', question: 'Tenir le programme de la semaine, c’était', low: 'Très dur', high: 'Facile' },
  time: { label: 'Temps', question: 'Ton temps disponible pour t’entraîner', low: 'Très peu', high: 'Largement' },
};

const answer = z.number().int().min(1).max(5);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const checkinSchema = z.object({ weekStart: localDate, energy: answer, drive: answer, load: answer, time: answer }).strict();
export type CheckinInput = z.output<typeof checkinSchema>;
export const checkinSettingSchema = z.object({ enabled: z.boolean() }).strict();

/**
 * La semaine sur laquelle porte le point demandé aujourd’hui : du vendredi au dimanche, la semaine en cours ; lundi et
 * mardi, la semaine passée (pour qui a oublié) ; mercredi et jeudi, rien n’est demandé.
 */
export function checkinWeekFor(today: LocalDate): LocalDate | null {
  const monday = weekStart(today);
  const day = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${monday}T00:00:00Z`)) / 86_400_000);
  if (day >= 4) return monday;
  if (day <= 1) return addDays(monday, -7);
  return null;
}

export const checkinScore = (c: CheckinAnswers) => Math.round((CHECKIN_ITEMS.reduce((n, k) => n + c[k], 0) / CHECKIN_ITEMS.length) * 10) / 10;

const fr = (n: number) => String(n).replace('.', ',');

export interface CheckinTrend {
  /** Le dernier point est nettement plus bas que les précédents, ou bas d’emblée. */
  drop: boolean;
  /** Ce qui a baissé, en mots du coach (« Énergie 2 sur 5, contre 4 »), le plus marqué d’abord. */
  reasons: string[];
  text: string;
}

/** Semaines comparées au dernier point. */
export const CHECKIN_BASELINE_WEEKS = 3;

/**
 * Lecture du dernier point face aux précédents (liste du plus récent au plus ancien). Baisse quand la moyenne perd au
 * moins un point sur la moyenne des trois points d’avant, ou qu’une réponse perd deux points d’une semaine à l’autre ;
 * sans point d’avant, quand la moyenne est à 2 ou moins. Un repère pour ouvrir la discussion, jamais un diagnostic.
 */
export function checkinTrend(list: Checkin[]): CheckinTrend {
  const [last, ...before] = list;
  if (!last) return { drop: false, reasons: [], text: 'Aucun point reçu pour l’instant.' };
  const score = checkinScore(last);
  const base = before.slice(0, CHECKIN_BASELINE_WEEKS);
  if (!base.length) {
    const lows = CHECKIN_ITEMS.filter((k) => last[k] <= 2).map((k) => `${CHECKIN_INFO[k].label} ${last[k]} sur 5`);
    const drop = score <= 2;
    return { drop, reasons: drop ? lows : [], text: drop ? `Premier point bas : ${lows.join(', ')}.` : `Premier point : ${fr(score)} sur 5 en moyenne.` };
  }
  const mean = Math.round((base.reduce((n, c) => n + checkinScore(c), 0) / base.length) * 10) / 10;
  const prev = base[0]!;
  const fallen = CHECKIN_ITEMS.filter((k) => prev[k] - last[k] >= 2).sort((a, b) => (prev[b] - last[b]) - (prev[a] - last[a]));
  const drop = score <= mean - 1 || fallen.length > 0;
  const down = (fallen.length ? fallen : CHECKIN_ITEMS.filter((k) => last[k] < prev[k]).sort((a, b) => (prev[b] - last[b]) - (prev[a] - last[a])));
  const reasons = drop ? down.map((k) => `${CHECKIN_INFO[k].label} ${last[k]} sur 5, contre ${prev[k]}`) : [];
  const text = drop
    ? `En baisse : ${reasons.length ? reasons.join(' ; ') : `${fr(score)} sur 5 en moyenne, contre ${fr(mean)}`}.`
    : score >= mean + 1 ? `En hausse : ${fr(score)} sur 5 en moyenne, contre ${fr(mean)}.` : `Stable : ${fr(score)} sur 5 en moyenne.`;
  return { drop, reasons, text };
}
