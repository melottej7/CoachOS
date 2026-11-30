import { describe, expect, it } from 'vitest';
import { followBreather, followSequence, parseNotation, restWarnAt, splitExerciseName, tidyStrengthPart, type Block } from './index';

// D-210 · Le nom d’un exercice ne porte ni les répétitions ni les kilos ; le repos est proposé même sans repos prévu ;
// un repos chronométré prévient 5 s avant sa fin.

const card = (line: string) => {
  const r = parseNotation(line, 'strength');
  const b = r.blocks[0];
  const work = b?.type === 'repeat' ? b.steps[0] : b;
  return {
    errors: r.errors.length,
    sets: b?.type === 'repeat' ? b.times : 1,
    name: work?.type === 'step' ? work.exercise?.name : undefined,
    reps: work?.type === 'step' && work.measure.kind === 'reps' ? work.measure.reps : null,
    kg: work?.type === 'step' && work.intensity.kind === 'load' ? work.intensity.min : null,
    note: work?.type === 'step' ? work.note : null,
  };
};

describe('nom d’exercice sans dose (D-210)', () => {
  it.each([
    ["presse à cuisses 4x10 60kg R2'", 4, 'Presse à cuisses', 10, 60],
    ['presse à cuisses 4×10 à 60 kg', 4, 'Presse à cuisses', 10, 60],
    ["Développé couché 3 x 8 @ 40kg R1'30", 3, 'Développé couché', 8, 40],
    ['tirage vertical 3 séries de 12 répétitions 40 kg', 3, 'Tirage vertical', 12, 40],
    ['3 séries de 10 leg extension 30kg', 3, 'Leg extension', 10, 30],
    ['leg curl : 3×12, 25 kg', 3, 'Leg curl', 12, 25],
    ['Presse 4 × 10 reps 60 kg', 4, 'Presse', 10, 60],
    ['3×10 rowing haltère 2×12kg', 3, 'Rowing haltère', 10, 12],
    ['Squat goblet 3x15 avec 16kg', 3, 'Squat goblet', 15, 16],
    ["3×10 presse à cuisses (60 kg) R1'30", 3, 'Presse à cuisses', 10, 60],
  ])('« %s » → %i × %s, %i rép., %i kg', (line, sets, name, reps, kg) => {
    expect(card(line)).toMatchObject({ errors: 0, sets, name, reps, kg });
  });

  it('une fourchette garde la première en objectif et la fourchette en consigne', () => {
    expect(card('4 × 8-10 presse à cuisses 60 kg')).toMatchObject({ errors: 0, sets: 4, name: 'Presse à cuisses', reps: 8, kg: 60, note: '8 à 10 répétitions' });
    expect(card('4×8-10 presse « contrôle »')).toMatchObject({ note: 'contrôle · 8 à 10 répétitions' });
  });

  it('l’écriture de la notation ne change pas', () => {
    for (const l of ["4×10 presse à cuisses 60kg R2'", '3×12 tirage vertical « charge à choisir » R1\'30', "échauffement 10' vélo RPE3", '3×45" gainage', "10' tapis 6km/h 5%"]) {
      expect(tidyStrengthPart(l)).toBe(l);
    }
    expect(card("3×(10 squat goblet 16kg + repos 1'30)")).toMatchObject({ errors: 0, name: 'Squat goblet', reps: 10, kg: 16 });
  });

  it('un nom qui garde des répétitions ou des kilos est refusé, jamais enregistré tel quel', () => {
    const r = parseNotation('3×10 développé militaire 20kg puis 3×8 22kg', 'strength');
    expect(r.errors[0]?.message).toMatch(/répétitions ou kilos dans le nom/);
    // Un chiffre qui fait partie du nom reste permis.
    expect(card('3×10 squat 1 jambe')).toMatchObject({ errors: 0, name: 'Squat 1 jambe' });
  });

  it('dans l’éditeur, un nom tapé avec sa dose range séries, répétitions, kilos et récupération dans leurs champs', () => {
    expect(splitExerciseName("Presse 4x10 60kg R1'30")).toEqual({ name: 'Presse', sets: 4, reps: 10, kg: 60, restSeconds: 90, note: null });
    expect(splitExerciseName('Leg curl 25kg')).toMatchObject({ name: 'Leg curl', sets: null, kg: 25 });
    expect(splitExerciseName('Presse à cuisses')).toBeNull();
    expect(splitExerciseName('Squat 1 jambe')).toBeNull();
  });
});

describe('repos dans « Suivre » (D-210)', () => {
  const step = (name: string, measure: object) => ({ type: 'step', phase: 'work', sport: null, measure, intensity: { kind: 'none' }, cadence: null, note: null, exercise: { id: null, name } });
  const seqOf = (blocks: unknown[]) => followSequence(blocks as Block[]);

  it('entre deux séries en répétitions enchaînées sans repos, un repos libre est proposé', () => {
    const seq = seqOf([{ type: 'repeat', times: 3, steps: [step('Presse', { kind: 'reps', reps: 10 })] }]);
    expect(seq).toHaveLength(3);
    expect(followBreather(seq[0], seq[1])).toBe(true);
    expect(followBreather(seq[1], seq[2])).toBe(true);
  });

  it('pas de repos libre quand le coach en a mis un, ni pour un effort chronométré, ni entre deux exercices', () => {
    const withRest = seqOf([{ type: 'repeat', times: 2, steps: [step('Presse', { kind: 'reps', reps: 10 }), { type: 'step', phase: 'rest', sport: null, measure: { kind: 'time', seconds: 90 }, intensity: { kind: 'none' }, cadence: null, note: null }] }]);
    expect(withRest.some((f, k) => followBreather(f, withRest[k + 1]))).toBe(false);
    const timed = seqOf([{ type: 'repeat', times: 3, steps: [step('Planche', { kind: 'time', seconds: 30 })] }]);
    expect(followBreather(timed[0], timed[1])).toBe(false);
    const two = seqOf([step('Presse', { kind: 'reps', reps: 10 }), step('Curl', { kind: 'reps', reps: 10 })]);
    expect(followBreather(two[0], two[1])).toBe(false);
  });

  it('dans un circuit, le repos libre vient entre deux tours, pas entre deux exercices du tour', () => {
    const seq = seqOf([{ type: 'repeat', times: 2, steps: [step('Squat', { kind: 'reps', reps: 10 }), step('Pompes', { kind: 'reps', reps: 10 })] }]);
    expect(seq.map((f, k) => followBreather(f, seq[k + 1]))).toEqual([false, true, false, false]);
  });

  it('un repos chronométré prévient 5 s avant sa fin, s’il dure au moins 10 s', () => {
    expect(restWarnAt(90, 5)).toBe(true);
    expect(restWarnAt(90, 6)).toBe(false);
    expect(restWarnAt(8, 5)).toBe(false);
  });
});
