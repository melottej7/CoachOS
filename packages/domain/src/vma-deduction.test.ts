import { describe, expect, it } from 'vitest';
import { deduceVma, parseNotation, sessionView, type Performance } from './index';

// D-266 · La VMA prise dans ce que l’élève a transmis, déduite si elle n’est pas donnée ; la distance d’une séance en minutes.
const today = '2026-12-07';
const perf = (p: Partial<Performance>): Performance => ({ id: 'p', sport: 'running', kind: 'race', name: null, distanceM: 10000, durationS: 2790, doneOn: '2026-10-12', ...p });

describe('VMA déduite (D-266)', () => {
  it('la VMA fixée par le coach passe avant tout', () => {
    expect(deduceVma({ fixed: 15, performances: [perf({})], bilan: { refRunDistance: '5k', refRunSeconds: 1500 }, runs: [], today })).toEqual({ vmaKmh: 15, origin: 'fixed', from: null });
  });

  it('puis le meilleur résultat de l’année (course ou test), avec sa source en clair', () => {
    const v = deduceVma({ fixed: null, today, bilan: null, runs: [], performances: [
      perf({ distanceM: 10000, durationS: 2790, name: '10 km de Namur' }), // 46 min 30 s
      perf({ distanceM: 5000, durationS: 1500, doneOn: '2025-06-01' }), // plus d’un an : ignoré
      perf({ sport: 'cycling', distanceM: 40000, durationS: 3600 }),
    ] });
    expect(v?.origin).toBe('performance');
    expect(v!.vmaKmh).toBeGreaterThan(13.5);
    expect(v!.vmaKmh).toBeLessThan(15.5);
    expect(v!.from).toBe('10 km de Namur, 10 km en 46 min 30 s (12 oct.)');
  });

  it('sinon le repère du bilan (chrono récent ou test de 6 minutes)', () => {
    const v = deduceVma({ fixed: null, performances: [], runs: [], today, bilan: { refRunDistance: 'test6', refRunTestM: 1400, refAge: 'lt3m' } });
    expect(v).toMatchObject({ vmaKmh: 14, origin: 'bilan' });
    expect(v!.from).toMatch(/^Test de 6 minutes : 1400 m/);
  });

  it('sinon l’allure de ses sorties réalisées depuis 4 mois (≈ 70 % de la VMA)', () => {
    const runs = [
      { meters: 8000, seconds: 2880, on: '2026-11-30' }, // 10 km/h
      { meters: 10000, seconds: 3600, on: '2026-11-20' }, // 10 km/h
      { meters: 6000, seconds: 2400, on: '2026-11-10' }, // 9 km/h
      { meters: 1500, seconds: 600, on: '2026-11-28' }, // trop court
      { meters: 12000, seconds: 3600, on: '2026-06-01' }, // trop ancien
    ];
    const v = deduceVma({ fixed: null, performances: [], bilan: null, runs, today });
    expect(v).toMatchObject({ vmaKmh: 14.3, origin: 'sessions' });
    expect(v!.from).toBe('3 sorties réalisées, 6:00/km en moyenne');
  });

  it('rien de transmis : pas de VMA inventée', () => {
    expect(deduceVma({ fixed: null, performances: [], bilan: null, runs: [], today })).toBeNull();
    expect(deduceVma({ fixed: null, performances: [], bilan: { refRunDistance: null }, runs: [], today })).toBeNull();
  });
});

describe('distance d’une séance en minutes (D-266, séance de Laura)', () => {
  const blocks = parseNotation("20' Z2 + 8×(3' Z5 + 200m Z1) + 10' Z1", 'running').blocks;

  it('sans VMA : « au moins », jamais 1,6 km « environ »', () => {
    const v = sessionView(blocks, 'running', undefined, null);
    expect(v.km).toBe('1,6 km');
    expect(v.kmAtLeast).toBe(true);
    expect(v.minutes).toBe(54);
    expect(v.minutesAtLeast).toBe(true);
  });

  it('avec une VMA déduite : toute la séance compte, les allures cibles restent celles de la VMA fixée', () => {
    const v = sessionView(blocks, 'running', undefined, null, { vmaKmh: 14, ftpW: null, cssSecPer100: null });
    const km = Number(v.km!.replace(' km', '').replace(',', '.'));
    expect(km).toBeGreaterThan(9);
    expect(km).toBeLessThan(13);
    expect(v.kmAtLeast).toBe(false);
    expect(v.kmApprox).toBe(true);
    expect(v.minutes!).toBeGreaterThan(60);
    expect(v.minutesAtLeast).toBe(false);
    // Pas de VMA fixée : pas d’allure chiffrée inventée dans les lignes.
    expect(v.rows.some((r) => r.target?.endsWith('/km'))).toBe(false);
  });
});
