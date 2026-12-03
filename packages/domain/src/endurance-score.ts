import { addDays, weekStart, type LocalDate } from './dates';
import type { Difficulty, Readiness, ResultState } from './feedback';
import { isStrength, type Sport } from './sports';

/**
 * D-238 · Score d’endurance (0 à 100) : l’élève se compare à son propre programme, jamais aux autres.
 * Chaque semaine, le score se rapproche de la part du programme tenue (pondérée par la durée prévue) : il monte de
 * 12 % de l’écart, il descend deux fois moins vite. Calculé à la lecture, rien n’est enregistré.
 * - Faire plus que prévu ne rapporte rien ; repos, semaine légère et séance annulée ou reportée ne coûtent rien.
 * - Ni l’effort ressenti, ni l’allure, ni la montre ne comptent : pas besoin de RPE.
 */

export interface ScoreItem {
  localDate: LocalDate;
  sport: Sport;
  canceled: boolean;
  plannedSeconds: number | null;
  state: ResultState | null;
  doneSeconds: number | null;
  difficulties?: readonly Difficulty[];
  readiness?: Readiness | null;
}

export type ScoreStatus =
  /** Trop peu de séances faites : pas de chiffre. */
  | 'building'
  | 'up' | 'stable' | 'down'
  /** Arrêt de plus de deux semaines : le score ne descend plus. */
  | 'paused'
  /** Rien à faire depuis deux semaines (repos, « pas à 100 % ») : le score ne bouge pas. */
  | 'resting';

export interface ScoreWeek { monday: LocalDate; score: number }

export interface EnduranceScore {
  status: ScoreStatus;
  /** « endurance » dès qu’un sport d’endurance est au programme ; « strength » si l’élève ne fait que de la musculation. */
  kind: 'endurance' | 'strength';
  /** Score arrondi, null tant que le premier n’est pas prêt. */
  score: number | null;
  /** Écart en points avec il y a quatre semaines, null s’il n’y avait pas encore de score. */
  delta: number | null;
  /** Douze dernières semaines au plus, la semaine en cours en dernier, depuis le premier score. */
  weeks: ScoreWeek[];
  /** Cette semaine : séances faites et séances prévues (hors annulées et reportées). */
  week: { done: number; planned: number };
  /** Séances des quatre dernières semaines sans retour, comptées comme non faites. */
  noFeedback: number;
  /** Avant le premier score : séances faites qui manquent, et s’il faut aussi une deuxième semaine. */
  sessionsLeft: number;
  needsSecondWeek: boolean;
}

const UP = 0.12;
const DOWN = 0.06;
/** Semaines de suite sans une seule séance faite qui font descendre le score ; au-delà, c’est une pause. */
const MAX_EMPTY_WEEKS = 2;
/** Jours laissés à l’élève pour son retour avant qu’une séance compte comme non faite. */
const GRACE_DAYS = 3;
const MIN_SESSIONS = 3;
const SHOWN_WEEKS = 12;
/** Historique utile : au-delà d’un an, une semaine ne pèse plus rien. */
export const SCORE_HISTORY_WEEKS = 52;
/** Le renforcement soutient l’endurance : sa durée compte pour moitié. */
const STRENGTH_WEIGHT = 0.5;
const DEFAULT_SECONDS = 45 * 60;

const isDone = (i: ScoreItem) => i.state === 'completed' || i.state === 'partial';

/** Durée « habituelle » : la médiane des durées prévues de cet élève, pour les séances sans durée. */
function usualSeconds(items: ScoreItem[]): number {
  const xs = items.map((i) => i.plannedSeconds ?? 0).filter((x) => x > 0).sort((a, b) => a - b);
  return xs.length ? xs[Math.floor(xs.length / 2)]! : DEFAULT_SECONDS;
}

/** Part de la séance tenue : entière, en partie (la moitié au moins, jamais plus que prévu), ou rien. */
function kept(i: ScoreItem): number {
  if (i.state === 'completed') return 1;
  if (i.state !== 'partial') return 0;
  return i.doneSeconds && i.plannedSeconds ? Math.min(1, Math.max(0.5, i.doneSeconds / i.plannedSeconds)) : 0.5;
}

export function enduranceScore(all: ScoreItem[], today: LocalDate): EnduranceScore {
  const thisMonday = weekStart(today);
  const live = all
    .filter((i) => !i.canceled && i.state !== 'postponed' && i.localDate <= addDays(thisMonday, 6))
    .sort((a, b) => (a.localDate < b.localDate ? -1 : a.localDate > b.localDate ? 1 : 0));
  const kind = live.length > 0 && live.every((i) => isStrength(i.sport)) ? 'strength' : 'endurance';
  const usual = usualSeconds(live);
  const weight = (i: ScoreItem) => (i.plannedSeconds || usual) * (isStrength(i.sport) ? STRENGTH_WEIGHT : 1);

  // Séances qui comptent : celles qui ont un retour, puis celles sans retour une fois le délai passé.
  // Ne comptent pas : fatigue, « pas à 100 % » ; après un « Non », rien ne compte jusqu’à la prochaine séance faite.
  const counted = new Set<ScoreItem>();
  let away = false;
  for (const i of live) {
    if (isDone(i)) {
      counted.add(i);
      away = i.readiness === 'no';
      continue;
    }
    if (i.readiness === 'no') away = true;
    const excused = away || i.readiness === 'not_quite' || Boolean(i.difficulties?.includes('fatigue'));
    if (!excused && (i.state === 'missed' || i.localDate <= addDays(today, -GRACE_DAYS))) counted.add(i);
  }

  const doneItems = live.filter(isDone);
  const week = live.filter((i) => weekStart(i.localDate) === thisMonday);
  const base = {
    kind,
    week: { done: week.filter(isDone).length, planned: week.length },
    noFeedback: live.filter((i) => i.state === null && counted.has(i) && i.localDate >= addDays(thisMonday, -21)).length,
  } as const;

  const doneWeeks = new Set(doneItems.map((i) => weekStart(i.localDate)));
  if (doneItems.length < MIN_SESSIONS || doneWeeks.size < 2) {
    return {
      ...base, status: 'building', score: null, delta: null, weeks: [],
      sessionsLeft: Math.max(0, MIN_SESSIONS - doneItems.length), needsSecondWeek: doneWeeks.size < 2,
    };
  }

  // L’histoire commence à la première séance faite : ce qui précède (arrivée dans l’espace) ne compte pas.
  const start = weekStart(doneItems[0]!.localDate);
  const readyFrom = [weekStart(doneItems[MIN_SESSIONS - 1]!.localDate), [...doneWeeks].sort()[1]!].sort()[1]!;
  let score = 0;
  let empty = 0;
  let lastCounted: LocalDate | null = null;
  const weeks: ScoreWeek[] = [];
  for (let m = start; m <= thisMonday; m = addDays(m, 7)) {
    const items = live.filter((i) => weekStart(i.localDate) === m);
    const mine = items.filter((i) => counted.has(i));
    if (mine.length) {
      const sum = (xs: ScoreItem[], f: (i: ScoreItem) => number) => xs.reduce((n, i) => n + f(i), 0);
      const part = sum(mine, weight) / sum(items, weight); // part de la semaine déjà connue
      const target = (100 * sum(mine, (i) => weight(i) * kept(i))) / sum(mine, weight);
      empty = mine.some(isDone) ? 0 : empty + 1;
      if (empty <= MAX_EMPTY_WEEKS) score += (target > score ? UP : DOWN) * part * (target - score);
      lastCounted = mine.at(-1)!.localDate;
    }
    if (m >= readyFrom) weeks.push({ monday: m, score: Math.round(score) });
  }
  const now = weeks.at(-1)!.score;
  const before = weeks.find((w) => w.monday === addDays(thisMonday, -28));
  const delta = before ? now - before.score : null;
  const previous = weeks.at(-2)?.score ?? null;
  const move = delta ?? (previous === null ? 0 : now - previous);
  const status: ScoreStatus = empty > MAX_EMPTY_WEEKS ? 'paused'
    : lastCounted === null || lastCounted < addDays(today, -14) ? 'resting'
    : move >= 2 ? 'up' : move <= -2 ? 'down' : 'stable';
  return { ...base, status, score: now, delta, weeks: weeks.slice(-SHOWN_WEEKS), sessionsLeft: 0, needsSecondWeek: false };
}

/** Le score en un mot. */
export function scoreWord(score: number): string {
  return score < 25 ? 'Ça démarre' : score < 50 ? 'Ça se construit' : score < 75 ? 'Solide' : 'Très solide';
}

/** « +6 points en 4 semaines » : le sens est écrit, jamais porté par la couleur seule. */
export function scoreDeltaText(delta: number | null): string | null {
  if (delta === null) return null;
  if (delta === 0) return 'Stable sur 4 semaines';
  const n = Math.abs(delta);
  return `${delta > 0 ? '+' : '−'}${n} point${n > 1 ? 's' : ''} en 4 semaines`;
}

/** Une phrase d’encouragement, sans reproche ni pression ; la même information, à la troisième personne, pour le coach. */
export function scoreSentence(s: EnduranceScore, you: boolean): string {
  if (s.status === 'building') {
    const n = s.sessionsLeft;
    if (n) {
      const left = `Encore ${n} séance${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''}`;
      return `${left}${s.needsSecondWeek ? ', sur deux semaines au moins,' : ''} et ${you ? 'ton' : 'son'} score s’affiche ici.`;
    }
    return `${you ? 'Ton' : 'Son'} score s’affichera après une séance faite une autre semaine.`;
  }
  if (s.status === 'paused') return you ? 'En pause : ton score t’attend, il ne descend plus. Reprends quand tu es prêt·e, une séance suffit à le faire repartir.' : 'En pause : pas de séance faite depuis plus de deux semaines, le score ne descend plus.';
  if (s.status === 'resting') return you ? 'Période calme : ton score ne bouge pas.' : 'Période calme : rien à compter depuis deux semaines, le score ne bouge pas.';
  if (s.status === 'up') return you ? 'Il monte : ta régularité paie.' : 'En hausse : la régularité est là.';
  if (s.status === 'down') return you ? 'Il baisse un peu. Une séance suffit à le faire repartir.' : 'En légère baisse : une partie du programme n’est pas faite.';
  return you ? 'Il tient : continue à ton rythme.' : 'Stable : le rythme est tenu.';
}

/** Explication affichée sous le score, en phrases courtes. */
export function scoreRules(s: Pick<EnduranceScore, 'kind'>, you: boolean): string[] {
  const p = you ? { ton: 'ton', ta: 'ta', te: 'tu fais' } : { ton: 'son', ta: 'sa', te: 'l’élève fait' };
  return [
    `Chaque semaine, on regarde la part ${you ? 'de ton' : 'du'} programme que ${p.te}. Une longue séance compte plus qu’une courte.`,
    'Le score va de 0 à 100. Il monte quand le programme est suivi. Il descend deux fois moins vite.',
    'Faire plus que prévu ne rapporte rien. Le repos, les semaines légères et les séances annulées ou reportées ne coûtent rien.',
    'Une séance pas faite par fatigue, ou quand on n’est pas à 100 %, ne coûte rien. Après deux semaines d’arrêt, le score ne descend plus.',
    ...(s.kind === 'endurance' ? ['Le renforcement compte aussi, pour moitié.'] : []),
    `Il mesure ${p.ta} régularité. Il ne mesure ni la vitesse ni la santé, et ne se compare à personne d’autre.`,
  ];
}
