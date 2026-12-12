import { addDays, weekStart, type LocalDate } from './dates';
import type { WeekDotSession } from './week-dots';

/**
 * Décision 2026-12-08-audit-interface · Une ligne d’encouragement montrée à l’élève juste après son retour :
 * ses semaines complètes d’affilée, à lui seul, jamais comparé aux autres. Mêmes règles que la régularité (D-043) :
 * séances publiées et non annulées ; faite = réalisée ou en partie. Une semaine est complète quand toutes ses séances
 * sont faites ; une semaine sans séance (repos, vacances) ne compte pas et ne casse pas la série.
 */
export interface Streak {
  /** Semaines complètes d’affilée, la semaine en cours comprise si elle est déjà complète. */
  weeks: number;
  /** Cette semaine : séances faites, et séances dont la date est passée ou aujourd’hui. */
  done: number; due: number; total: number;
  thisWeekComplete: boolean;
  text: string | null;
}

/** Semaines regardées en arrière au plus : au-delà, la ligne dit « 12 semaines » (STREAK_MAX_WEEKS). */
export const STREAK_MAX_WEEKS = 12;

const isDone = (s: WeekDotSession) => s.state === 'completed' || s.state === 'partial';

export function streak(today: LocalDate, sessions: WeekDotSession[]): Streak {
  const monday = weekStart(today);
  const inWeek = (m: LocalDate) => sessions.filter((s) => s.localDate >= m && s.localDate <= addDays(m, 6));
  const current = inWeek(monday);
  const done = current.filter(isDone).length;
  const due = current.filter((s) => s.localDate <= today).length;
  const thisWeekComplete = current.length > 0 && done === current.length;
  let weeks = thisWeekComplete ? 1 : 0;
  for (let i = 1; i <= STREAK_MAX_WEEKS; i++) {
    const week = inWeek(addDays(monday, -7 * i));
    if (!week.length) continue;
    if (!week.every(isDone)) break;
    weeks++;
  }
  weeks = Math.min(weeks, STREAK_MAX_WEEKS);
  const run = `${weeks} semaines complètes d’affilée`;
  let text: string | null = null;
  if (thisWeekComplete) text = weeks > 1 ? `Semaine complète · ${run}` : 'Semaine complète';
  else if (done) text = `${done} séance${done > 1 ? 's' : ''} faite${done > 1 ? 's' : ''} sur ${current.length} cette semaine${weeks > 1 ? ` · ${run}` : ''}`;
  return { weeks, done, due, total: current.length, thisWeekComplete, text };
}
