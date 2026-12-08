import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { streak } from './streak';
import type { WeekDotSession } from './week-dots';

// Décision 2026-12-08-audit-interface : semaines complètes d’affilée, sans comparaison entre élèves.
const today = '2026-12-10'; // jeudi
const s = (localDate: string, state: WeekDotSession['state']): WeekDotSession => ({ localDate, state });

describe('ligne de régularité après le retour', () => {
  it('semaine en cours complète, et deux semaines complètes avant : 3 d’affilée', () => {
    const r = streak(today, [
      s('2026-12-07', 'completed'), s('2026-12-10', 'partial'),
      s('2026-11-30', 'completed'), s('2026-12-02', 'completed'),
      s('2026-11-24', 'completed'),
      s('2026-11-17', 'missed'),
    ]);
    expect(r).toMatchObject({ weeks: 3, thisWeekComplete: true, text: 'Semaine complète · 3 semaines complètes d’affilée' });
  });

  it('semaine en cours pas finie : le compte de la semaine, puis la série d’avant', () => {
    const r = streak(today, [s('2026-12-08', 'completed'), s('2026-12-12', null), s('2026-12-01', 'completed'), s('2026-11-25', 'completed')]);
    expect(r).toMatchObject({ weeks: 2, done: 1, total: 2, thisWeekComplete: false, text: '1 séance faite sur 2 cette semaine · 2 semaines complètes d’affilée' });
  });

  it('une semaine sans séance ne casse pas la série ; une séance non faite la casse', () => {
    expect(streak(today, [s('2026-12-08', 'completed'), s('2026-11-24', 'completed')]).weeks).toBe(2);
    expect(streak(today, [s('2026-12-08', 'completed'), s('2026-12-01', 'postponed'), s('2026-11-24', 'completed')]).weeks).toBe(1);
  });

  it('rien de fait cette semaine : pas de ligne ; une seule semaine : « Semaine complète »', () => {
    expect(streak(today, [s('2026-12-08', 'missed')]).text).toBeNull();
    expect(streak(today, []).text).toBeNull();
    expect(streak(today, [s('2026-12-08', 'completed')]).text).toBe('Semaine complète');
  });

  it('plafonnée à 12 semaines', () => {
    const many = Array.from({ length: 20 }, (_, i) => s(addDays('2026-12-08', -7 * i), 'completed'));
    expect(streak(today, many).weeks).toBe(12);
  });
});
