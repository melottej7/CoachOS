/**
 * Décision 2026-12-08-journal-ia · Le journal des changements faits avec l’IA, dans le dossier de l’élève : ce que l’IA a
 * écrit ou modifié dans son calendrier, quand, et un bouton « Annuler » pendant 7 jours. Une séance faite, ou modifiée
 * par le coach depuis, est gardée telle quelle : l’annulation ne défait jamais le travail de l’élève ou du coach.
 */
export const AI_UNDO_DAYS = 7;
export const AI_JOURNAL_DAYS = 30;

/** Une séance touchée : `before` null = créée par ce changement ; sinon la révision d’avant. `after` = la révision écrite. */
export interface AiChangeItem { athleteId: string; workoutId: string; before: number | null; after: number }

export type AiChangeKind = 'program' | 'adjustment' | 'assistant';
export const AI_CHANGE_LABELS: Record<AiChangeKind, string> = {
  program: 'Programme écrit avec l’IA', adjustment: 'Ajustement proposé par l’IA', assistant: 'Demandé à l’assistant',
};

/** Les séances de cet élève dans la sortie gardée au journal (programme : `saved` ; autres : `applied`). */
export function aiChangeItems(module: string, output: Record<string, unknown>, athleteId: string): AiChangeItem[] {
  if (module === 'program') {
    const saved = Array.isArray(output.saved) ? output.saved as { athleteId: string; workoutId: string }[] : [];
    return saved.filter((x) => x.athleteId === athleteId).map((x) => ({ athleteId, workoutId: x.workoutId, before: null, after: 1 }));
  }
  const applied = Array.isArray(output.applied) ? output.applied as AiChangeItem[] : [];
  return applied.filter((x) => x.athleteId === athleteId);
}

export function aiChangeKind(module: string, output: Record<string, unknown>): AiChangeKind {
  if (module === 'program') return 'program';
  return output.kind === 'assistant' ? 'assistant' : 'adjustment';
}

/** Encore annulable : moins de 7 jours depuis le changement. */
export const canUndoAt = (at: Date, now: Date) => now.getTime() - at.getTime() < AI_UNDO_DAYS * 86_400_000;

export type UndoDecision = 'undo' | 'done' | 'changed';
export const UNDO_KEPT_LABELS: Record<Exclude<UndoDecision, 'undo'>, string> = {
  done: 'déjà faite par l’élève', changed: 'modifiée depuis',
};

/** Pour une séance : on annule seulement si elle n’a pas de retour et si personne ne l’a modifiée depuis. */
export function undoDecision(item: AiChangeItem, row: { workingRevision: number; hasResult: boolean }): UndoDecision {
  if (row.hasResult) return 'done';
  if (row.workingRevision !== item.after) return 'changed';
  return 'undo';
}
