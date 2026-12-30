import { describe, expect, it } from 'vitest';
import { addDays, comparePeriods, daysUntil, deltaShort, deltaText, loadTrend, loadTrendText, summarize, type StatItem } from './index';

const item = (localDate: string, over: Partial<StatItem> = {}): StatItem => ({
  localDate, canceled: false, plannedSeconds: 3600, plannedMeters: null, state: null, doneSeconds: null, doneMeters: null, rpe: null, feeling: null, ...over,
});

describe('statistiques d’entraînement', () => {
  const today = '2026-11-19'; // jeudi
  const items = [
    item('2026-11-02', { state: 'completed', rpe: 5, feeling: 4 }),
    item('2026-11-04', { state: 'missed' }),
    item('2026-11-10', { state: 'partial', doneSeconds: 1800, rpe: 7 }),
    item('2026-11-12', { canceled: true }),
    item('2026-11-17', { state: 'completed', doneSeconds: 4000, doneMeters: 10000, feeling: 2 }),
    item('2026-11-18'),
    item('2026-11-21'), // à venir : ni due ni manquée
  ];

  it('compte la régularité sur les séances passées seulement, annulées exclues', () => {
    const s = summarize(items, '2026-11-02', '2026-11-22', today);
    expect(s.due).toBe(5);
    expect(s.done).toBe(3);
    expect(s.missed).toBe(1);
    expect(s.noFeedback).toBe(1);
    expect(s.completion).toBe(60);
  });

  it('audit UX : la sortie libre compte à part et la durée reprise du programme est dite estimée', () => {
    const t = '2026-12-13';
    const xs = [
      item('2026-12-12', { plannedSeconds: 1800, state: 'completed', rpe: 8 }), // prévue, faite, sans durée : 30 min estimées
      item('2026-12-13', { extra: true, plannedSeconds: 1200, state: 'completed', doneSeconds: 1200 }), // sortie libre de 20 min
    ];
    const s = summarize(xs, '2026-12-07', '2026-12-13', t);
    expect([s.done, s.due, s.completion, s.extra]).toEqual([1, 1, 100, 1]);
    expect(s.doneSeconds).toBe(3000);
    expect(s.estimatedSeconds).toBe(1800);
    expect(s.plannedSeconds).toBe(1800);
    expect(s.weeks[0]).toMatchObject({ planned: 1, done: 1, extra: 1, doneSeconds: 3000 });
    // Durée corrigée à 26 min : 46 min au total, plus rien d’estimé.
    const fixed = summarize([{ ...xs[0]!, doneSeconds: 1560 }, xs[1]!], '2026-12-07', '2026-12-13', t);
    expect([fixed.doneSeconds, fixed.estimatedSeconds]).toEqual([2760, 0]);
  });

  it('volume réalisé : déclaré, sinon prévu pour une séance faite en entier', () => {
    const s = summarize(items, '2026-11-02', '2026-11-22', today);
    expect(s.weeks.map((w) => w.doneSeconds)).toEqual([3600, 1800, 4000]);
    expect(s.weeks.map((w) => w.planned)).toEqual([2, 1, 3]);
    expect(s.doneMeters).toBe(10000);
    expect(s.avgRpe).toBe(6);
    expect(s.avgFeeling).toBe(3);
  });

  it('série de semaines, la semaine en cours ne la coupe pas', () => {
    expect(summarize(items, '2026-11-02', '2026-11-22', today).streakWeeks).toBe(3);
    const gap = [item('2026-11-02', { state: 'completed' }), item('2026-11-17', { state: 'completed' })];
    expect(summarize(gap, '2026-11-02', '2026-11-22', today).streakWeeks).toBe(1);
    expect(summarize([item('2026-11-10', { state: 'completed' })], '2026-11-02', '2026-11-22', today).streakWeeks).toBe(1);
  });

  it('compte à rebours', () => {
    expect(daysUntil('2026-11-19', '2026-12-01')).toBe(12);
  });

  it('comparaison avec la période précédente (D-050) : points, %, effort ; rien sans base de comparaison', () => {
    const it2 = (localDate: string, state: StatItem['state'], doneSeconds: number | null, rpe: number | null): StatItem => ({
      localDate, canceled: false, plannedSeconds: 3600, plannedMeters: null, state, doneSeconds, doneMeters: null, rpe, feeling: null,
    });
    const prev = summarize([it2('2026-10-05', 'completed', 3000, 5), it2('2026-10-07', 'missed', null, null)], '2026-10-05', '2026-10-11', '2026-11-19');
    const cur = summarize([it2('2026-10-12', 'completed', 3600, 6), it2('2026-10-14', 'completed', 3000, 7)], '2026-10-12', '2026-10-18', '2026-11-19');
    expect(comparePeriods(cur, prev)).toMatchObject({ completionPts: 50, volumePct: 120, distancePct: null, rpeDiff: 1.5 });
    const empty = summarize([], '2026-09-28', '2026-10-04', '2026-11-19');
    expect(comparePeriods(prev, empty)).toMatchObject({ completionPts: null, volumePct: null, distancePct: null, rpeDiff: null });
    expect(deltaText(50, 'pts')).toBe('en hausse de 50 points');
    expect(deltaText(-8, 'pct')).toBe('en baisse de 8 %');
    expect(deltaText(2, 'pct')).toBe('stable');
    expect(deltaText(1.5, 'rpe')).toBe('en hausse de 1,5');
    expect(deltaText(null, 'pts')).toBeNull();
    expect(deltaShort(50, 'pts')).toBe('+50 points');
    expect(deltaShort(-1.5, 'rpe')).toBe('−1,5');
    expect(deltaShort(2, 'pct')).toBe('stable');
    expect(deltaShort(null, 'pct')).toBeNull();
  });
});

describe('charge et répartition par sport (D-121)', () => {
  const item = (localDate: string, state: StatItem['state'], plannedSeconds: number, doneSeconds: number | null, rpe: number | null, sport: StatItem['sport']): StatItem =>
    ({ localDate, canceled: false, plannedSeconds, plannedMeters: null, state, doneSeconds, doneMeters: null, rpe, feeling: null, sport });
  const items = [
    item('2026-11-16', 'completed', 3600, 3600, 5, 'running'),
    item('2026-11-17', 'completed', 1800, null, 8, 'strength'),
    item('2026-11-18', 'completed', 1800, 1200, null, 'running'),
    item('2026-11-19', 'missed', 1800, null, 9, 'running'),
  ];
  it('charge = minutes réalisées × effort, séance par séance ; sans effort noté ou non faite, rien', () => {
    const s = summarize(items, '2026-11-16', '2026-11-22', '2026-11-22');
    expect(s.load).toBe(60 * 5 + 30 * 8);
    expect(s.loadSessions).toBe(2);
    expect(s.weeks[0]!.load).toBe(540);
    expect(s.weeks[0]!.avgRpe).toBe(6.5);
  });
  it('répartit le volume réalisé par sport, du plus grand au plus petit', () => {
    const s = summarize(items, '2026-11-16', '2026-11-22', '2026-11-22');
    expect(s.bySport).toEqual([{ sport: 'running', doneSeconds: 4800, share: 73 }, { sport: 'strength', doneSeconds: 1800, share: 27 }]);
  });
  it('compare la charge avec la période précédente', () => {
    const cur = summarize(items, '2026-11-16', '2026-11-22', '2026-11-22');
    const prev = summarize([item('2026-11-09', 'completed', 3600, 3600, 3, 'running')], '2026-11-09', '2026-11-15', '2026-11-22');
    expect(comparePeriods(cur, prev).loadPct).toBe(200);
  });
});

describe('forme et fatigue', () => {
  const today = '2026-12-03';
  /** Une séance d’une heure faite il y a `ago` jours, à l’effort donné : charge = 60 × effort. */
  const done = (ago: number, rpe: number | null = 5, over: Partial<StatItem> = {}) => item(addDays(today, -ago), { state: 'completed', rpe, ...over });
  const base = [done(8), done(10), done(15), done(17), done(22), done(24)]; // 600 points sur chacune des 3 semaines d’avant

  it('compare les 7 derniers jours à la moyenne par semaine des 28 derniers', () => {
    const t = loadTrend([...base, done(1), done(3)], today)!;
    expect(t).toMatchObject({ acute: 600, weekly: 600, ratio: 1, pct: 0, level: 'steady' });
    expect(loadTrendText(t, false)).toEqual({ title: 'Charge stable', text: '7 derniers jours : dans sa moyenne.' });
  });

  it('signale une forte hausse, une hausse et une baisse', () => {
    expect(loadTrend([...base, done(0, 10), done(1, 10), done(2, 10), done(3, 10)], today)).toMatchObject({ acute: 2400, weekly: 1050, level: 'spike' });
    expect(loadTrend([...base, done(1, 8), done(2, 8)], today)).toMatchObject({ acute: 960, level: 'up' });
    const down = loadTrend([...base, done(1, 2)], today)!;
    expect(down.level).toBe('down');
    expect(loadTrendText(down, true).title).toBe('Charge en baisse');
    expect(loadTrendText(down, true).text).toContain('−75 % par rapport à ta moyenne');
  });

  it('ne dit rien sans assez de séances à effort noté dans les trois semaines d’avant', () => {
    expect(loadTrend([done(8), done(10), done(1), done(2)], today)).toBeNull();
    expect(loadTrend([done(8, null), done(10, null), done(15, null), done(1)], today)).toBeNull();
    expect(loadTrend([], today)).toBeNull();
  });

  it('ignore les séances annulées, à venir ou plus vieilles que 28 jours', () => {
    const t = loadTrend([...base, done(1), done(3), done(2, 9, { canceled: true }), done(-1, 9), done(28, 9)], today)!;
    expect(t).toMatchObject({ acute: 600, weekly: 600 });
  });
});
