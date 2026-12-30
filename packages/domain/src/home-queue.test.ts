import { describe, expect, it } from 'vitest';
import { homeQueue, needLine, type QueueReview, type QueueTask } from './home-queue';

const who = (id: string, group = false) => ({ id, name: id, group });
const task = (rule: QueueTask['rule'], id: string, extra: Partial<QueueTask> = {}): QueueTask => ({ key: `${rule}:${id}`, rule, ref: id, dueOn: '2026-12-30', reason: 'Raison', who: who(id), ...extra });
const review = (id: string, extra: Partial<QueueReview> = {}): QueueReview => ({ id, title: 'Footing', resultState: 'completed', rpe: 4, words: null, ...extra });
const line = (r: QueueReview) => r.title ?? '';

describe('« Qui a besoin de toi » : une personne, une ligne', () => {
  it('regroupe retour, message et relance du même élève, le plus lourd d’abord', () => {
    const q = homeQueue(
      [task('message_reply', 'ana'), task('feedback_review', 'ana', { ref: 'r1' })],
      [review('r1', { rpe: 9 })],
      [{ athleteId: 'ana', name: 'ana', kind: 'missed', status: 'at_risk', reason: '2 séances sur 3' }], line);
    expect(q.people).toHaveLength(1);
    expect(q.people[0]!.needs.map((n) => n.tag)).toEqual(['Retour', 'Message', 'Manquées']);
    expect(q.people[0]).toMatchObject({ heavy: true, action: 'conversation', line: 'Footing' });
  });
  it('trie : pas à 100 %, retour lourd, message, relance, retour simple, rien de prévu', () => {
    const q = homeQueue(
      [task('feedback_review', 'simple', { ref: 'r1' }), task('no_upcoming', 'vide'), task('message_reply', 'message'), task('feedback_review', 'dur', { ref: 'r2' }), task('readiness_talk', 'forme')],
      [review('r1'), review('r2', { resultState: 'missed' })],
      [{ athleteId: 'relance', name: 'relance', kind: 'missed', status: 'at_risk', reason: '' }], line);
    expect(q.people.map((p) => p.id)).toEqual(['forme', 'dur', 'message', 'relance', 'simple', 'vide']);
    expect(q.people.map((p) => p.action)).toEqual(['open', 'review', 'conversation', 'relance', 'review', 'open']);
  });
  it('à gravité égale : le plus de signaux, puis l’échéance la plus ancienne', () => {
    const q = homeQueue([task('message_reply', 'b'), task('message_reply', 'a', { dueOn: '2026-12-27' }), task('message_reply', 'c'), task('no_upcoming', 'c')], [], [], line);
    expect(q.people.map((p) => p.id)).toEqual(['c', 'a', 'b']);
  });
  it('range à part ce qui n’est jamais pressé ; les encouragements et les tâches du coach n’y sont pas', () => {
    const q = homeQueue([task('profile_missing', 'a'), task('vma_missing', 'b'), task(null, 'c')], [], [{ athleteId: 'd', name: 'd', kind: 'bravo', status: 'on_track', reason: '' }], line);
    expect(q.people).toEqual([]);
    expect(q.quiet).toEqual(['profile_missing:a', 'vma_missing:b']);
  });
  it('cite les mots de l’élève plutôt que la raison', () => {
    expect(needLine('Message reçu, pas encore de réponse · « Merci ! Je décale ? »')).toBe('« Merci ! Je décale ? »');
    expect(needLine('Aucune séance publiée')).toBe('Aucune séance publiée');
  });
});
