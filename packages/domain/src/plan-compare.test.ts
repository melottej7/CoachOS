import { describe, expect, it } from 'vitest';
import { parseNotation } from './notation';
import { compareToPlan } from './plan-compare';
import type { Block } from './structure';

const run = (t: string) => parseNotation(t, 'running').blocks as Block[];
const refs = { vmaKmh: 14.4 };

describe('compareToPlan', () => {
  it('footing 45 min Z2 : durée, distance, allure et cible de la zone', () => {
    const c = compareToPlan({ blocks: run("45' Z2"), sport: 'running', refs }, { seconds: 42 * 60, meters: 7100 })!;
    expect(c.rows.map((r) => r.key)).toEqual(['duration', 'distance', 'pace']);
    const d = c.rows[0]!;
    expect(d.planned).toBe(2700);
    expect(d.delta).toBe(-180);
    expect(d.tone).toBe('ok');
    expect(c.target).not.toBeNull();
    expect(c.target!.share).toBe(1);
    expect(c.target!.done).toBe(Math.round(2520 / 7.1));
    expect(c.target!.fast).toBeLessThan(c.target!.slow);
  });

  it('signale une allure plus rapide que la cible', () => {
    const c = compareToPlan({ blocks: run("45' Z2"), sport: 'running', refs }, { seconds: 45 * 60, meters: 10_000 })!;
    expect(c.target!.verdict).toBe('faster');
    expect(c.target!.by).toBeGreaterThan(0);
    expect(c.rows.find((r) => r.key === 'distance')!.tone).toBe('over');
  });

  it('pas de cible quand aucun effort ne domine (fractionné), mais les totaux se comparent', () => {
    const c = compareToPlan({ blocks: run("15' Z1 + 5×(3' Z5 + R2') + 10' Z1"), sport: 'running', refs }, { seconds: 3000, meters: 9000 })!;
    expect(c.target).toBeNull();
    expect(c.rows.some((r) => r.key === 'duration')).toBe(true);
  });

  it('sans VMA : ni distance prévue ni cible ; sans réalisé chiffré : rien', () => {
    const c = compareToPlan({ blocks: run("45' Z2"), sport: 'running' }, { seconds: 2600, meters: 7000 })!;
    expect(c.rows.map((r) => r.key)).toEqual(['duration']);
    expect(c.target).toBeNull();
    expect(compareToPlan({ blocks: run("45' Z2"), sport: 'running', refs }, { seconds: null, meters: null })).toBeNull();
  });

  it('vélo : pas d’allure en min/km', () => {
    const c = compareToPlan({ blocks: parseNotation("60' Z2", 'cycling').blocks as Block[], sport: 'cycling', refs }, { seconds: 3600, meters: 30_000 })!;
    expect(c.rows.some((r) => r.key === 'pace')).toBe(false);
    expect(c.target).toBeNull();
  });
});

describe('compareToPlan sans structure', () => {
  it('la durée déclarée de la séance sert de prévu', () => {
    const c = compareToPlan({ blocks: [], sport: 'running', seconds: 2400 }, { seconds: 2520, meters: 7100 })!;
    expect(c.rows.map((r) => r.key)).toEqual(['duration']);
    expect(c.rows[0]!.planned).toBe(2400);
  });
});
