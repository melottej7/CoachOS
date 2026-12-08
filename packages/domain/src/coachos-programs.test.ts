import { describe, expect, it } from 'vitest';
import { coachosProgram, coachosProgramProblems, coachosPrograms, coachosProgramsFor, copyCoachosProgramSchema, describePerWeek, isCoachosProgramId } from './coachos-programs';
import { coachosSession } from './coachos-sessions';
import { libraryWorkoutSchema, TEMPLATE_LEVELS } from './library';
import { isHybrid, modulesOf } from './sports';

describe('programmes CoachOS (décision 2026-12-08-programmes-coachos)', () => {
  const all = coachosPrograms();

  it('faits de séances CoachOS du même sport, une par jour au plus, chaque jour valide pour une semaine type', () => {
    expect(coachosProgramProblems()).toEqual([]);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) {
      expect(p.days.length).toBe(p.plan.reduce((n, w) => n + w.sessions.length, 0));
      for (const d of p.days) expect([p.id, d.offset, libraryWorkoutSchema.safeParse(d.workout).success]).toEqual([p.id, d.offset, true]);
      expect(p.days.every((d) => d.workout.sport === p.sport)).toBe(true);
      expect(p.notes.length).toBeGreaterThan(60);
      expect(p.notes.length).toBeLessThanOrEqual(400);
    }
  });

  it('chaque spécialité a un programme débutant et un plus avancé ; une semaine plus légère dans chacun', () => {
    for (const sp of ['fitness', 'hyrox', 'crossfit'] as const) {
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
    for (const p of all.filter((x) => x.sport === 'hyrox')) {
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
    expect(coachosProgramsFor(modulesOf(['running']))).toEqual([]);
    // Comme les séances : un espace hybride voit les trois spécialités hybrides, jamais la course.
    expect(coachosProgramsFor(modulesOf(['hyrox'])).every((p) => isHybrid(p.sport))).toBe(true);
    expect(coachosProgramsFor(modulesOf(['hyrox'])).some((p) => p.sport === 'hyrox')).toBe(true);
    expect(coachosProgramsFor({ endurance: true, strength: true })).toHaveLength(all.length);
    expect(isCoachosProgramId('coachos-prog-cf-debuter-6')).toBe(true);
    expect(isCoachosProgramId('coachos-cf-ref-fran')).toBe(false);
    expect(coachosProgram('coachos-prog-inconnu')).toBeNull();
    expect(copyCoachosProgramSchema.safeParse({ programId: '../templates' }).success).toBe(false);
    expect(describePerWeek({ perWeek: { min: 3, max: 3 } })).toBe('3 séances par semaine');
    expect(describePerWeek(coachosProgram('coachos-prog-hyrox-premier-10')!)).toBe('3 à 4 séances par semaine');
  });
});
