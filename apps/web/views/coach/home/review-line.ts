import { effortWord, RESULT_STATE_LABELS } from '@coachos/domain';
import type { ReviewRow } from '@/server/repo/coach';

/** La phrase du retour, avec les mots de l’élève : « Dur · « J’ai ralenti dans la côte… » ». Aucune IA. */
export function reviewLine(r: Pick<ReviewRow, 'resultState' | 'rpe' | 'excerpt'>): string {
  const parts = [r.resultState ? RESULT_STATE_LABELS[r.resultState] : null, r.rpe !== null ? effortWord(r.rpe) : null].filter(Boolean);
  const words = r.excerpt ? `« ${r.excerpt.length >= 160 ? `${r.excerpt.trimEnd()}…` : r.excerpt} »` : null;
  return [...parts, words].filter(Boolean).join(' · ');
}
