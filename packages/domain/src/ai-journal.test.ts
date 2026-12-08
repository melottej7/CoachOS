import { describe, expect, it } from 'vitest';
import { aiChangeItems, aiChangeKind, canUndoAt, undoDecision } from './ai-journal';

describe('journal des changements de l’IA', () => {
  it('retrouve les séances de l’élève dans un programme ou un ajustement', () => {
    const output = { saved: [{ athleteId: 'a', workoutId: 'w1' }, { athleteId: 'b', workoutId: 'w2' }] };
    expect(aiChangeItems('program', output, 'a')).toEqual([{ athleteId: 'a', workoutId: 'w1', before: null, after: 1 }]);
    expect(aiChangeItems('adaptation', { applied: [{ athleteId: 'a', workoutId: 'w3', before: 2, after: 3 }] }, 'a')).toHaveLength(1);
    expect(aiChangeItems('adaptation', {}, 'a')).toEqual([]);
    expect(aiChangeKind('program', {})).toBe('program');
    expect(aiChangeKind('adaptation', { kind: 'assistant' })).toBe('assistant');
  });

  it('annulable 7 jours ; jamais une séance faite ou modifiée depuis', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    expect(canUndoAt(new Date('2026-12-02T12:00:00Z'), now)).toBe(true);
    expect(canUndoAt(new Date('2026-12-01T11:00:00Z'), now)).toBe(false);
    const item = { athleteId: 'a', workoutId: 'w', before: null, after: 1 };
    expect(undoDecision(item, { workingRevision: 1, hasResult: false })).toBe('undo');
    expect(undoDecision(item, { workingRevision: 1, hasResult: true })).toBe('done');
    expect(undoDecision(item, { workingRevision: 2, hasResult: false })).toBe('changed');
  });
});
