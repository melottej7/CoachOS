import { describe, expect, it } from 'vitest';
import { CHANGES, DIFFICULTIES, saveFeedbackSchema } from './feedback';
import { QUICK_REPLIES, QUICK_REPLIES_PARTIAL, quickRepliesFor } from './messages';
import { effortGap, QUICK_CHANGES, QUICK_REASONS, quickFeedbackBody, sessionIntent } from './quick-feedback';
import type { Block } from './structure';

const step = (phase: string, intensity: object): Block => ({ type: 'step', phase, sport: null, measure: { kind: 'time', seconds: 600 }, intensity, cadence: null, note: null } as unknown as Block);

describe('intention de séance et écart de ressenti (D-039)', () => {
  it('prend l’intensité la plus haute des blocs de travail, répétitions comprises', () => {
    const easy = [step('warmup', { kind: 'zone', zone: 1 }), step('work', { kind: 'zone', zone: 2 })];
    expect(sessionIntent(easy)).toBe('easy');
    const intervals: Block[] = [step('warmup', { kind: 'zone', zone: 2 }), { type: 'repeat', times: 6, steps: [step('work', { kind: 'zone', zone: 6 }), step('recovery', { kind: 'zone', zone: 1 })] }];
    expect(sessionIntent(intervals)).toBe('hard');
    expect(sessionIntent([step('work', { kind: 'rpe', min: 5, max: 6 })])).toBe('moderate');
    expect(sessionIntent([step('work', { kind: 'none' })])).toBeNull();
    expect(sessionIntent([])).toBeNull();
  });

  it('compare le ressenti à l’intention', () => {
    expect(effortGap('easy', 8)).toBe(1);
    expect(effortGap('easy', 4)).toBe(0);
    expect(effortGap('hard', 4)).toBe(-1);
    expect(effortGap(null, 8)).toBeNull();
    expect(effortGap('easy', null)).toBeNull();
  });

  it('le retour rapide est un retour valide, sans ressenti pour une séance pas faite', () => {
    expect(saveFeedbackSchema.safeParse(quickFeedbackBody(2, 'completed', 6)).success).toBe(true);
    expect(saveFeedbackSchema.safeParse(quickFeedbackBody(1, 'partial', null)).success).toBe(true);
    expect(quickFeedbackBody(1, 'missed', 8).rpe).toBeNull();
    expect(saveFeedbackSchema.safeParse(quickFeedbackBody(1, 'missed', 8)).success).toBe(true);
  });

  it('D-212 : « En partie » et « Pas faite » disent pourquoi en un toucher, « Faite » ne porte rien', () => {
    const partial = quickFeedbackBody(1, 'partial', 6, { difficulties: ['time', 'time'], changes: ['shorter'] });
    expect(saveFeedbackSchema.safeParse(partial).success).toBe(true);
    expect(partial.difficulties).toEqual(['time']);
    expect(partial.changes).toEqual(['shorter']);
    // Une séance pas faite ne décrit pas ce qui a changé (le schéma le refuserait) ; la raison reste.
    const missed = quickFeedbackBody(1, 'missed', null, { difficulties: ['fatigue'], changes: ['stopped'] });
    expect(saveFeedbackSchema.safeParse(missed).success).toBe(true);
    expect(missed.difficulties).toEqual(['fatigue']);
    expect(missed.changes).toEqual([]);
    const done = quickFeedbackBody(1, 'completed', 4, { difficulties: ['weather'], changes: ['easier'] });
    expect(done.difficulties).toEqual([]);
    expect(done.changes).toEqual([]);
    expect(QUICK_REASONS.every((r) => (DIFFICULTIES as readonly string[]).includes(r))).toBe(true);
    expect(QUICK_CHANGES.every((c) => (CHANGES as readonly string[]).includes(c))).toBe(true);
  });

  it('D-212 : les réponses rapides du coach suivent l’état du retour (jamais « Bravo » sous une séance pas faite)', () => {
    expect(quickRepliesFor('completed')).toBe(QUICK_REPLIES);
    expect(quickRepliesFor(null)).toBe(QUICK_REPLIES);
    expect(quickRepliesFor('partial').some((q) => q.startsWith('Bravo'))).toBe(false);
    expect(quickRepliesFor('missed').some((q) => q.startsWith('Bravo') || q.startsWith('Bien joué'))).toBe(false);
    expect(quickRepliesFor('postponed')).toBe(quickRepliesFor('missed'));
    expect(quickRepliesFor('missed').some((q) => q.startsWith('Qu’est-ce qui'))).toBe(true);
    expect(quickRepliesFor('missed', true).some((q) => q.startsWith('Qu’est-ce qui'))).toBe(false);
    expect(quickRepliesFor('partial', true).length).toBe(QUICK_REPLIES_PARTIAL.length - 1);
    expect(quickRepliesFor('completed', true)).toBe(QUICK_REPLIES);
  });
});
