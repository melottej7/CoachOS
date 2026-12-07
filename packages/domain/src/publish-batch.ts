import { formatShortDate, formatWeekday, weekStart, type LocalDate } from './dates';

/**
 * D-269 · Publier des brouillons : une séance, la semaine affichée ou tout le programme d’un élève.
 * Libellés de la confirmation : combien, quoi (brouillons, modifications), sur quelles dates.
 */
export interface PendingPublication { localDate: LocalDate; changed: boolean }

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n > 1 ? many : word}`;

/** « 4 brouillons », « 3 brouillons et 1 modification », « 2 modifications » (séance déjà publiée, changée ou annulée). */
export function pendingCountLabel(items: readonly PendingPublication[]): string {
  const changes = items.filter((i) => i.changed).length;
  const drafts = items.length - changes;
  if (!changes) return plural(drafts, 'brouillon');
  if (!drafts) return plural(changes, 'modification');
  return `${plural(drafts, 'brouillon')} et ${plural(changes, 'modification')}`;
}

/** Pour un bouton : « 4 brouillons » s’il n’y a que des brouillons, sinon « 5 séances » (le détail vient à la confirmation). */
export function pendingShortLabel(items: readonly PendingPublication[]): string {
  return items.some((i) => i.changed) ? plural(items.length, 'séance') : plural(items.length, 'brouillon');
}

/** « mar. 15 déc. » */
export const shortDay = (d: LocalDate) => `${formatWeekday(d).toLowerCase()} ${formatShortDate(d)}`;

/** « le jeu. 17 déc. » ou « du mar. 15 déc. au dim. 20 déc. » (dates triées ou non). */
export function pendingSpanLabel(items: readonly PendingPublication[]): string {
  if (!items.length) return '';
  const dates = items.map((i) => i.localDate).sort();
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  return first === last ? `le ${shortDay(first)}` : `du ${shortDay(first)} au ${shortDay(last)}`;
}

/** Les séances regroupées par semaine (lundi), dans l’ordre des jours. */
export function pendingByWeek<T extends PendingPublication>(items: readonly T[]): { monday: LocalDate; items: T[] }[] {
  const weeks = new Map<LocalDate, T[]>();
  for (const i of [...items].sort((a, b) => (a.localDate < b.localDate ? -1 : a.localDate > b.localDate ? 1 : 0))) {
    const m = weekStart(i.localDate);
    weeks.set(m, [...(weeks.get(m) ?? []), i]);
  }
  return [...weeks].map(([monday, list]) => ({ monday, items: list }));
}
