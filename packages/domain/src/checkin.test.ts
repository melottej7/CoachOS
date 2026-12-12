import { describe, expect, it } from 'vitest';
import { checkinSchema, checkinScore, checkinTrend, checkinWeekFor, type Checkin } from './checkin';

const c = (weekStart: string, energy: number, drive: number, load: number, time: number): Checkin => ({ weekStart, energy, drive, load, time });

describe('point de la semaine', () => {
  it('porte sur la semaine en cours du vendredi au dimanche, sur la semaine passée lundi et mardi, sur rien sinon', () => {
    expect(checkinWeekFor('2026-12-04')).toBe('2026-11-30'); // vendredi
    expect(checkinWeekFor('2026-12-06')).toBe('2026-11-30'); // dimanche
    expect(checkinWeekFor('2026-12-07')).toBe('2026-11-30'); // lundi
    expect(checkinWeekFor('2026-12-08')).toBe('2026-11-30'); // mardi
    expect(checkinWeekFor('2026-12-09')).toBeNull(); // mercredi
    expect(checkinWeekFor('2026-12-10')).toBeNull(); // jeudi
    expect(checkinWeekFor('2026-12-11')).toBe('2026-12-07');
  });

  it('refuse toute réponse hors de 1 à 5 et tout champ inconnu (aucune donnée de santé, aucun texte)', () => {
    expect(checkinSchema.safeParse(c('2026-11-30', 3, 4, 5, 1)).success).toBe(true);
    expect(checkinSchema.safeParse(c('2026-11-30', 0, 4, 5, 1)).success).toBe(false);
    expect(checkinSchema.safeParse({ ...c('2026-11-30', 3, 4, 5, 1), sommeil: 2 }).success).toBe(false);
    expect(checkinSchema.safeParse({ ...c('2026-11-30', 3, 4, 5, 1), comment: 'mal au genou' }).success).toBe(false);
  });

  it('baisse : un point de moyenne en moins, ou une réponse qui perd deux points', () => {
    expect(checkinScore(c('x', 4, 4, 3, 3))).toBe(3.5);
    const steady = [c('2026-11-30', 4, 4, 3, 4), c('2026-11-23', 4, 4, 4, 4), c('2026-11-16', 4, 3, 4, 4)];
    expect(checkinTrend(steady)).toMatchObject({ drop: false, reasons: [] });
    const mean = checkinTrend([c('2026-11-30', 3, 3, 3, 3), c('2026-11-23', 4, 4, 4, 4), c('2026-11-16', 4, 4, 4, 4)]);
    expect(mean.drop).toBe(true);
    expect(mean.text).toMatch(/^En baisse : Énergie 3 sur 5, contre 4/);
    const one = checkinTrend([c('2026-11-30', 2, 4, 4, 4), c('2026-11-23', 4, 4, 4, 4)]);
    expect(one).toMatchObject({ drop: true, reasons: ['Énergie 2 sur 5, contre 4'] });
  });

  it('premier point : signalé seulement s’il est bas ; aucun point : rien', () => {
    expect(checkinTrend([c('2026-11-30', 2, 2, 2, 2)])).toMatchObject({ drop: true });
    expect(checkinTrend([c('2026-11-30', 4, 3, 4, 3)])).toMatchObject({ drop: false, text: 'Premier point : 3,5 sur 5 en moyenne.' });
    expect(checkinTrend([])).toMatchObject({ drop: false, text: 'Aucun point reçu pour l’instant.' });
  });
});
