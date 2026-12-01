import { coachosSession } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';

/**
 * D-214 · Avant d’ouvrir une séance CoachOS pour un élève, ses exercices rejoignent la bibliothèque du coach (dessin,
 * conseils de position) pour que la séance s’y relie. Un échec n’empêche rien : l’exercice reste écrit par son nom.
 */
export async function prepareCoachos(wid: string, id: string): Promise<void> {
  const s = coachosSession(id);
  if (!s?.keys.length) return;
  await mutate('POST', `/api/v1/workspaces/${wid}/exercises/machines`, { keys: s.keys }, newKey());
}
