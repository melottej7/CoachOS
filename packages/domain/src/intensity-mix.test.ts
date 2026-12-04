import { describe, expect, it } from 'vitest';
import { intensityMix, parseNotation } from './index';

// D-243 : part de l’intensité d’une séance, pour colorer le volume d’un programme par semaine.

describe('part de l’intensité (D-243)', () => {
  const mix = (t: string, sport: 'running' | 'strength' = 'running') => intensityMix(parseNotation(t, sport).blocks, sport);

  it('endurance Z1–Z2, spécifique Z3–Z4, intense Z5–Z7 ; récupérations en endurance', () => {
    expect(mix("20' Z2 + 2×(20' Z3 « allure marathon » + R5' Z2) + 10' Z1")).toEqual({ easy: 2400, specific: 2400, intense: 0, strength: 0 });
    const vma = mix("15' Z1 + 8×(400m Z6 + R200m) + 10' Z1");
    expect(vma.intense).toBeGreaterThan(0);
    expect(vma.specific).toBe(0);
    expect(mix("40' facile")).toEqual({ easy: 2400, specific: 0, intense: 0, strength: 0 });
  });

  it('musculation : tout en renforcement', () => {
    const m = mix("4×10 presse à cuisses 60kg R2'", 'strength');
    expect(m.strength).toBeGreaterThan(0);
    expect(m.easy + m.specific + m.intense).toBe(0);
  });
});
