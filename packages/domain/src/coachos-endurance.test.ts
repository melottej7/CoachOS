import { describe, expect, it } from 'vitest';
import { ENDURANCE_METHOD_INFO, ENDURANCE_METHODS } from './coachos-endurance';
import {
  COACHOS_SESSION_COUNT, COACHOS_SPORTS, coachosCountFor, coachosMethodsOf, coachosSession, coachosSessionProblems, coachosSessions, coachosSessionsFor,
} from './coachos-sessions';
import { TEMPLATE_LEVELS } from './library';
import { isStrength } from './sports';
import { usesCss, usesFtp, type Block, type Step } from './structure';
import { coachosOption, coachosOptions, searchTemplates } from './template-picker';

const steps = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'repeat' ? steps(b.steps) : [b]));
const swimMeters = (bs: Block[]): number => bs.reduce((n, b) => n + (b.type === 'repeat' ? b.times * swimMeters(b.steps) : b.measure.kind === 'distance' ? b.measure.meters : 0), 0);

describe('séances CoachOS d’endurance (bibliothèque, tranche 2)', () => {
  const all = coachosSessions().filter((s) => !isStrength(s.sport));

  it('vélo, natation, trail, triathlon et duathlon, lisibles sans erreur, avec consignes', () => {
    expect(coachosSessionProblems()).toEqual([]);
    expect(all.length).toBeGreaterThanOrEqual(45);
    const by = (sp: string) => all.filter((s) => s.sport === sp).length;
    expect(by('cycling')).toBeGreaterThanOrEqual(12);
    expect(by('swimming')).toBeGreaterThanOrEqual(12);
    expect(by('trail')).toBeGreaterThanOrEqual(10);
    expect(by('triathlon')).toBeGreaterThanOrEqual(6);
    expect(by('duathlon')).toBeGreaterThanOrEqual(3);
    for (const s of all) {
      expect(s.workout.sport).toBe(s.sport);
      expect(s.workout.intervals.length).toBeGreaterThan(0);
      expect(s.workout.instructions?.length ?? 0).toBeGreaterThan(60);
      expect(s.workout.instructions!.length).toBeLessThanOrEqual(320);
      expect(s.keys).toEqual([]);
    }
  });

  it('identifiants et titres uniques ; chaque objectif a ses séances et chaque sport ses trois niveaux', () => {
    const every = coachosSessions();
    expect(new Set(every.map((s) => s.id)).size).toBe(every.length);
    expect(new Set(every.map((s) => s.workout.title.toLowerCase())).size).toBe(every.length);
    for (const m of ENDURANCE_METHODS) expect(all.filter((s) => s.method === m).every((s) => s.sport === ENDURANCE_METHOD_INFO[m].sport)).toBe(true);
    for (const m of ENDURANCE_METHODS) expect([m, all.some((s) => s.method === m)]).toEqual([m, true]);
    for (const sp of ['cycling', 'swimming', 'trail', 'triathlon', 'duathlon']) {
      for (const l of TEMPLATE_LEVELS) expect([sp, l, all.some((s) => s.sport === sp && s.level === l)]).toEqual([sp, l, true]);
    }
  });

  it('chaque séance commence en douceur ; le débutant ne dépasse pas la Z4 ni l’effort 7', () => {
    for (const s of all) {
      const first = steps(s.workout.intervals as Block[])[0]!;
      const easy = first.phase === 'warmup' || (first.intensity.kind === 'zone' && first.intensity.zone <= 2) || (first.intensity.kind === 'rpe' && first.intensity.min <= 4);
      expect([s.id, easy]).toEqual([s.id, true]);
    }
    for (const s of all.filter((x) => x.level === 'beginner')) {
      for (const st of steps(s.workout.intervals as Block[])) {
        if (st.intensity.kind === 'zone') expect([s.id, st.intensity.zone <= 4]).toEqual([s.id, true]);
        if (st.intensity.kind === 'rpe') expect([s.id, st.intensity.min <= 7]).toEqual([s.id, true]);
      }
    }
  });

  it('les zones donnent des watts à vélo et une allure en natation ; le trail s’écrit à l’effort en côte', () => {
    expect(usesFtp('cycling') && usesCss('swimming')).toBe(true);
    // En zones, jamais en % de FTP ni en allure écrite : la cible suit le repère de chaque élève.
    for (const s of all) expect([s.id, steps(s.workout.intervals as Block[]).every((x) => x.intensity.kind !== 'power' && x.intensity.kind !== 'pace')]).toEqual([s.id, true]);
    for (const s of all.filter((x) => x.method === 'trail-cotes' || x.method === 'trail-descente')) {
      const work = steps(s.workout.intervals as Block[]).filter((x) => x.phase === 'work');
      expect(work.every((x) => x.intensity.kind === 'rpe')).toBe(true);
    }
  });

  it('les séances de natation annoncent leur distance juste (« Environ … m »)', () => {
    for (const s of all.filter((x) => x.sport === 'swimming')) {
      const said = s.workout.instructions!.match(/Environ ([\d\s ]+) m/);
      if (!said) continue;
      const announced = Number(said[1]!.replace(/\s| | /g, ''));
      const real = swimMeters(s.workout.intervals as Block[]);
      expect([s.id, Math.abs(real - announced) / real === 0]).toEqual([s.id, true]);
    }
  });

  it('les tests reprennent ceux de « Mes zones » : FTP sur 20 min, CSS sur 400 puis 200 m', () => {
    const ftp = steps(coachosSession('coachos-velo-test-ftp')!.workout.intervals as Block[]);
    expect(ftp.some((x) => x.measure.kind === 'time' && x.measure.seconds === 1200 && x.phase === 'work')).toBe(true);
    const css = steps(coachosSession('coachos-nat-test-css')!.workout.intervals as Block[]).filter((x) => x.phase === 'work' && x.intensity.kind === 'rpe');
    expect(css.map((x) => x.measure)).toEqual([{ kind: 'distance', meters: 400 }, { kind: 'distance', meters: 200 }]);
  });

  it('les enchaînements changent bien de sport en cours de séance', () => {
    for (const s of all.filter((x) => x.sport === 'triathlon' || x.sport === 'duathlon')) {
      const sports = new Set(steps(s.workout.intervals as Block[]).map((x) => x.sport).filter(Boolean));
      expect([s.id, sports.size >= 2]).toEqual([s.id, true]);
    }
  });
});

describe('séances CoachOS selon les modules de l’espace', () => {
  it('musculation seule, endurance seule, ou les deux', () => {
    const strength = coachosSessionsFor({ strength: true, endurance: false });
    const endurance = coachosSessionsFor({ strength: false, endurance: true });
    expect(strength.every((s) => isStrength(s.sport))).toBe(true);
    expect(endurance.every((s) => !isStrength(s.sport))).toBe(true);
    expect(strength.length + endurance.length).toBe(COACHOS_SESSION_COUNT);
    expect(coachosCountFor({ strength: true, endurance: false })).toBe(strength.length);
    expect(coachosCountFor({ strength: true, endurance: true })).toBe(COACHOS_SESSION_COUNT);
    expect(coachosOptions({ strength: false, endurance: true }).every((o) => !isStrength(o.sport))).toBe(true);
  });

  it('chaque sport a ses objectifs ; une séance d’endurance garde son sport et sa catégorie dans la liste', () => {
    for (const sp of COACHOS_SPORTS) expect(coachosMethodsOf(sp).length).toBeGreaterThan(0);
    const o = coachosOption(coachosSession('coachos-velo-sweet-spot')!);
    expect(o).toMatchObject({ sport: 'cycling', category: 'tempo', origin: 'coachos', levels: ['intermediate'], method: 'velo-tempo' });
    expect(searchTemplates(coachosOptions(), 'sweet spot').map((x) => x.id)).toContain('coachos-velo-sweet-spot');
    expect(searchTemplates(coachosOptions(), '', 'swimming').every((x) => x.sport === 'swimming')).toBe(true);
  });
});
