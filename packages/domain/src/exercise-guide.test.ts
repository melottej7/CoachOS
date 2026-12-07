import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES, defaultTips, FREE_WEIGHT_EXERCISES } from './exercise-catalog';
import { EXERCISE_GUIDES, exerciseGuide, guideFor, variantName } from './exercise-guide';
import { foldText } from './exercise-picker';

// D-281 : fiche complète de chaque exercice du catalogue hors machines.

describe('fiche complète d’un exercice (D-281)', () => {
  it('chaque exercice du catalogue a sa fiche, et seulement eux', () => {
    const keys = CATALOG_EXERCISES.map((e) => e.key);
    expect(keys.filter((k) => !EXERCISE_GUIDES.has(k))).toEqual([]);
    expect([...EXERCISE_GUIDES.keys()].filter((k) => !keys.includes(k))).toEqual([]);
  });

  it('étapes, ressenti, erreurs avec correction, repère : courts, complets, en phrases', () => {
    for (const [k, g] of EXERCISE_GUIDES) {
      expect(g.steps.length, k).toBeGreaterThanOrEqual(3);
      expect(g.steps.length, k).toBeLessThanOrEqual(4);
      for (const s of g.steps) {
        expect(s, k).toMatch(/^[A-ZÀ-Ý]/);
        expect(s.endsWith('.'), `${k} : ${s}`).toBe(true);
        expect(s.length, `${k} : ${s}`).toBeLessThanOrEqual(120);
      }
      expect(g.feel.endsWith('.'), k).toBe(true);
      expect(g.mistakes.length, k).toBeGreaterThanOrEqual(1);
      expect(g.mistakes.length, k).toBeLessThanOrEqual(3);
      for (const [err, fix] of g.mistakes) {
        expect(err.length && fix.length, k).toBeTruthy();
        expect(err.endsWith('.') || fix.endsWith('.'), `${k} : ${err}`).toBe(false);
      }
      expect(g.dose, k).toMatch(/\d/);
    }
  });

  it('les variantes existent, ne renvoient pas à elles-mêmes, et la plus facile n’est pas aussi la plus difficile', () => {
    for (const [k, g] of EXERCISE_GUIDES) {
      for (const v of [g.easier, g.harder]) {
        if (v === null) continue;
        expect(variantName(v), `${k} → ${v}`).not.toBeNull();
        expect(v, k).not.toBe(k);
      }
      if (g.easier && g.harder) expect(g.easier, k).not.toBe(g.harder);
    }
    // Presque tous les exercices ont au moins une variante.
    const none = [...EXERCISE_GUIDES].filter(([, g]) => !g.easier && !g.harder).map(([k]) => k);
    expect(none.length).toBeLessThanOrEqual(8);
  });

  it('les étapes ne répètent pas les conseils de position, montrés juste à côté', () => {
    const repeated = [...EXERCISE_GUIDES].flatMap(([k, g]) => defaultTips(k).filter((t) => g.steps.some((s) => foldText(s).includes(foldText(t)))).map((t) => `${k} : ${t}`));
    expect(repeated).toEqual([]);
  });

  it('les bases aux charges libres sont au catalogue', () => {
    const names = FREE_WEIGHT_EXERCISES.map((e) => foldText(e.name)).join(' | ');
    for (const w of ['squat barre', 'souleve de terre', 'developpe couche barre', 'rowing barre', 'nordic curl', 'planche copenhague', 'marche du fermier']) {
      expect(names, w).toContain(w);
    }
  });

  it('les étapes s’effacent devant les consignes réécrites par le coach ; le reste de la fiche demeure', () => {
    const base = CATALOG_EXERCISES.find((e) => e.key === 'squat')!.instructions;
    expect(guideFor({ starterKey: 'squat', instructions: base })).toMatchObject({ steps: true });
    expect(guideFor({ starterKey: 'squat', instructions: null })).toMatchObject({ steps: true });
    const own = guideFor({ starterKey: 'squat', instructions: 'Mon squat à moi.' });
    expect(own).toMatchObject({ steps: false });
    expect(own?.guide.mistakes.length).toBeGreaterThan(0);
    expect(guideFor({ starterKey: 'presse-a-cuisses', instructions: null })).toBeNull();
    expect(guideFor({ starterKey: null, instructions: 'x' })).toBeNull();
    expect(exerciseGuide('squat')?.easier).toBe('chaise');
  });
});
