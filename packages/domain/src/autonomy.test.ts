import { describe, expect, it } from 'vitest';
import { adjustmentChanges, adjustTriggers, autonomySchema, DEFAULT_AUTONOMY, triggerKey, type Autonomy } from './autonomy';
import type { WeekSession } from './week-proposals';

const on: Autonomy = { hard: { level: 'prepare', effortMin: 8, days: 2, cutPct: 20 }, missed: { level: 'suggest', count: 2 } };
const s = (id: string, localDate: string, minutes: number, locked = false): WeekSession => ({ id, revision: 1, localDate, title: 'Footing', sport: 'running', blocks: [], durationSeconds: minutes * 60, locked });

describe('règles d’autonomie', () => {
  it('éteintes par défaut, bornes chiffrées', () => {
    expect(adjustTriggers(DEFAULT_AUTONOMY, { hard: [{ resultId: 'r', localDate: '2026-12-07', title: 'x', rpe: 10 }], missedThisWeek: 4, monday: '2026-12-07' })).toEqual([]);
    expect(autonomySchema.safeParse({ ...on, hard: { ...on.hard, cutPct: 60 } }).success).toBe(false);
    expect(autonomySchema.safeParse({ ...on, hard: { ...on.hard, days: 0 } }).success).toBe(false);
  });

  it('déclencheurs : le retour le plus dur au-dessus du seuil, la semaine manquée au-delà du compte', () => {
    const t = adjustTriggers(on, { hard: [{ resultId: 'a', localDate: '2026-12-07', title: 'A', rpe: 7 }, { resultId: 'b', localDate: '2026-12-06', title: 'B', rpe: 9 }], missedThisWeek: 2, monday: '2026-12-07' });
    expect(t.map((x) => triggerKey('E', x))).toEqual(['hard:E:b', 'missed:E:2026-12-07']);
  });

  it('retour dur : seules les séances ouvertes des jours suivants raccourcissent', () => {
    const c = adjustmentChanges({ kind: 'hard', resultId: 'b', localDate: '2026-12-07', title: 'B', rpe: 9 }, on,
      [s('1', '2026-12-08', 50), s('2', '2026-12-09', 60, true), s('3', '2026-12-10', 60), s('4', '2026-12-11', 60)], '2026-12-08');
    expect(c.map((x) => x.id)).toEqual(['1', '3']);
    expect(c[0]!.after!.durationSeconds).toBe(40 * 60);
  });
});
