import { describe, expect, it } from 'vitest';
import { HYBRID_DEFS, HYBRID_METHOD_INFO, HYBRID_METHODS } from './coachos-hybrid';
import { COACHOS_SPORTS, coachosCountFor, coachosMethodCategory, coachosMethodsOf, coachosSession, coachosSessionProblems, coachosSessions, coachosSessionsFor } from './coachos-sessions';
import { TEMPLATE_LEVELS } from './library';
import { parseNotation } from './notation';
import { isHybrid, modulesOf } from './sports';
import type { Block, RepeatBlock, Step } from './structure';
import { coachosOptions, searchTemplates } from './template-picker';
import { scoredWod } from './wod';

const steps = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'repeat' ? steps(b.steps) : [b]));
const efforts = (bs: Block[]) => steps(bs).flatMap((s) => (s.intensity.kind === 'rpe' ? [s.intensity.min] : []));
/** Un format chronométré : AMRAP, EMOM, For time, ou Tabata (8 × 20 s d’effort et 10 s de repos). */
const timed = (bs: Block[]) => bs.some((b) => b.type === 'repeat' && (b.format || (b.times * b.steps.length === 16 && steps(b.steps as Block[]).every((x) => x.measure.kind === 'time' && x.measure.seconds <= 20))));

describe('séances CoachOS de remise en forme, Hyrox et CrossFit (décision 2026-12-08-seances-hybrides)', () => {
  const all = coachosSessions().filter((s) => isHybrid(s.sport));

  it('une soixantaine, lisibles sans erreur, faites d’exercices du catalogue, avec des consignes', () => {
    expect(coachosSessionProblems()).toEqual([]);
    expect(all).toHaveLength(HYBRID_DEFS.length);
    for (const sp of ['fitness', 'hyrox', 'crossfit'] as const) {
      const of = all.filter((s) => s.sport === sp);
      expect([sp, of.length >= 15]).toEqual([sp, true]);
      for (const l of TEMPLATE_LEVELS) expect([sp, l, of.some((s) => s.level === l)]).toEqual([sp, l, true]);
    }
    for (const s of all) {
      expect(s.workout.sport).toBe(s.sport);
      expect(s.workout.intervals.length).toBeGreaterThan(0);
      expect(s.workout.instructions!.length).toBeGreaterThan(60);
      expect(s.workout.instructions!.length).toBeLessThanOrEqual(320);
    }
  });

  it('chaque type de séance a son sport, sa catégorie et au moins une séance', () => {
    for (const m of HYBRID_METHODS) {
      const of = all.filter((s) => s.method === m);
      expect([m, of.length > 0]).toEqual([m, true]);
      expect(of.every((s) => s.sport === HYBRID_METHOD_INFO[m].sport)).toBe(true);
      expect(coachosMethodCategory(m)).toBe(HYBRID_METHOD_INFO[m].category);
    }
    for (const sp of ['fitness', 'hyrox', 'crossfit'] as const) expect(coachosMethodsOf(sp).length).toBeGreaterThanOrEqual(5);
    expect(COACHOS_SPORTS.slice(0, 4)).toEqual(['strength', 'fitness', 'hyrox', 'crossfit']);
  });

  it('le débutant reste sous l’effort 7 ; chaque séance confirmée a un effort de 8 ou un format chronométré', () => {
    for (const s of all.filter((x) => x.level === 'beginner')) expect([s.id, Math.max(0, ...efforts(s.workout.intervals as Block[])) <= 7]).toEqual([s.id, true]);
    for (const s of all.filter((x) => x.level === 'advanced')) {
      const bs = s.workout.intervals as Block[];
      expect([s.id, Math.max(0, ...efforts(bs)) >= 8 || timed(bs)]).toEqual([s.id, true]);
    }
  });

  it('la simulation Hyrox suit l’ordre et les distances de la course', () => {
    const race = (coachosSession('coachos-hyrox-simulation-complete')!.workout.intervals as Block[]).find((b): b is RepeatBlock => b.type === 'repeat' && Boolean(b.format))!;
    expect(race.format).toEqual({ kind: 'fortime', capMinutes: null });
    const what = steps(race.steps as Block[]).map((s) => `${s.exercise?.name} ${s.measure.kind === 'distance' ? `${s.measure.meters}m` : s.measure.kind === 'reps' ? s.measure.reps : ''}`);
    expect(what.filter((_, k) => k % 2 === 0)).toEqual(Array(8).fill('Course 1000m'));
    expect(what.filter((_, k) => k % 2 === 1)).toEqual([
      'SkiErg 1000m', 'Traîneau poussé 50m', 'Traîneau tiré 50m', 'Burpee broad jump 80m', 'Rameur 1000m', 'Marche du fermier 200m', 'Fentes avec sandbag 100m', 'Wall ball 100',
    ]);
  });

  it('les WOD de référence se notent : Fran en 21-15-9 avec une limite, Cindy en AMRAP 20', () => {
    const fran = scoredWod(coachosSession('coachos-cf-ref-fran')!.workout.intervals as Block[])!;
    expect(fran.format).toEqual({ kind: 'fortime', capMinutes: 10 });
    expect(steps(fran.steps).map((s) => (s.measure.kind === 'reps' ? s.measure.reps : 0))).toEqual([21, 21, 15, 15, 9, 9]);
    expect(scoredWod(coachosSession('coachos-cf-ref-cindy')!.workout.intervals as Block[])?.format).toEqual({ kind: 'amrap', minutes: 20 });
    expect(all.filter((s) => s.method === 'cf-benchmark').every((s) => scoredWod(s.workout.intervals as Block[]))).toBe(true);
  });

  it('suit le pack de l’espace : sans sports hybrides cochés, aucune de ces séances', () => {
    expect(coachosSessionsFor(modulesOf(['running'])).some((s) => isHybrid(s.sport))).toBe(false);
    expect(coachosSessionsFor(modulesOf(['strength'])).some((s) => isHybrid(s.sport))).toBe(false);
    const box = coachosSessionsFor(modulesOf(['crossfit', 'hyrox']));
    expect(box.some((s) => s.sport === 'crossfit') && box.some((s) => s.sport === 'hyrox')).toBe(true);
    expect(box.some((s) => s.sport === 'running')).toBe(false);
    expect(coachosCountFor(modulesOf(['fitness']))).toBe(coachosSessionsFor(modulesOf(['fitness'])).length);
    expect(coachosSessionsFor({ endurance: true, strength: true }).length).toBe(coachosSessions().length);
  });

  it('se retrouve par la recherche, avec le sport', () => {
    const hits = searchTemplates(coachosOptions(), 'wall ball', 'hyrox');
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(hits.every((o) => o.sport === 'hyrox')).toBe(true);
    expect(searchTemplates(coachosOptions(), 'fran', 'crossfit')[0]?.title).toBe('WOD de référence : Fran');
  });
});

describe('la marche en remise en forme (décision 2026-12-08-seances-hybrides)', () => {
  const first = (t: string, sport: 'fitness' | 'strength') => parseNotation(t, sport).blocks[0] as Step;

  it('reste l’exercice « Marche rapide » dehors ; le tapis seulement s’il est nommé, et toujours en salle', () => {
    expect(first("20' Marche rapide RPE4", 'fitness')).toMatchObject({ exercise: { name: 'Marche rapide' }, measure: { kind: 'time', seconds: 1200 } });
    expect(first("20' Marche rapide RPE4", 'fitness').cardio ?? null).toBeNull();
    expect(first("10' marche sur tapis", 'fitness').cardio?.machine).toBe('treadmill');
    expect(first("20' Marche rapide RPE4", 'strength').cardio?.machine).toBe('treadmill');
  });
});
