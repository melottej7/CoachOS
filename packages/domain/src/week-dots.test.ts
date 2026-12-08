import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from './dates';
import { weekDots, weekDotsSentence } from './week-dots';

const today = '2026-12-03'; // jeudi
const monday = weekStart(today);
const on = (d: number, state: 'completed' | 'partial' | 'postponed' | 'missed' | null = null) => ({ localDate: addDays(monday, d), state });

describe('weekDots', () => {
  it('donne sept jours du lundi au dimanche', () => {
    const w = weekDots(today, []);
    expect(w.days.map((d) => d.date)).toEqual(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
    expect(w.days.every((d) => d.state === 'none')).toBe(true);
    expect(w.text).toBe('aucune séance publiée cette semaine');
    expect(weekDotsSentence(w)).toBe('Cette semaine : aucune séance publiée.');
  });

  it('distingue faite, partielle, non faite, sans nouvelle et à venir', () => {
    const w = weekDots(today, [on(0, 'completed'), on(1, 'partial'), on(2), on(3), on(5), on(6, 'missed')]);
    expect(w.days.map((d) => d.state)).toEqual(['done', 'partial', 'silent', 'planned', 'none', 'planned', 'missed']);
    expect(w).toMatchObject({ due: 4, done: 2, silent: 1, upcoming: 2 });
    expect(w.text).toBe('2 faites sur 4 · 1 sans nouvelle · 1 non faite · 2 à venir');
  });

  it('la séance du jour sans retour est à venir, pas en retard', () => {
    expect(weekDots(today, [on(3)]).days[3]!.state).toBe('planned');
    expect(weekDots(today, [on(3, 'completed')]).days[3]!.state).toBe('done');
  });

  it('un report compte comme non fait', () => {
    expect(weekDots(today, [on(0, 'postponed')]).days[0]!.state).toBe('missed');
  });

  it('deux séances le même jour : celle qui demande l’attention l’emporte', () => {
    const w = weekDots(today, [on(1, 'completed'), on(1)]);
    expect(w.days[1]).toMatchObject({ state: 'silent', sessions: 2 });
    expect(w.text).toBe('1 faite sur 2 · 1 sans nouvelle');
  });

  it('ignore les séances des autres semaines', () => {
    const w = weekDots(today, [on(-1, 'completed'), on(7)]);
    expect(w.days.every((d) => d.state === 'none')).toBe(true);
  });

  it('dit la semaine en une phrase', () => {
    expect(weekDotsSentence(weekDots(today, [on(0, 'completed'), on(2), on(5)]))).toBe('Cette semaine : lundi faite, mercredi sans nouvelle, samedi à venir.');
  });
});
