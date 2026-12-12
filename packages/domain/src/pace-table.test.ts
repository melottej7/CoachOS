import { describe, expect, it } from 'vitest';
import { formatSplit, paceTable, PACE_TABLE_DISTANCES_M, PACE_TABLE_PERCENTS } from './pace-table';

describe('tableau d’allures', () => {
  it('donne les temps de passage d’une VMA de 19 km/h', () => {
    const rows = paceTable(19);
    expect(rows).toHaveLength(PACE_TABLE_PERCENTS.length);
    const full = rows.find((r) => r.percent === 100)!;
    expect(full.kmh).toBe(19);
    expect(formatSplit(full.splits[PACE_TABLE_DISTANCES_M.indexOf(100)]!)).toBe('0:19');
    expect(formatSplit(full.splits[PACE_TABLE_DISTANCES_M.indexOf(400)]!)).toBe('1:16');
    expect(formatSplit(full.splits[PACE_TABLE_DISTANCES_M.indexOf(1000)]!)).toBe('3:09');
    expect(formatSplit(full.secPerKm)).toBe('3:09');
    const easy = rows.find((r) => r.percent === 60)!;
    expect(formatSplit(easy.splits[PACE_TABLE_DISTANCES_M.indexOf(1000)]!)).toBe('5:16');
  });
  it('ne donne rien sans VMA plausible', () => {
    expect(paceTable(null)).toEqual([]);
    expect(paceTable(3)).toEqual([]);
    expect(paceTable(Number.NaN)).toEqual([]);
  });
});
