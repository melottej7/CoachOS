import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from './dates';
import { daySessionsSummary, weekDots, weekDotsSentence, weekNeedsLook } from './week-dots';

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

  it('une autre semaine que celle d’aujourd’hui : tout le passé sans retour est en retard, tout le futur à venir', () => {
    const past = weekDots(today, [{ localDate: addDays(monday, -7), state: null }, { localDate: addDays(monday, -5), state: 'completed' }, on(0, 'completed')], { monday: addDays(monday, -7) });
    expect(past.days[0]!.date).toBe(addDays(monday, -7));
    expect(past.days.map((d) => d.state)).toEqual(['silent', 'none', 'done', 'none', 'none', 'none', 'none']);
    expect(weekDotsSentence(past)).toBe('Semaine affichée : lundi sans nouvelle, mercredi faite.');
    const next = weekDots(today, [{ localDate: addDays(monday, 8), state: null }], { monday: addDays(monday, 9) });
    expect(next.days[1]!.state).toBe('planned');
    expect(weekDots(today, [], { monday: addDays(monday, 7) }).text).toBe('aucune séance publiée');
  });

  it('pour l’élève, « sans nouvelle » se dit « retour à envoyer »', () => {
    const w = weekDots(today, [on(0), on(1), on(2, 'completed')], { viewer: 'athlete' });
    expect(w.text).toBe('1 faite sur 3 · 2 retours à envoyer');
    expect(weekDotsSentence(w)).toBe('Cette semaine : lundi retour à envoyer, mardi retour à envoyer, mercredi faite.');
  });
});

describe('daySessionsSummary (Mon calendrier recentré)', () => {
  const at = (d: number, state: 'completed' | 'partial' | 'postponed' | 'missed' | null = null) => on(d, state);
  it('résume une journée passée : faites et à regarder', () => {
    const r = daySessionsSummary(today, [at(1, 'completed'), at(1, 'completed'), at(1), at(1, 'missed'), at(1, 'partial')]);
    expect(r).toMatchObject({ total: 5, done: 2, silent: 1, missed: 1, partial: 1, attention: 3 });
    expect(r.text).toBe('5 séances · 2 faites · 3 à regarder');
  });
  it('une journée à venir se dit « prévues »', () => {
    expect(daySessionsSummary(today, [at(5), at(5)]).text).toBe('2 séances prévues');
    expect(daySessionsSummary(today, [at(5)]).text).toBe('1 séance prévue');
  });
  it('aujourd’hui mêle faites et à venir ; rien de prévu donne un texte vide', () => {
    expect(daySessionsSummary(today, [at(3, 'completed'), at(3)]).text).toBe('2 séances · 1 faite · 1 à venir');
    expect(daySessionsSummary(today, []).text).toBe('');
  });
});

describe('weekNeedsLook', () => {
  it('une semaine faite ou à venir va bien ; un silence ou un manque est à regarder', () => {
    expect(weekNeedsLook(weekDots(today, [on(0, 'completed'), on(5)]))).toBe(false);
    expect(weekNeedsLook(weekDots(today, [on(0, 'completed'), on(1)]))).toBe(true);
    expect(weekNeedsLook(weekDots(today, [on(2, 'missed')]))).toBe(true);
    expect(weekNeedsLook(weekDots(today, []))).toBe(false);
  });
});
