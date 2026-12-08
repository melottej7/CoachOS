import { describe, expect, it } from 'vitest';
import { isPendingDraft, prepPublishSchema, weekPrepState, type PrepSession } from './week-prep';

const s = (x: Partial<PrepSession> = {}): PrepSession => ({ id: crypto.randomUUID(), workingRevision: 1, publishedRevision: 1, canceled: false, ...x });

describe('préparer la semaine', () => {
  it('range chaque élève dans un seul état', () => {
    expect(weekPrepState({ needsLook: true, sessions: [s()] })).toBe('look');
    expect(weekPrepState({ needsLook: false, sessions: [] })).toBe('empty');
    expect(weekPrepState({ needsLook: false, sessions: [s({ canceled: true })] })).toBe('empty');
    expect(weekPrepState({ needsLook: false, sessions: [s(), s({ publishedRevision: null })] })).toBe('draft');
    expect(weekPrepState({ needsLook: false, sessions: [s({ workingRevision: 2 })] })).toBe('draft');
    expect(weekPrepState({ needsLook: false, sessions: [s(), s()] })).toBe('ready');
  });

  it('un brouillon retiré avant toute publication n’est pas à publier', () => {
    expect(isPendingDraft(s({ publishedRevision: null, canceled: true }))).toBe(false);
    expect(isPendingDraft(s({ publishedRevision: 1, workingRevision: 2, canceled: true }))).toBe(true);
  });

  it('refuse un lot vide ou un champ en trop', () => {
    expect(prepPublishSchema.safeParse({ items: [] }).success).toBe(false);
    expect(prepPublishSchema.safeParse({ items: [{ athleteId: crypto.randomUUID(), changes: [{ id: crypto.randomUUID(), revision: 1 }] }], x: 1 }).success).toBe(false);
  });
});
