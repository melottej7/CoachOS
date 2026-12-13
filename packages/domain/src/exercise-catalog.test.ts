import { describe, expect, it } from 'vitest';
import { exerciseDose,
  BODYWEIGHT_EXERCISES, CATALOG_EXERCISES, catalogExercise, FREE_WEIGHT_EXERCISES, defaultTips, HYBRID_EXERCISES, POSITION_TIPS, shownTips, STARTER_CATALOG, storedTips, tipsCoverage,
} from './exercise-catalog';
import { matchExercise } from './exercise-match';
import { exerciseInputSchema, STARTER_EXERCISES, starterKey } from './exercises';
import { foldText, pickerItems, searchPicker } from './exercise-picker';
import { MACHINE_EXERCISES, machineInstructions } from './gym-machines';

// D-209 : conseils de position et catalogue gainage et poids du corps.

describe('conseils de position (D-209)', () => {
  it('deux ou trois conseils courts pour chaque exercice du catalogue, départ, poids du corps et machines, et seulement eux', () => {
    const cov = tipsCoverage();
    expect(cov.length).toBe(STARTER_EXERCISES.length + BODYWEIGHT_EXERCISES.length + FREE_WEIGHT_EXERCISES.length + HYBRID_EXERCISES.length + MACHINE_EXERCISES.length);
    expect(cov.filter((c) => c.count < 2 || c.count > 3)).toEqual([]);
    expect(Object.keys(POSITION_TIPS).filter((k) => !cov.some((c) => c.key === k))).toEqual([]);
    for (const [k, tips] of Object.entries(POSITION_TIPS)) {
      expect(new Set(tips).size, k).toBe(tips.length);
      for (const t of tips) {
        expect(t.length, `${k} : ${t}`).toBeLessThanOrEqual(55);
        expect(t, k).toMatch(/^[A-ZÀ-Ý]/);
        expect(t.endsWith('.'), k).toBe(false);
      }
    }
  });

  it('complètent les consignes sans les répéter', () => {
    const texts: [string, string][] = [
      ...CATALOG_EXERCISES.map((e): [string, string] => [e.key, e.instructions]),
      ...MACHINE_EXERCISES.map((e): [string, string] => [e.key, machineInstructions(e)]),
    ];
    const repeated = texts.flatMap(([k, text]) => defaultTips(k).filter((t) => foldText(text).includes(foldText(t))).map((t) => `${k} : ${t}`));
    expect(repeated).toEqual([]);
  });

  it('montrés : ceux du coach, sinon ceux de CoachOS ; aucun s’il les a effacés', () => {
    expect(shownTips({ starterKey: 'planche' })).toEqual(defaultTips('planche'));
    expect(shownTips({ starterKey: 'planche', tips: null })).toHaveLength(3);
    expect(shownTips({ starterKey: 'planche', tips: '' })).toEqual([]);
    expect(shownTips({ starterKey: 'planche', tips: '- Dos plaqué\n\n• Regard au sol ' })).toEqual(['Dos plaqué', 'Regard au sol']);
    expect(shownTips({ starterKey: null, tips: null })).toEqual([]);
    expect(shownTips({ starterKey: 'inconnu' })).toEqual([]);
  });

  it('enregistrés : inchangés si absents, suivis si identiques à CoachOS, vides si effacés, jamais un champ vide inutile', () => {
    const base = defaultTips('leg-extension').join('\n');
    expect(storedTips(undefined, 'leg-extension')).toBeUndefined();
    expect(storedTips(null, 'leg-extension')).toBeNull();
    expect(storedTips(base, 'leg-extension')).toBeNull();
    expect(storedTips(` ${base.replace(/\n/g, '\n- ')}\n`, 'leg-extension')).toBeNull();
    expect(storedTips('', 'leg-extension')).toBe('');
    expect(storedTips('  \n ', 'leg-extension')).toBe('');
    expect(storedTips('', null)).toBeNull();
    expect(storedTips('Dos plaqué\n  Expire en poussant ', null)).toBe('Dos plaqué\nExpire en poussant');
  });

  it('saisie bornée : six lignes et 500 caractères au plus', () => {
    const ok = exerciseInputSchema.safeParse({ name: 'Test', tips: 'A\nB\nC' });
    expect(ok.success && ok.data.tips).toBe('A\nB\nC');
    expect(exerciseInputSchema.safeParse({ name: 'Test', tips: '' }).success).toBe(true);
    expect(exerciseInputSchema.safeParse({ name: 'Test' }).success && exerciseInputSchema.parse({ name: 'Test' }).tips).toBeUndefined();
    expect(exerciseInputSchema.safeParse({ name: 'Test', tips: 'a\nb\nc\nd\ne\nf\ng' }).success).toBe(false);
    expect(exerciseInputSchema.safeParse({ name: 'Test', tips: 'x'.repeat(501) }).success).toBe(false);
  });
});

describe('gainage et poids du corps (D-209)', () => {
  it('plus de quarante exercices, avec muscles, niveau et consignes ; clés et noms uniques dans tout le catalogue', () => {
    expect(BODYWEIGHT_EXERCISES.length).toBeGreaterThanOrEqual(40);
    const keys = [...CATALOG_EXERCISES.map((e) => e.key), ...MACHINE_EXERCISES.map((e) => e.key)];
    expect(new Set(keys).size).toBe(keys.length);
    const names = [...CATALOG_EXERCISES, ...MACHINE_EXERCISES].map((e) => foldText(e.name));
    expect(new Set(names).size).toBe(names.length);
    for (const e of CATALOG_EXERCISES) {
      expect(e.key).toBe(starterKey(e.name));
      expect(e.name.length).toBeLessThanOrEqual(80);
      expect(e.muscles.length, e.name).toBeGreaterThan(2);
      expect([1, 2, 3]).toContain(e.level);
      expect(e.instructions.length).toBeGreaterThan(20);
      expect(e.instructions.length).toBeLessThanOrEqual(1500);
      expect(e.equipment.length).toBeGreaterThan(0);
    }
    expect(STARTER_CATALOG.map((e) => e.name)).toEqual(STARTER_EXERCISES.map(([n]) => n));
    expect(catalogExercise('hollow-position-creuse')).toMatchObject({ muscle: 'core', level: 2 });
    expect(catalogExercise('presse-a-cuisses')).toBeNull();
  });

  it('couvre planches, gainage latéral, hollow, pompes, squats, fentes, chaise, superman', () => {
    const all = CATALOG_EXERCISES.map((e) => foldText(e.name)).join(' | ');
    for (const w of ['planche bras tendus', 'planche laterale', 'hollow', 'bird dog', 'dead bug', 'mountain climbers', 'pompes diamant', 'pompes inclinees',
      'squat saute', 'fentes laterales', 'burpees', 'dips sur banc', 'pont fessier', 'superman', 'chaise', 'russian twist', 'crunch inverse']) {
      expect(all, w).toContain(w);
    }
  });

  it('trouvés dans le sélecteur sans accents, par synonyme ou par groupe, et plus proposés une fois dans la bibliothèque', () => {
    const items = pickerItems([]);
    const names = (q: string) => searchPicker(items, q).filter((i) => i.source === 'catalog').map((i) => i.name);
    expect(names('hollow')).toEqual(['Hollow (position creuse)', 'Hollow rocks']);
    expect(names('gainage lateral')).toContain('Planche latérale genou au sol');
    expect(names('pompes diamant')).toEqual(['Pompes diamant']);
    expect(names('wall sit')).toEqual(['Chaise']);
    expect(names('FENTES LATERALES')).toEqual(['Fentes latérales']);
    expect(names('elevation hanche')).toContain('Planche latérale avec élévation de hanche');
    const item = searchPicker(items, 'superman alterne')[0]!;
    expect(item).toMatchObject({ source: 'catalog', key: 'k:superman-alterne', id: null, muscle: 'core' });
    expect(item.meta).toBe('Lombaires, fessiers · Débutant');
    const later = pickerItems([{ id: 'x', name: 'Mon superman', starterKey: 'superman-alterne' }, { id: 'y', name: 'CHAISE' }]);
    expect(later.some((i) => i.key === 'k:superman-alterne' || i.key === 'k:chaise')).toBe(false);
  });
});

describe('Hyrox, CrossFit et remise en forme (décision 2026-12-08-catalogue-hybride)', () => {
  it('les ateliers de l’Hyrox, la gymnastique et l’haltérophilie du CrossFit, la remise en forme', () => {
    expect(HYBRID_EXERCISES.length).toBeGreaterThanOrEqual(40);
    const all = CATALOG_EXERCISES.map((e) => foldText(e.name));
    for (const w of ['course', 'traineau pousse', 'traineau tire', 'burpee broad jump', 'fentes avec sandbag', 'wall ball', 'marche du fermier',
      'toes-to-bar', 'chest-to-bar', 'handstand push-up', 'double unders', 'box jump', 'power clean', 'push press', 'overhead squat', 'devil press', 'assis-debout']) {
      expect(all, w).toContain(w);
    }
    // Chaque consigne d’un atelier Hyrox dit la distance ou le nombre de la course.
    for (const k of ['traineau-pousse', 'traineau-tire', 'burpee-broad-jump', 'fentes-avec-sandbag', 'wall-ball']) expect(catalogExercise(k)!.instructions, k).toMatch(/En course Hyrox|en course Hyrox/);
  });

  it('le vocabulaire des box et des salles retrouve le bon exercice', () => {
    const name = (w: string) => matchExercise(w, []).catalog?.name ?? null;
    expect(name('wall balls')).toBe('Wall ball');
    expect(name('T2B')).toBe('Toes-to-bar');
    expect(name('toes to bar')).toBe('Toes-to-bar');
    expect(name('sled push')).toBe('Traîneau poussé');
    expect(name('farmers carry')).toBe('Marche du fermier');
    expect(name('burpee')).toBe('Burpees');
    expect(name('pull-ups')).toBe('Tractions');
    expect(name('run')).toBe('Course');
    expect(name('assault bike')).toBe('Vélo à air');
    expect(name('box jumps')).toBe('Box jump');
  });

  it('trouvés dans le sélecteur par leur nom anglais ou français', () => {
    const items = pickerItems([]);
    const names = (q: string) => searchPicker(items, q).filter((i) => i.source === 'catalog').map((i) => i.name);
    expect(names('sled')).toEqual(['Traîneau poussé', 'Traîneau tiré']);
    expect(names('crossfit halterophilie')).toEqual(expect.arrayContaining(['Power clean', 'Power snatch', 'Push jerk']));
    expect(names('hyrox')).toEqual(expect.arrayContaining(['Course', 'Wall ball', 'Fentes avec sandbag']));
  });
});

describe('unité naturelle d’un exercice', () => {
  it('une planche se tient, un traîneau se pousse, un squat se compte', () => {
    expect(exerciseDose('planche')).toEqual({ kind: 'time', seconds: 30 });
    expect(exerciseDose('traineau-pousse')).toEqual({ kind: 'distance', meters: 25 });
    expect(exerciseDose('squat')).toEqual({ kind: 'reps', reps: 10 });
    expect(exerciseDose(null)).toEqual({ kind: 'reps', reps: 10 });
  });
  it('toutes les clés de dose existent dans le catalogue', () => {
    const timed = CATALOG_EXERCISES.filter((e) => exerciseDose(e.key).kind !== 'reps');
    expect(timed.length).toBe(35);
  });
});
