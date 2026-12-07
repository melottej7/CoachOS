import { describe, expect, it } from 'vitest';
import { bilanEstimates, describeReference } from './bilan-references';
import { deduceVma } from './vma-deduction';

// D-280 : un marathon déclaré au bilan donne une VMA (ramené au semi par Riegel), reprise par la déduction de D-266.
describe('VMA d’après le bilan', () => {
  const marathon = { refRunDistance: 'marathon' as const, refRunSeconds: 3 * 3600 + 26 * 60, refAge: 'lt3m' as const };
  it('marathon en 3:26:00', () => {
    const v = bilanEstimates(marathon).vmaKmh;
    expect(v).not.toBeNull();
    expect(v!).toBeGreaterThan(14);
    expect(v!).toBeLessThan(16.5);
    expect(describeReference(marathon)).toMatch(/^Marathon en 3 h 26/);
  });
  it('sans VMA fixée ni résultat, la déduction prend le bilan', () => {
    const d = deduceVma({ fixed: null, performances: [], bilan: marathon, runs: [], today: '2026-12-07' });
    expect(d?.origin).toBe('bilan');
    expect(d?.vmaKmh).toBe(bilanEstimates(marathon).vmaKmh);
  });
});
