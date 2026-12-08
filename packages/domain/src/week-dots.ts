import { addDays, weekStart, type LocalDate } from './dates';
import type { ResultState } from './feedback';

/**
 * La semaine d’un élève en sept pastilles (analyse concurrentielle du 8 décembre 2026) : le coach voit d’un coup d’œil,
 * pour tout son effectif, ce qui est fait, manqué, sans nouvelle ou encore à venir. Mêmes règles que la régularité (D-043) :
 * seules comptent les séances publiées et non annulées.
 */
export type WeekDotState = 'none' | 'planned' | 'done' | 'partial' | 'missed' | 'silent';

export interface WeekDotSession { localDate: LocalDate; state: ResultState | null }
export interface WeekDot { date: LocalDate; state: WeekDotState; sessions: number }
export interface WeekDots { days: WeekDot[]; due: number; done: number; silent: number; upcoming: number; text: string }

export const WEEK_DOT_LABELS: Record<WeekDotState, string> = {
  none: 'rien de prévu', planned: 'à venir', done: 'faite', partial: 'faite en partie', missed: 'non faite', silent: 'sans nouvelle',
};

/** D’un jour à plusieurs séances, on montre ce qui demande le plus l’attention du coach. */
const ORDER: WeekDotState[] = ['silent', 'missed', 'partial', 'done', 'planned'];

function sessionState(s: WeekDotSession, today: LocalDate): WeekDotState {
  if (s.state === 'completed') return 'done';
  if (s.state === 'partial') return 'partial';
  if (s.state === 'missed' || s.state === 'postponed') return 'missed';
  // Sans retour : la séance du jour n’est pas encore en retard.
  return s.localDate < today ? 'silent' : 'planned';
}

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export function weekDots(today: LocalDate, sessions: WeekDotSession[]): WeekDots {
  const monday = weekStart(today);
  const sunday = addDays(monday, 6);
  const inWeek = sessions.filter((s) => s.localDate >= monday && s.localDate <= sunday);
  const states = inWeek.map((s) => ({ date: s.localDate, state: sessionState(s, today) }));
  const days: WeekDot[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const here = states.filter((x) => x.date === date);
    return { date, state: ORDER.find((o) => here.some((x) => x.state === o)) ?? 'none', sessions: here.length };
  });
  const count = (...k: WeekDotState[]) => states.filter((x) => k.includes(x.state)).length;
  const upcoming = count('planned');
  const due = states.length - upcoming;
  const done = count('done', 'partial');
  const silent = count('silent');
  const missed = count('missed');
  const parts: string[] = [];
  if (!states.length) parts.push('aucune séance publiée cette semaine');
  else {
    if (due) parts.push(`${done} faite${done > 1 ? 's' : ''} sur ${due}`);
    if (silent) parts.push(`${silent} sans nouvelle`);
    if (missed) parts.push(`${missed} non faite${missed > 1 ? 's' : ''}`);
    if (upcoming) parts.push(`${upcoming} à venir`);
  }
  return { days, due, done, silent, upcoming, text: parts.join(' · ') };
}

/** Phrase lue par un lecteur d’écran : la même information que les pastilles, jour par jour. */
export function weekDotsSentence(w: WeekDots): string {
  const named = w.days.map((d, i) => (d.state === 'none' ? null : `${DAY_NAMES[i]} ${WEEK_DOT_LABELS[d.state]}`)).filter(Boolean);
  return named.length ? `Cette semaine : ${named.join(', ')}.` : 'Cette semaine : aucune séance publiée.';
}
