import { describe, expect, it } from 'vitest';
import { briefUserMessage } from './ai-brief';
import { DEFAULT_AUTONOMY } from './autonomy';
import { defaultAutonomyFor, packFocus, packsOf, PACKS } from './packs';
import { modulesOf } from './sports';

describe('packs métier', () => {
  it('suivent les modules de l’espace ; bornes du pack seul, sinon endurance', () => {
    expect(packsOf({ endurance: true, strength: false })).toEqual(['endurance']);
    expect(packsOf({ endurance: true, strength: true })).toEqual(['endurance', 'strength']);
    // Décision 2026-12-08-specialites-fitness : le pack hybride suit les sports cochés.
    expect(packsOf(modulesOf(['hyrox', 'crossfit']))).toEqual(['hybrid']);
    expect(packsOf(modulesOf(['strength', 'fitness', 'running']))).toEqual(['endurance', 'strength', 'hybrid']);
    expect(defaultAutonomyFor(modulesOf(['crossfit']))).toEqual(PACKS.hybrid.autonomy);
    expect(defaultAutonomyFor({ endurance: false, strength: true })).toEqual(PACKS.strength.autonomy);
    expect(defaultAutonomyFor({ endurance: true, strength: true })).toEqual(DEFAULT_AUTONOMY);
    expect(Object.values(PACKS).every((p) => p.autonomy.hard.level === 'off' && p.autonomy.missed.level === 'off')).toBe(true);
  });

  it('la spécialité est dite à l’IA dans le brief', () => {
    const msg = briefUserMessage({ weekday: 'Mardi 8 décembre', athletes: [], others: 0, focus: packFocus({ endurance: false, strength: true }) });
    expect(msg).toMatch(/^Spécialité du coach : musculation et préparation physique/);
  });
});
