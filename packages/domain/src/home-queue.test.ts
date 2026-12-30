import { describe, expect, it } from 'vitest';
import { attentionOf, homeQueue, needLine, type QueueReview, type QueueTask } from './home-queue';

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

describe('« Urgent » se mérite (décision 2026-12-30-dossier-et-eleves)', () => {
  const today = '2026-12-30';
  const auto = (rule: 'feedback_review' | 'message_reply' | 'profile_missing' | 'vma_missing' | 'invite_pending' | 'readiness_talk' | 'no_upcoming', dueOn: string | null = null) => ({ rule, priority: 2, dueOn });
  const calm = { status: 'on_track', relance: null, waitingSince: null } as const;

  it('un message et un retour du jour à lire : à suivre, avec les mots de l’Accueil', () => {
    expect(attentionOf([auto('feedback_review', '2027-01-01'), auto('message_reply', '2026-12-31'), auto('profile_missing')], calm, 0, today)).toEqual({ level: 'À suivre', tags: ['Message', 'Retour'] });
  });
  it('questionnaire, VMA, invitation : jamais pressés, l’élève est à jour', () => {
    expect(attentionOf([auto('profile_missing'), auto('vma_missing'), auto('invite_pending', '2026-12-01')], null, 0, today)).toEqual({ level: 'À jour', tags: [] });
  });
  it('en retard, pas à 100 %, retour lourd ou tâche prioritaire : urgent', () => {
    expect(attentionOf([auto('feedback_review', '2026-12-29')], calm, 0, today).level).toBe('Urgent');
    expect(attentionOf([auto('readiness_talk', '2027-01-02')], calm, 0, today).level).toBe('Urgent');
    expect(attentionOf([auto('message_reply', today), auto('feedback_review', today)], calm, 1, today)).toEqual({ level: 'Urgent', tags: ['Retour', 'Message'] });
    expect(attentionOf([{ rule: null, priority: 3, dueOn: null }], calm, 0, today)).toEqual({ level: 'Urgent', tags: ['Tâche'] });
    expect(attentionOf([{ rule: null, priority: 1, dueOn: '2027-01-10' }], calm, 0, today).level).toBe('À suivre');
  });
  it('un élève qui décroche : urgent tant qu’on ne l’a pas relancé, à suivre ensuite', () => {
    expect(attentionOf([], { status: 'at_risk', relance: 'missed', waitingSince: null }, 0, today)).toEqual({ level: 'Urgent', tags: ['Manquées'] });
    expect(attentionOf([], { status: 'at_risk', relance: 'missed', waitingSince: '2026-12-29' }, 0, today)).toEqual({ level: 'À suivre', tags: [] });
    expect(attentionOf([], { status: 'watch', relance: 'no_feedback', waitingSince: null }, 0, today)).toEqual({ level: 'À suivre', tags: ['Retour attendu'] });
    expect(attentionOf([], { status: 'on_track', relance: 'bravo', waitingSince: null }, 0, today).level).toBe('À jour');
  });
});
