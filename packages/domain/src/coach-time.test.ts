import { describe, expect, it } from 'vitest';
import {
  clockHide, clockSeconds, clockShow, clockTouch, formatActive, GESTURE_METHODS, IDLE_GRACE_MS, isGestureMethod, MAX_SAMPLE_SECONDS,
  medianOf, startClock, summarizeTime, timeWindows, type TimeSample,
} from './coach-time';

// D-264 : le temps actif du coach, geste par geste, et le temps gagné face à sa propre référence.

const S = 1000;

describe('chronomètre du temps actif', () => {
  it('compte le temps entre deux gestes du coach', () => {
    let c = startClock(0);
    c = clockTouch(c, 10 * S);
    c = clockTouch(c, 40 * S);
    expect(clockSeconds(c, 45 * S)).toBe(45);
  });

  it('s’arrête après deux minutes sans geste : un onglet oublié ne compte pas', () => {
    let c = startClock(0);
    c = clockTouch(c, 30 * S);
    c = clockTouch(c, 30 * S + 20 * 60 * S); // vingt minutes plus tard
    expect(clockSeconds(c, 30 * S + 20 * 60 * S)).toBe(30 + IDLE_GRACE_MS / S);
    expect(clockSeconds(startClock(0), 3_600 * S)).toBe(IDLE_GRACE_MS / S);
  });

  it('ne compte pas l’onglet caché, et repart quand il revient', () => {
    let c = startClock(0);
    c = clockHide(c, 20 * S);
    expect(clockSeconds(c, 10 * 60 * S)).toBe(20);
    c = clockTouch(c, 5 * 60 * S); // un événement pendant que l’onglet est caché ne compte rien
    c = clockShow(c, 10 * 60 * S);
    c = clockTouch(c, 10 * 60 * S + 15 * S);
    expect(clockSeconds(c, 10 * 60 * S + 15 * S)).toBe(35);
  });

  it('est borné à trois heures', () => {
    let c = startClock(0);
    for (let t = 60 * S; t <= 5 * 3_600 * S; t += 60 * S) c = clockTouch(c, t);
    expect(clockSeconds(c, 5 * 3_600 * S)).toBe(MAX_SAMPLE_SECONDS);
  });
});

describe('comptes par geste', () => {
  const at = Date.UTC(2026, 11, 7, 10);
  const sample = (gesture: TimeSample['gesture'], method: TimeSample['method'], seconds: number, when = at): TimeSample => ({ gesture, method, seconds, at: when });
  const samples = [
    sample('session', 'hand', 600), sample('session', 'hand', 420), sample('session', 'ai', 120), sample('session', 'template', 60),
    sample('review', 'hand', 90), sample('review', 'ai', 45),
    sample('program', 'ai', 1_500),
    sample('session', 'hand', 999, at - 30 * 86_400_000), // hors période
  ];

  it('fois, temps passé, médiane, détail par façon', () => {
    const t = summarizeTime(samples, {}, at - 3_600_000);
    expect(t.count).toBe(7);
    expect(t.totalSeconds).toBe(600 + 420 + 120 + 60 + 90 + 45 + 1_500);
    const session = t.gestures.find((g) => g.gesture === 'session')!;
    expect(session).toMatchObject({ count: 4, totalSeconds: 1_200, medianSeconds: 270, referenceMinutes: null, savedSeconds: null });
    expect(session.byMethod).toEqual([
      { method: 'hand', count: 2, medianSeconds: 510 },
      { method: 'template', count: 1, medianSeconds: 60 },
      { method: 'ai', count: 1, medianSeconds: 120 },
    ]);
    expect(t.savedSeconds).toBeNull();
  });

  it('temps gagné = fois × référence du coach − temps mesuré, même négatif ; rien sans référence', () => {
    const t = summarizeTime(samples, { session: 15, review: 1 }, at - 3_600_000);
    const g = Object.fromEntries(t.gestures.map((x) => [x.gesture, x.savedSeconds]));
    expect(g).toEqual({ session: 4 * 15 * 60 - 1_200, review: 2 * 60 - 135, program: null });
    expect(t.savedSeconds).toBe(2_400 + -15);
  });

  it('une référence sans aucun geste dans la période ne fait rien gagner', () => {
    const t = summarizeTime(samples, { program: 120 }, at + 1);
    expect(t.count).toBe(0);
    expect(t.savedSeconds).toBeNull();
  });

  it('médiane', () => {
    expect(medianOf([])).toBeNull();
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([1, 2, 3, 10])).toBe(3); // 2,5 arrondi
  });

  it('chaque geste n’accepte que ses façons', () => {
    expect(isGestureMethod('review', 'ai')).toBe(true);
    expect(isGestureMethod('review', 'template')).toBe(false);
    expect(isGestureMethod('program', 'hand')).toBe(false);
    expect(GESTURE_METHODS.session[0]).toBe('hand');
  });
});

describe('périodes et affichage', () => {
  it('semaine depuis lundi, mois depuis le 1er, dans le fuseau de l’espace', () => {
    const w = timeWindows(new Date('2026-12-09T08:00:00Z'), 'Europe/Brussels'); // mercredi
    expect(new Date(w.week).toISOString()).toBe('2026-12-06T23:00:00.000Z');
    expect(new Date(w.month).toISOString()).toBe('2026-11-30T23:00:00.000Z');
  });

  it('durées lisibles', () => {
    expect(formatActive(42)).toBe('42 s');
    expect(formatActive(250)).toBe('4 min');
    expect(formatActive(3_900)).toBe('1 h 05');
    expect(formatActive(7_200)).toBe('2 h');
  });
});
