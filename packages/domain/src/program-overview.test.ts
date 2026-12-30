import { describe, expect, it } from 'vitest';
import { overviewMinutes, overviewShares, parseNotation, programOverview, type OverviewSession } from './index';

// Décision 2026-12-30-programme-vue-ensemble : le programme d’un élève, semaine par semaine.

let n = 0;
const s = (localDate: string, notation: string, over: Partial<OverviewSession> = {}): OverviewSession => ({
  id: `s${++n}`, localDate, sport: 'running', durationSeconds: null, blocks: notation ? parseNotation(notation, over.sport ?? 'running').blocks : [],
  published: true, done: false, ...over,
});

describe('vue d’ensemble du programme', () => {
  it('va de la première à la dernière séance, semaines vides comprises, dans l’ordre des dates', () => {
    const w = programOverview([s('2027-01-21', "40' Z2"), s('2027-01-05', "60' Z2"), s('2027-01-10', "30' Z2")]);
    expect(w.map((x) => [x.monday, x.sessions.length, x.minutes])).toEqual([['2027-01-04', 2, 90], ['2027-01-11', 0, 0], ['2027-01-18', 1, 40]]);
    expect(programOverview([])).toEqual([]);
  });

  it('volume, écart avec la semaine d’avant et semaine allégée ; jamais d’écart avec une semaine vide', () => {
    const w = programOverview([s('2027-01-05', "100' Z2"), s('2027-01-12', "110' Z2"), s('2027-01-19', "70' Z2"), s('2027-02-02', "90' Z2")]);
    expect(w.map((x) => [x.delta, x.light])).toEqual([[null, false], [10, false], [-36, true], [null, false], [null, false]]);
  });

  it('part de chaque intensité à l’échelle de la durée enregistrée ; sans déroulé, rien n’est inventé', () => {
    const [w] = programOverview([
      s('2027-01-05', "20' Z2 + 20' Z4", { durationSeconds: 3600 }),
      s('2027-01-06', '', { sport: 'cycling', durationSeconds: 3600 }),
    ]);
    expect(w!.mix).toMatchObject({ easy: 30, specific: 30, intense: 0, strength: 0, unknown: 60 });
    expect(overviewShares(w!.mix)).toEqual([{ band: 'easy', pct: 25 }, { band: 'specific', pct: 25 }, { band: 'unknown', pct: 50 }]);
    expect(overviewShares({ easy: 0, specific: 0, intense: 0, strength: 0, unknown: 0 })).toEqual([]);
  });

  it('durée inconnue : « au moins », la séance reste comptée', () => {
    const x = s('2027-01-05', '');
    expect(overviewMinutes(x)).toBeNull();
    expect(programOverview([x, s('2027-01-06', "45' Z2")])[0]).toMatchObject({ minutes: 45, atLeast: true });
  });

  it('compte les séances à publier et les séances faites', () => {
    const [w] = programOverview([s('2027-01-05', "45' Z2", { published: false }), s('2027-01-06', "45' Z2", { done: true }), s('2027-01-07', "45' Z2")]);
    expect(w).toMatchObject({ toPublish: 1, done: 1 });
  });
});
