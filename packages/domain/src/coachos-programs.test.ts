import { describe, expect, it } from 'vitest';
import { coachosProgram, coachosProgramProblems, coachosPrograms, coachosProgramsFor, copyCoachosProgramSchema, describePerWeek, isCoachosProgramId, sportsOf } from './coachos-programs';
import { coachosSession } from './coachos-sessions';
import { libraryWorkoutSchema, TEMPLATE_LEVELS } from './library';
import { isHybrid, isStrength, modulesOf } from './sports';

describe('programmes CoachOS (décision 2026-12-08-programmes-coachos)', () => {
  const all = coachosPrograms();
  /** Les programmes construits par règles finissent par leur niveau, leurs séances et leur durée : « -i4-12 ». */
  const GENERATED = /-[bia]\d-\d+$/;

  it('faits de séances CoachOS du même sport, une par jour au plus, chaque jour valide pour une semaine type', () => {
    expect(coachosProgramProblems()).toEqual([]);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) {
      expect(p.days.length).toBe(p.plan.reduce((n, w) => n + w.sessions.length, 0));
      for (const d of p.days) expect([p.id, d.offset, libraryWorkoutSchema.safeParse(d.workout).success]).toEqual([p.id, d.offset, true]);
      expect([p.id, p.days.every((d) => sportsOf(p.sport).includes(d.workout.sport))]).toEqual([p.id, true]);
      expect(p.notes.length).toBeGreaterThan(60);
      expect(p.notes.length).toBeLessThanOrEqual(400);
    }
  });

  it('chaque spécialité a un programme débutant et un plus avancé ; une semaine plus légère dans chacun', () => {
    for (const sp of ['strength', 'fitness', 'hyrox', 'crossfit', 'running'] as const) {
      const of = all.filter((p) => p.sport === sp);
      expect([sp, of.some((p) => p.level === 'beginner'), of.some((p) => p.level !== 'beginner')]).toEqual([sp, true, true]);
    }
    for (const p of all) expect([p.id, p.plan.some((w) => w.focus.startsWith('Semaine plus légère')) || p.weeks <= 6]).toEqual([p.id, true]);
    expect(new Set(all.map((p) => p.level))).toEqual(new Set(TEMPLATE_LEVELS));
  });

  it('chaque séance dit à l’élève sa semaine et son but', () => {
    const p = coachosProgram('coachos-prog-hyrox-premier-10')!;
    expect(p.days[0]!.workout.instructions).toMatch(/^Semaine 1 sur 10 · Découvrir les ateliers\n\n/);
    const last = p.days[p.days.length - 1]!;
    expect(last.offset).toBeGreaterThanOrEqual(63);
    expect(last.workout.instructions).toMatch(/^Semaine 10 sur 10 · Affûtage/);
  });

  it('Hyrox : affûtage la dernière semaine ; CrossFit : le même WOD de référence au début et à la fin', () => {
    for (const p of all.filter((x) => x.sport === 'hyrox' && x.goal !== 'Hors saison')) {
      const last = p.plan[p.plan.length - 1]!;
      expect(last.sessions.length).toBeLessThan(Math.max(...p.plan.map((w) => w.sessions.length)));
    }
    for (const id of ['coachos-prog-cf-complet-8', 'coachos-prog-cf-competiteur-6']) {
      const p = coachosProgram(id)!;
      const ref = (w: number) => p.plan[w]!.sessions.map((x) => x.sessionId).filter((x) => coachosSession(x)?.method === 'cf-benchmark');
      expect(ref(0)).toHaveLength(1);
      expect(ref(p.plan.length - 1)).toEqual(ref(0));
    }
  });

  it('suit les sports de l’espace ; identifiants vérifiés', () => {
    // Un espace d’endurance voit la course, le vélo et le triathlon, jamais la musculation ni les spécialités hybrides.
    const endurance = coachosProgramsFor(modulesOf(['running']));
    expect(endurance.some((p) => p.sport === 'running') && endurance.every((p) => !isStrength(p.sport) && !isHybrid(p.sport))).toBe(true);
    expect(coachosProgramsFor(modulesOf(['strength'])).every((p) => p.sport === 'strength')).toBe(true);
    // Comme les séances : un espace hybride voit les trois spécialités hybrides et la musculation, jamais la course.
    expect(coachosProgramsFor(modulesOf(['hyrox'])).every((p) => isStrength(p.sport))).toBe(true);
    expect(coachosProgramsFor(modulesOf(['hyrox'])).some((p) => p.sport === 'hyrox')).toBe(true);
    expect(coachosProgramsFor({ endurance: true, strength: true })).toHaveLength(all.length);
    expect(isCoachosProgramId('coachos-prog-cf-debuter-6')).toBe(true);
    expect(isCoachosProgramId('coachos-cf-ref-fran')).toBe(false);
    expect(coachosProgram('coachos-prog-inconnu')).toBeNull();
    expect(copyCoachosProgramSchema.safeParse({ programId: '../templates' }).success).toBe(false);
    expect(describePerWeek({ perWeek: { min: 3, max: 3 } })).toBe('3 séances par semaine');
    expect(describePerWeek(coachosProgram('coachos-prog-hyrox-premier-10')!)).toBe('3 à 4 séances par semaine');
  });

  it('course : test de VMA au départ, affûtage avant la course ; 30 minutes au bout du programme débutant', () => {
    for (const id of ['coachos-prog-course-10k-8', 'coachos-prog-course-semi-10', 'coachos-prog-course-marathon-12']) {
      const p = coachosProgram(id)!;
      expect(p.plan[0]!.sessions[0]!.sessionId).toBe('coachos-course-test-vma');
      const last = p.plan[p.plan.length - 1]!;
      expect(last.sessions.length).toBeLessThan(Math.max(...p.plan.map((w) => w.sessions.length)));
      expect(last.sessions.at(-1)!.sessionId).toBe('coachos-course-veille');
    }
    const debut = coachosProgram('coachos-prog-course-debuter-8')!;
    expect(debut.plan.at(-1)!.sessions.some((x) => x.sessionId === 'coachos-course-30-min')).toBe(true);
    expect(debut.plan.flatMap((w) => w.sessions).every((x) => coachosSession(x.sessionId)!.level === 'beginner')).toBe(true);
    // Le triathlon prend les séances des trois sports et des enchaînements.
    const tri = coachosProgram('coachos-prog-tri-sprint-10')!;
    expect(new Set(tri.days.map((d) => d.workout.sport))).toEqual(new Set(['swimming', 'cycling', 'running', 'triathlon']));
    expect(describePerWeek(coachosProgram('coachos-prog-renfo-coureur-8')!)).toBe('2 séances par semaine');
  });

  it('catalogue x10 (décision 2026-12-09-programmes-coachos-x10) : plus de 200 programmes, les dix sports, titres uniques', () => {
    expect(all.length).toBeGreaterThanOrEqual(200);
    const per = (sp: string) => all.filter((p) => p.sport === sp).length;
    for (const sp of ['running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon', 'strength', 'fitness', 'hyrox', 'crossfit']) expect([sp, per(sp) >= 8]).toEqual([sp, true]);
    expect(new Set(all.map((p) => p.title)).size).toBe(all.length);
    for (const p of all) {
      expect([p.id, p.goal.length > 0, p.title.length <= 90, p.summary.length <= 400]).toEqual([p.id, true, true, true]);
      // Programmes construits : une séance de qualité n’est jamais deux fois dans la semaine ; deux footings ou deux sorties
      // faciles, oui. En salle, l’alternance A, B, A est voulue.
      const gym = ['strength', 'fitness', 'crossfit'].includes(p.sport);
      const easy = /footing|ef-1h|recup|endurance|allure-base/;
      if (GENERATED.test(p.id) && !gym) for (const w of p.plan) {
        const ids = w.sessions.map((x) => x.sessionId).filter((x) => !easy.test(x));
        expect([p.id, w.week, new Set(ids).size]).toEqual([p.id, w.week, ids.length]);
      }
    }
  });

  it('une course au bout : test au départ (sauf débutant), semaine de course plus légère finie par la veille', () => {
    const races = all.filter((p) => ['running', 'trail', 'triathlon', 'duathlon'].includes(p.sport) && p.plan.at(-1)!.sessions.some((x) => x.sessionId === 'coachos-course-veille'));
    expect(races.length).toBeGreaterThan(100);
    for (const p of races) {
      const last = p.plan.at(-1)!;
      expect([p.id, last.sessions.length < Math.max(...p.plan.map((w) => w.sessions.length))]).toEqual([p.id, true]);
      expect([p.id, last.sessions.at(-1)!.sessionId]).toEqual([p.id, 'coachos-course-veille']);
      if (p.level !== 'beginner') expect([p.id, p.plan[0]!.sessions.some((x) => /test/.test(x.sessionId))]).toEqual([p.id, true]);
    }
    // Le marathon : sortie longue spécifique avant l’affûtage ; le triathlon : simulation au dernier gros bloc.
    const m = coachosProgram('coachos-prog-course-marathon-i5-16')!;
    expect(m.plan.flatMap((w) => w.sessions).some((x) => x.sessionId === 'coachos-course-sl-marathon-long')).toBe(true);
    const t = coachosProgram('coachos-prog-tri-olympique-a7-16')!;
    expect(t.plan.at(-2)!.sessions.some((x) => x.sessionId === 'coachos-tri-simulation-olympique')).toBe(true);
    expect(t.plan[0]!.sessions.map((x) => x.sessionId)).toEqual(expect.arrayContaining(['coachos-nat-test-css', 'coachos-velo-test-ftp', 'coachos-course-test-vma']));
  });

  it('une semaine plus légère toutes les quatre semaines, jamais juste avant l’affûtage', () => {
    for (const p of all.filter((x) => x.weeks >= 8 && GENERATED.test(x.id))) {
      const light = p.plan.filter((w) => w.focus.startsWith('Semaine plus légère')).map((w) => w.week);
      expect([p.id, light.length >= Math.floor((p.weeks - 2) / 5)]).toEqual([p.id, true]);
      expect([p.id, light.includes(p.weeks - 1)]).toEqual([p.id, false]);
    }
  });
});
