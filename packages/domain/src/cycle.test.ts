import { describe, expect, it } from 'vitest';
import {
  cycleAlert, cycleDayOf, cycleStats, daysBetween, flagChanges, hardDaysBetween, newCarnet, nextPeriod, periodDaysBetween,
  predictedStarts, readCarnet, symptomTrends, dayFlagsSchema, type CycleCarnet,
} from './index';

// D-213 · « Mon cycle » : prévision d’après ses propres cycles, jours difficiles choisis, tendances, signal doux, jours signalés.

const carnet = (starts: string[], over: Partial<CycleCarnet['settings']> = {}): CycleCarnet => ({ ...newCarnet(starts[0]!, over), starts });

describe('prévision des règles (D-213)', () => {
  it('un seul début noté : le réglage fait foi, fourchette de deux jours', () => {
    const c = newCarnet('2026-11-10', { cycleLength: 30 });
    expect(cycleStats(c)).toEqual({ length: 30, spread: 0, observed: 0 });
    expect(nextPeriod(c, '2026-11-20')).toEqual({ date: '2026-12-10', from: '2026-12-08', to: '2026-12-12', late: 0 });
    expect(predictedStarts(c, '2027-01-31')).toEqual(['2026-12-10', '2027-01-09']);
  });

  it('ses cycles notés remplacent le réglage ; la fourchette suit leur écart', () => {
    const c = carnet(['2026-08-01', '2026-08-27', '2026-09-24', '2026-10-20'], { cycleLength: 35 });
    expect(cycleStats(c)).toEqual({ length: 27, spread: 2, observed: 3 });
    expect(nextPeriod(c, '2026-10-25')).toMatchObject({ date: '2026-11-16', from: '2026-11-15', to: '2026-11-17', late: 0 });
  });

  it('un oubli (cycle de 70 jours) ne fausse pas la moyenne', () => {
    expect(cycleStats(carnet(['2026-05-01', '2026-07-10', '2026-08-07'])).length).toBe(28);
  });

  it('règles en retard : la date attendue et les jours de retard', () => {
    expect(nextPeriod(newCarnet('2026-10-01'), '2026-11-02')).toEqual({ date: '2026-10-29', from: '2026-10-29', to: '2026-10-29', late: 4 });
  });

  it('jour du cycle et jours de règles (notés puis prévus)', () => {
    const c = newCarnet('2026-11-01', { periodLength: 3 });
    expect(cycleDayOf(c, '2026-10-31')).toBeNull();
    expect(cycleDayOf(c, '2026-11-05')).toBe(5);
    const m = periodDaysBetween(c, '2026-11-01', '2026-12-31');
    expect([...m.entries()].sort()).toEqual([
      ['2026-11-01', 'logged'], ['2026-11-02', 'logged'], ['2026-11-03', 'logged'],
      ['2026-11-29', 'predicted'], ['2026-11-30', 'predicted'], ['2026-12-01', 'predicted'], ['2026-12-27', 'predicted'], ['2026-12-28', 'predicted'], ['2026-12-29', 'predicted'],
    ].sort());
  });
});

describe('jours difficiles, à sa façon (D-213)', () => {
  it('les jours cochés autour des règles notées et prévues, dans la fenêtre seulement', () => {
    const c = newCarnet('2026-11-01', { hardDays: [-1, 0, 1] });
    expect(hardDaysBetween(c, '2026-11-02', '2026-12-31')).toEqual(['2026-11-02', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-26', '2026-12-27', '2026-12-28']);
  });

  it('la veille d’un début prévu juste après la fenêtre compte aussi', () => {
    expect(hardDaysBetween(newCarnet('2026-11-01', { hardDays: [-2] }), '2026-11-01', '2026-11-27')).toEqual(['2026-11-27']);
  });

  it('aucun jour coché : rien n’est signalé', () => {
    expect(hardDaysBetween(newCarnet('2026-11-01', { hardDays: [] }), '2026-11-01', '2026-12-31')).toEqual([]);
  });
});

describe('ce qui revient chez elle (D-213)', () => {
  it('un symptôme noté dans la même période d’au moins la moitié de ses cycles, deux fois au moins', () => {
    const c = carnet(['2026-08-01', '2026-08-29', '2026-09-26']);
    c.days = {
      '2026-08-01': { symptoms: ['fatigue', 'cramps'] }, '2026-08-30': { symptoms: ['fatigue'] }, '2026-09-26': { symptoms: ['headache'] },
      '2026-07-30': { symptoms: ['mood'] }, '2026-08-27': { symptoms: ['mood'] },
    };
    expect(symptomTrends(c, '2026-10-10')).toEqual([
      { phase: 'before', symptom: 'mood', count: 2, of: 3 },
      { phase: 'start', symptom: 'fatigue', count: 2, of: 3 },
    ]);
  });

  it('moins de deux cycles renseignés : rien à dire', () => {
    const c = carnet(['2026-08-01', '2026-08-29']);
    c.days = { '2026-08-01': { symptoms: ['fatigue'] } };
    expect(symptomTrends(c, '2026-10-10')).toEqual([]);
  });
});

describe('signal doux vers un médecin (D-213)', () => {
  it('plus de règles depuis 90 jours, hors contraception hormonale', () => {
    expect(cycleAlert(newCarnet('2026-08-01'), '2026-10-30')).toEqual({ kind: 'absent', days: 90 });
    expect(cycleAlert(newCarnet('2026-08-01'), '2026-10-29')).toBeNull();
    expect(cycleAlert(newCarnet('2026-08-01', { hormonal: true }), '2026-12-30')).toBeNull();
  });

  it('cycles très irréguliers (plus de 20 jours d’écart), pas des variations ordinaires', () => {
    expect(cycleAlert(carnet(['2026-05-01', '2026-05-23', '2026-07-08', '2026-08-02']), '2026-08-10')).toEqual({ kind: 'irregular' });
    expect(cycleAlert(carnet(['2026-05-01', '2026-05-28', '2026-06-27', '2026-07-24']), '2026-08-10')).toBeNull();
  });
});

describe('jours signalés au coach (D-213)', () => {
  it('ajoute les nouveaux, retire ceux qui ne sont plus voulus, jamais ceux ajoutés à la main', () => {
    expect(flagChanges(['2026-12-02', '2026-12-03'], ['2026-12-01', '2026-12-02', '2026-12-10'], ['2026-12-10']))
      .toEqual({ add: ['2026-12-03'], remove: ['2026-12-01'] });
  });

  it('la requête ne porte que des dates', () => {
    expect(dayFlagsSchema.safeParse({ add: ['2026-12-02'] }).success).toBe(true);
    expect(dayFlagsSchema.safeParse({ add: ['2026-12-02'], reason: 'règles' }).success).toBe(false);
    expect(dayFlagsSchema.safeParse({ add: ['demain'] }).success).toBe(false);
  });
});

describe('carnet exporté puis importé (D-213)', () => {
  it('relit son propre fichier, refuse le reste', () => {
    const c = carnet(['2026-09-01', '2026-08-01']);
    const back = readCarnet(JSON.parse(JSON.stringify(c)));
    expect(back.ok && back.carnet.starts).toEqual(['2026-08-01', '2026-09-01']);
    expect(readCarnet({ kind: 'autre' })).toEqual({ ok: false, error: 'Ce fichier n’est pas un carnet « Mon cycle » de CoachOS.' });
  });

  it('écart en jours', () => {
    expect(daysBetween('2026-10-25', '2026-11-01')).toBe(7);
  });
});
