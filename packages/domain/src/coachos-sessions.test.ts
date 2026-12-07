import { describe, expect, it } from 'vitest';
import {
  catalogKeyOf, coachosMethodSport, COACHOS_METHODS, COACHOS_SESSION_COUNT, coachosSession, coachosSessionProblems, coachosSessions, copyCoachosSchema, isCoachosSessionId, linkCatalogExercises,
} from './coachos-sessions';
import { createTemplateSchema, templateFromWorkoutSchema, templateLevelOf, TEMPLATE_LEVELS, updateTemplateSchema } from './library';
import { parseNotation } from './notation';
import type { Block, Step } from './structure';
import { coachosOption, coachosOptions, fitsLevel, programLevels, searchTemplates, templateLevels, templateOption } from './template-picker';

const steps = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'repeat' ? steps(b.steps) : [b]));
const reps = (bs: Block[]) => steps(bs).flatMap((s) => (s.measure.kind === 'reps' ? [s.measure.reps] : []));
const efforts = (bs: Block[]) => steps(bs).flatMap((s) => (s.intensity.kind === 'rpe' ? [s.intensity.min] : []));

describe('séances CoachOS (D-214)', () => {
  const all = coachosSessions().filter((s) => s.sport === 'strength');

  it('une cinquantaine, chacune lisible sans erreur et faite d’exercices du catalogue', () => {
    expect(all).toHaveLength(50);
    expect(COACHOS_SESSION_COUNT).toBe(coachosSessions().length);
    expect(coachosSessionProblems()).toEqual([]);
    for (const s of all) {
      expect(s.workout.sport).toBe('strength');
      expect(s.workout.intervals.length).toBeGreaterThan(2);
      expect(s.workout.instructions?.length ?? 0).toBeGreaterThan(40);
      expect(s.keys.length).toBeGreaterThan(2);
      for (const k of s.keys) expect(k).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('identifiants et titres uniques, toutes les méthodes et les trois niveaux bien fournis', () => {
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    expect(new Set(all.map((s) => s.workout.title.toLowerCase())).size).toBe(all.length);
    for (const m of COACHOS_METHODS.filter((x) => coachosMethodSport(x) === 'strength')) expect(all.some((s) => s.method === m)).toBe(true);
    for (const l of TEMPLATE_LEVELS) expect(all.filter((s) => s.level === l).length).toBeGreaterThanOrEqual(12);
    expect(all.every((s) => isCoachosSessionId(s.id))).toBe(true);
  });

  it('respecte les repères de niveau : le débutant reste sous l’effort 7, le confirmé travaille à 8 et plus', () => {
    for (const s of all.filter((x) => x.level === 'beginner')) expect(Math.max(0, ...efforts(s.workout.intervals as Block[]))).toBeLessThanOrEqual(7);
    // Séries de 8 à 15 chez le débutant ; l’initiation à la force en 3 × 8 (choix du fondateur, 2 décembre).
    for (const s of all.filter((x) => x.level === 'beginner')) for (const n of reps(s.workout.intervals as Block[])) expect([s.id, n >= 8 && n <= 15]).toEqual([s.id, true]);
    const initiation = (coachosSession('coachos-force-initiation')!.workout.intervals as Block[]).filter((b) => b.type === 'repeat');
    expect(initiation.every((b) => b.times === 3)).toBe(true);
    expect(new Set(reps(initiation))).toEqual(new Set([8]));
    const heavy = all.filter((x) => x.level === 'advanced' && ['full-body', 'upper-lower', 'ppl', 'split', 'force'].includes(x.method));
    expect(heavy.length).toBeGreaterThan(8);
    for (const s of heavy) expect(Math.max(...efforts(s.workout.intervals as Block[]))).toBeGreaterThanOrEqual(8);
  });

  it('se retrouve par son identifiant, jamais par une valeur inconnue', () => {
    expect(coachosSession('coachos-fb-machines-a')?.workout.title).toBe('Full body machines A');
    expect(coachosSession('coachos-inconnue')).toBeNull();
    expect(coachosSession('8b0f0f6e-1111-4111-8111-111111111111')).toBeNull();
    expect(coachosSession(undefined)).toBeNull();
    expect(copyCoachosSchema.safeParse({ sessionId: 'coachos-fb-machines-a' }).success).toBe(true);
    expect(copyCoachosSchema.safeParse({ sessionId: '../templates' }).success).toBe(false);
  });

  it('relie les exercices à ceux du coach par leur clé, en gardant le nom du coach', () => {
    const s = coachosSession('coachos-fb-machines-a')!;
    const presse = catalogKeyOf('presse à cuisses')!;
    expect(presse).toBe('presse-a-cuisses');
    const linked = linkCatalogExercises(s.workout.intervals as Block[], new Map([[presse, { id: '11111111-1111-4111-8111-111111111111', name: 'Ma presse' }]]));
    const ex = steps(linked).flatMap((x) => (x.exercise ? [x.exercise] : []));
    expect(ex.find((e) => e.id)).toEqual({ id: '11111111-1111-4111-8111-111111111111', name: 'Ma presse' });
    expect(ex.filter((e) => !e.id).length).toBeGreaterThan(0);
    // La séance CoachOS elle-même n’a pas bougé.
    expect(steps(s.workout.intervals as Block[]).every((x) => !x.exercise?.id)).toBe(true);
  });
});

describe('niveau des séances types (D-214)', () => {
  it('le schéma accepte un niveau ou rien, jamais un niveau inventé', () => {
    const workout = { sport: 'strength', title: 'Séance', intervals: [] };
    expect(createTemplateSchema.parse({ workout }).level).toBeNull();
    expect(createTemplateSchema.parse({ workout, level: 'beginner' }).level).toBe('beginner');
    expect(createTemplateSchema.safeParse({ workout, level: 'expert' }).success).toBe(false);
    expect(updateTemplateSchema.parse({ expectedRevision: 1, level: null }).level).toBeNull();
    expect('level' in updateTemplateSchema.parse({ expectedRevision: 1 })).toBe(false);
    expect(templateFromWorkoutSchema.parse({ category: 'strength', level: 'advanced' })).toEqual({ category: 'strength', level: 'advanced' });
  });

  it('le niveau de l’élève donne celui des séances, le compétiteur prend « Confirmé »', () => {
    expect(templateLevelOf('competitive')).toBe('advanced');
    expect(templateLevelOf('beginner')).toBe('beginner');
    expect(templateLevelOf(null)).toBeNull();
    expect(templateLevelOf('nimporte')).toBeNull();
  });

  it('le niveau du coach prime, sinon ceux de Foulée ; une séance de tous niveaux convient à chacun', () => {
    expect(templateLevels({ level: 'intermediate', meta: { levels: ['D'] } })).toEqual(['intermediate']);
    expect(templateLevels({ meta: { levels: ['D', 'I'] } })).toEqual(['beginner', 'intermediate']);
    expect(templateLevels({ meta: { levels: ['D', 'I', 'C'] } })).toEqual([]);
    // Le générateur de programme lit les mêmes niveaux, dans son échelle : le coach prime sur Foulée, rien = proposée à tous.
    expect(programLevels({ level: 'advanced', meta: { levels: ['D'] } })).toEqual(['C']);
    expect(programLevels({ meta: { levels: ['D', 'I'] } })).toEqual(['D', 'I']);
    expect(programLevels({ meta: { levels: ['D', 'I', 'C'] } })).toBeUndefined();
    expect(programLevels({})).toBeUndefined();
    expect(fitsLevel({ levels: [] }, 'advanced')).toBe(true);
    expect(fitsLevel({ levels: ['beginner'] }, 'advanced')).toBe(false);
    expect(fitsLevel({ levels: ['beginner'] }, null)).toBe(true);
  });

  it('filtre par niveau et cherche par méthode, sans mélanger mes séances et celles de CoachOS', () => {
    const cos = coachosOptions({ strength: true, endurance: false });
    expect(cos.every((o) => o.origin === 'coachos' && o.levels.length === 1 && o.method)).toBe(true);
    expect(searchTemplates(cos, '', null, 'beginner').every((o) => o.levels.includes('beginner'))).toBe(true);
    expect(searchTemplates(cos, 'push pull').length).toBe(6);
    expect(searchTemplates(cos, 'confirme split').length).toBe(4);
    const mine = templateOption({ id: 't', category: 'strength', level: null, workout: { sport: 'strength', title: 'Ma séance', instructions: null, durationSeconds: null, distanceM: null, intervals: [] } });
    expect(mine).toMatchObject({ origin: 'mine', levels: [], method: null });
    expect(searchTemplates([mine, coachosOption(coachosSessions()[0]!)], '', null, 'advanced').map((o) => o.id)).toEqual(['t']);
  });
});

describe('lecture de la notation corrigée (D-214)', () => {
  it('« 3×10 Hip thrust » et « Hack squat » sont des noms d’exercice, pas des heures', () => {
    for (const name of ['Hip thrust', 'Hack squat']) {
      const r = parseNotation(`3×10 ${name} RPE7 R1'30`, 'strength');
      expect(r.errors).toEqual([]);
      expect(steps(r.blocks as Block[])[0]!.exercise?.name).toBe(name);
    }
    expect(steps(parseNotation('1h30 Z2', 'cycling').blocks as Block[])[0]!.measure).toEqual({ kind: 'time', seconds: 5400 });
    expect(steps(parseNotation('2 h Z2', 'cycling').blocks as Block[])[0]!.measure).toEqual({ kind: 'time', seconds: 7200 });
  });

  it('une tenue en secondes garde sa note « … »', () => {
    const r = parseNotation('3×(30" Planche latérale « par côté » + repos 30")', 'strength');
    expect(r.errors).toEqual([]);
    expect(steps(r.blocks as Block[])[0]).toMatchObject({ measure: { kind: 'time', seconds: 30 }, exercise: { name: 'Planche latérale' }, note: 'par côté' });
    expect(steps(parseNotation('10\' Z1 "facile"', 'running').blocks as Block[])[0]!.note).toBe('facile');
  });
});
