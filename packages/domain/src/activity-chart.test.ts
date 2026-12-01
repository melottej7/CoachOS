import { describe, expect, it } from 'vitest';
import {
  activitySeries, axisTicks, chartGroups, defaultMetric, deltaSentence, formatMetric, metricsFor, todayIn, toDoneActivity, type DoneActivity,
} from './index';

const act = (localDate: string, sport: DoneActivity['sport'], o: Partial<DoneActivity> = {}): DoneActivity =>
  ({ localDate, sport, seconds: 3600, meters: 10_000, tonnageKg: 0, sets: 0, ...o });

describe('D-220 · graphique de progression par sport', () => {
  it('ne garde que les séances faites, avec le prévu repris si elle est faite en entier', () => {
    const base = { localDate: '2026-11-30', sport: 'running' as const, canceled: false, plannedSeconds: 3000, plannedMeters: 8000, doneSeconds: null, doneMeters: null };
    expect(toDoneActivity({ ...base, state: 'missed' })).toBeNull();
    expect(toDoneActivity({ ...base, state: null })).toBeNull();
    expect(toDoneActivity({ ...base, state: 'completed', canceled: true })).toBeNull();
    expect(toDoneActivity({ ...base, state: 'completed' })).toMatchObject({ seconds: 3000, meters: 8000 });
    expect(toDoneActivity({ ...base, state: 'partial' })).toMatchObject({ seconds: 0, meters: 0 });
    expect(toDoneActivity({ ...base, state: 'partial', doneSeconds: 1200 })).toMatchObject({ seconds: 1200 });
    const muscu = toDoneActivity({ ...base, sport: 'strength', state: 'completed', strength: [
      { exerciseId: null, name: 'Squat', sets: [{ reps: 10, kg: 60, seconds: null }, { reps: 8, kg: 70, seconds: null }] },
      { exerciseId: null, name: 'Gainage', sets: [{ reps: null, kg: null, seconds: 45 }] },
    ] });
    expect(muscu).toMatchObject({ tonnageKg: 600 + 560, sets: 3 });
  });

  it('range les séances par semaine du lundi au dimanche, la semaine en cours en dernier', () => {
    const today = '2026-12-02'; // mercredi
    const acts = [act('2026-11-30', 'running'), act('2026-12-06', 'running'), act('2026-11-29', 'running', { meters: 5000 }), act('2026-11-02', 'running')];
    const s = activitySeries(acts, 'run', 'distance', '4w', today);
    expect(s.weeks.map((w) => w.monday)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
    expect(s.weeks.map((w) => w.value)).toEqual([0, 0, 5000, 20_000]);
    expect(s.weeks[3]!.sessions).toBe(2);
    expect(s.total).toBe(25_000);
    expect(s.best).toBe(3);
    // Le 2 novembre tombe dans les 4 semaines d’avant : 10 km contre 25 km.
    expect(s.previousTotal).toBe(10_000);
    expect(s.deltaPct).toBe(150);
    expect(deltaSentence(s, '4w')).toBe('+150 % par rapport aux 4 semaines d’avant');
  });

  it('compare à date : la semaine d’avant ne compte que jusqu’au même jour', () => {
    // Aujourd’hui mercredi 2 décembre : le jeudi 5 novembre (4 semaines plus tôt, après mercredi) n’entre pas dans la comparaison.
    const acts = [act('2026-12-01', 'running'), act('2026-11-04', 'running'), act('2026-11-05', 'running')];
    const s = activitySeries(acts, 'run', 'distance', '4w', '2026-12-02');
    expect(s.previousTotal).toBe(10_000);
    expect(s.deltaPct).toBe(0);
  });

  it('suit le fuseau de l’élève : dimanche soir en UTC, c’est déjà lundi à Bruxelles', () => {
    const now = new Date('2026-11-29T23:30:00Z');
    const acts = [act('2026-11-30', 'cycling')];
    const brussels = activitySeries(acts, 'bike', 'distance', '4w', todayIn('Europe/Brussels', now));
    const montreal = activitySeries(acts, 'bike', 'distance', '4w', todayIn('America/Montreal', now));
    expect(brussels.weeks.at(-1)!.monday).toBe('2026-11-30');
    expect(brussels.total).toBe(10_000);
    expect(montreal.weeks.at(-1)!.monday).toBe('2026-11-23');
    expect(montreal.total).toBe(0);
  });

  it('sépare course, trail, triathlon et duathlon, et ne propose que les sports pratiqués', () => {
    const acts = [act('2026-11-30', 'trail'), act('2026-11-25', 'running'), act('2026-11-26', 'strength', { sets: 12, tonnageKg: 2400, meters: 0 })];
    expect(chartGroups(acts)).toEqual(['all', 'run', 'trail', 'strength']);
    expect(activitySeries(acts, 'run', 'distance', '4w', '2026-12-01').total).toBe(10_000);
    expect(activitySeries(acts, 'trail', 'distance', '4w', '2026-12-01').total).toBe(10_000);
    expect(chartGroups([act('2026-11-30', 'triathlon'), act('2026-11-29', 'duathlon')])).toEqual(['all', 'triathlon', 'duathlon']);
    expect(activitySeries(acts, 'all', 'duration', '4w', '2026-12-01').total).toBe(3 * 3600);
    expect(activitySeries(acts, 'strength', 'sets', '4w', '2026-12-01').total).toBe(12);
  });

  it('choisit une mesure qui a des données, et compte 13 ou 52 semaines', () => {
    const noDistance = [act('2026-11-30', 'running', { meters: 0 })];
    expect(defaultMetric('run', noDistance)).toBe('duration');
    expect(defaultMetric('run', [act('2026-11-30', 'running')])).toBe('distance');
    expect(defaultMetric('strength', [act('2026-11-30', 'strength', { sets: 4 })])).toBe('sets');
    // Musculation : les séries passent avant les kilos, même quand les charges sont notées (D-224).
    expect(defaultMetric('strength', [act('2026-11-30', 'strength', { sets: 4, tonnageKg: 1200 })])).toBe('sets');
    expect(metricsFor('strength')).toEqual(['sets', 'tonnage', 'duration']);
    expect(metricsFor('all')).toEqual(['duration']);
    expect(activitySeries([], 'all', 'duration', '3m', '2026-12-01').weeks).toHaveLength(13);
    const year = activitySeries([act('2025-12-15', 'running')], 'run', 'distance', '1y', '2026-12-01');
    expect(year.weeks).toHaveLength(52);
    expect(year.total).toBe(10_000);
    expect(year.deltaPct).toBeNull();
    expect(deltaSentence(year, '1y')).toBe('Rien à comparer avant cette période');
  });

  it('écrit les valeurs et l’axe en unités lisibles', () => {
    expect(formatMetric(32_400, 'distance')).toBe('32,4 km');
    expect(formatMetric(800, 'distance')).toBe('800 m');
    expect(formatMetric(12_000, 'duration')).toBe('3 h 20');
    expect(formatMetric(2700, 'duration')).toBe('45 min');
    expect(formatMetric(1250, 'tonnage')).toBe('1,3 t');
    expect(formatMetric(1, 'sets')).toBe('1 série');
    expect(axisTicks(42_000, 'distance')).toEqual([0, 20_000, 40_000, 60_000]);
    expect(axisTicks(0, 'duration')).toEqual([0, 900]);
    expect(formatMetric(6 * 3600, 'duration')).toBe('6 h');
    expect(axisTicks(9, 'sets').every(Number.isInteger)).toBe(true);
  });
});
