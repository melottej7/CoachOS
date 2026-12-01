// D-221 : ranger d’un geste. Déplacer un exercice dans une séance type, renommer sur place, lâcher une séance sur un autre jour.

/** Déplace l’élément `from` à la place `to` ; hors limites ou même place : une copie inchangée. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from === to || from < 0 || to < 0 || from >= out.length || to >= out.length) return out;
  out.splice(to, 0, out.splice(from, 1)[0]!);
  return out;
}

/** Nouveau titre d’une séance : espaces réduits, 120 caractères au plus ; null s’il est vide ou ne change rien. */
export function cleanTitle(current: string, next: string): string | null {
  const t = next.replace(/\s+/g, ' ').trim().slice(0, 120).trim();
  return t && t !== current ? t : null;
}

/**
 * Que faire d’une séance lâchée sur un jour du calendrier : rien (même jour, annulée), la déplacer, ou la copier
 * (touche Option ou Alt tenue, ou séance déjà renseignée par l’élève : elle reste à sa date, D-158).
 */
export function dropAction(card: { localDate: string; canceled: boolean; done: boolean }, day: string, copyKey = false): 'none' | 'move' | 'copy' {
  if (card.canceled || day === card.localDate) return 'none';
  return copyKey || card.done ? 'copy' : 'move';
}

/** Choix rapides de « Déplacer au… » : les autres jours de la semaine affichée, dans l’ordre. */
export function otherDays(days: readonly string[], from: string): string[] {
  return days.filter((d) => d !== from);
}
