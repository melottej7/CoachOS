import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from './dates';
import { enduranceScore, scoreDeltaText, scoreRules, scoreSentence, scoreWord, type ScoreItem } from './endurance-score';

const today = '2026-12-03'; // jeudi
const monday = weekStart(today);
/** Séance de la semaine k (0 = semaine en cours, 1 = la précédente…), jour d (0 = lundi). */
const it_ = (k: number, d: number, x: Partial<ScoreItem> = {}): ScoreItem => ({
  localDate: addDays(monday, -7 * k + d), sport: 'running', canceled: false, plannedSeconds: 3000, state: 'completed', doneSeconds: null, ...x,
});
/** Trois séances par semaine (lundi, mercredi, samedi) pour les semaines de `from` à `to` (du passé vers maintenant). */
const weeksOf = (from: number, to: number, x: (k: number, n: number) => Partial<ScoreItem> = () => ({})) =>
  Array.from({ length: from - to + 1 }, (_, i) => from - i).flatMap((k) => [0, 2, 5].map((d, n) => it_(k, d, x(k, n))));
const score = (items: ScoreItem[], day = today) => enduranceScore(items, day);

describe('score d’endurance : régularité', () => {
  it('monte chaque semaine quand l’élève est régulier, sans dépasser 100', () => {
    const s = score(weeksOf(40, 1));
    expect(s.weeks).toHaveLength(12);
    expect(s.score).toBeGreaterThan(95);
    expect(s.score).toBeLessThanOrEqual(100);
    const young = score(weeksOf(10, 1));
    const v = young.weeks.map((w) => w.score);
    expect(v.slice(0, -1).every((x, i) => v[i + 1]! >= x)).toBe(true);
    expect(young.status).toBe('up');
    expect(young.delta).toBeGreaterThan(5);
  });

  it('un élève irrégulier a un score plus bas et le voit baisser doucement', () => {
    const regular = score(weeksOf(16, 1)).score!;
    const dropped = score(weeksOf(16, 1, (k, n) => (k <= 4 && n > 0 ? { state: 'missed' } : {})));
    expect(dropped.score!).toBeLessThan(regular);
    expect(dropped.status).toBe('down');
    expect(dropped.delta!).toBeGreaterThan(-15); // doucement
  });

  it('descend moins vite qu’il ne monte', () => {
    const up = score(weeksOf(6, 1)).score! - score(weeksOf(7, 2).slice(3), addDays(monday, -4)).score!;
    const base = score(weeksOf(12, 2), addDays(monday, -3)).score!;
    const down = base - score([...weeksOf(12, 2), ...weeksOf(1, 1, () => ({ state: 'missed' }))]).score!;
    expect(down).toBeGreaterThan(0);
    expect(down).toBeLessThan(8);
    expect(up).toBeGreaterThanOrEqual(0);
  });

  it('le retour du jour fait bouger le score tout de suite', () => {
    const before = score(weeksOf(8, 1));
    const after = score([...weeksOf(8, 1), it_(0, 0), it_(0, 2), it_(0, 5, { state: null })]);
    expect(after.score!).toBeGreaterThan(before.score!);
    expect(after.week).toEqual({ done: 2, planned: 3 });
  });
});

describe('score d’endurance : ne jamais pousser à trop en faire', () => {
  it('faire plus long que prévu ou noter un gros effort ne rapporte rien', () => {
    expect(score(weeksOf(8, 1, () => ({ doneSeconds: 9000 }))).score).toBe(score(weeksOf(8, 1)).score);
    expect(score(weeksOf(8, 1, () => ({ state: 'partial', doneSeconds: 9000 }))).score).toBe(score(weeksOf(8, 1)).score);
  });

  it('une semaine légère suivie vaut une semaine chargée suivie ; une semaine sans séance ne change rien', () => {
    const light = [...weeksOf(8, 2), it_(1, 2, { plannedSeconds: 1200 })];
    expect(score(light).score).toBe(score(weeksOf(8, 1)).score);
    const withRest = score(weeksOf(8, 2));
    expect(withRest.weeks.at(-1)!.score).toBe(withRest.weeks.at(-2)!.score);
  });

  it('annulée, reportée, fatigue, « pas à 100 % » : rien n’est retiré', () => {
    const ref = score(weeksOf(8, 2)).score;
    const x: Partial<ScoreItem>[] = [
      { canceled: true, state: null }, { state: 'postponed' }, { state: 'missed', difficulties: ['fatigue'] }, { state: 'missed', readiness: 'not_quite' },
    ];
    for (const y of x) expect(score([...weeksOf(8, 2), ...weeksOf(1, 1, () => y)]).score).toBe(ref);
    expect(score([...weeksOf(8, 2), ...weeksOf(1, 1, () => ({ state: 'missed', difficulties: ['time'] }))]).score!).toBeLessThan(ref!);
  });

  it('après un « Non, pas à 100 % », les séances sans retour ne comptent plus jusqu’à la reprise', () => {
    const ref = score(weeksOf(12, 6)).score;
    const stopped = [...weeksOf(12, 6), it_(5, 0, { state: 'missed', readiness: 'no' }), ...weeksOf(4, 1, () => ({ state: null }))];
    const s = score(stopped);
    expect(s.score).toBe(ref);
    expect(s.status).toBe('resting');
    expect(s.noFeedback).toBe(0);
    expect(score([...stopped, it_(0, 0)]).score!).toBeGreaterThan(ref! - 1);
  });

  it('un arrêt : le score baisse deux semaines puis attend ; il repart à la reprise', () => {
    const base = weeksOf(20, 8);
    const two = score([...base, ...weeksOf(7, 6, () => ({ state: null }))]);
    const long = score([...base, ...weeksOf(7, 1, () => ({ state: null }))]);
    expect(long.status).toBe('paused');
    expect(long.score).toBe(two.score);
    expect(long.score!).toBeGreaterThan(score(base, addDays(monday, -50)).score! * 0.85);
    const back = score([...base, ...weeksOf(7, 2, () => ({ state: null })), ...weeksOf(1, 1), it_(0, 0)]);
    expect(back.status).not.toBe('paused');
    expect(back.score!).toBeGreaterThan(long.score!);
  });
});

describe('score d’endurance : peu de données, données manquantes', () => {
  it('nouvel élève : pas de chiffre, mais ce qui manque', () => {
    const none = score([]);
    expect(none).toMatchObject({ status: 'building', score: null, delta: null, sessionsLeft: 3, needsSecondWeek: true, weeks: [] });
    const sameWeek = score(weeksOf(1, 1));
    expect(sameWeek).toMatchObject({ status: 'building', score: null, sessionsLeft: 0, needsSecondWeek: true });
    expect(scoreSentence(none, true)).toContain('Encore 3 séances faites');
    expect(scoreSentence(sameWeek, true)).toContain('une autre semaine');
    const ready = score([...weeksOf(2, 1)]);
    expect(ready.score).toBeGreaterThan(0);
    expect(ready.delta).toBeNull();
  });

  it('les séances d’avant la première séance faite ne comptent pas', () => {
    expect(score([...weeksOf(20, 9, () => ({ state: null })), ...weeksOf(8, 1)]).score).toBe(score(weeksOf(8, 1)).score);
  });

  it('marche sans aucune durée, et une séance sans durée prend la durée habituelle', () => {
    const bare = score(weeksOf(8, 1, () => ({ plannedSeconds: null })));
    expect(bare.score).toBe(score(weeksOf(8, 1)).score);
    const mixed = score(weeksOf(8, 1, (_, n) => (n === 0 ? { plannedSeconds: null } : {})));
    expect(mixed.score).toBe(bare.score);
    expect(Number.isFinite(score(weeksOf(8, 1, () => ({ plannedSeconds: 0 }))).score!)).toBe(true);
  });

  it('une séance en partie compte au moins pour moitié', () => {
    const half = score(weeksOf(30, 1, () => ({ state: 'partial' }))).score!;
    expect(half).toBeGreaterThan(45);
    expect(half).toBeLessThan(52);
    expect(score(weeksOf(30, 1, () => ({ state: 'partial', doneSeconds: 2700 }))).score!).toBeGreaterThan(half);
  });

  it('sans retour : trois jours pour répondre avant que la séance compte comme non faite', () => {
    const fresh = score([...weeksOf(8, 1), it_(0, 2, { state: null })]); // hier
    expect(fresh.score).toBe(score(weeksOf(8, 1)).score);
    expect(fresh.noFeedback).toBe(0);
    const late = score([...weeksOf(8, 1), it_(0, 0, { state: null })]); // lundi, il y a trois jours
    expect(late.noFeedback).toBe(1);
  });

  it('le renforcement compte pour moitié, et seul il donne un score de régularité', () => {
    const missRun = score(weeksOf(12, 1, (_, n) => (n === 0 ? { state: 'missed' } : { sport: 'strength' }))).score!;
    const missStrength = score(weeksOf(12, 1, (_, n) => (n === 0 ? { state: 'missed', sport: 'strength' } : {}))).score!;
    expect(missStrength).toBeGreaterThan(missRun);
    const only = score(weeksOf(8, 1, () => ({ sport: 'strength' })));
    expect(only.kind).toBe('strength');
    expect(only.score).toBe(score(weeksOf(8, 1)).score);
    expect(scoreRules(only, true).join(' ')).not.toContain('pour moitié');
  });

  it('textes : le sens est écrit, sans jargon', () => {
    expect(scoreDeltaText(6)).toBe('+6 points en 4 semaines');
    expect(scoreDeltaText(-1)).toBe('−1 point en 4 semaines');
    expect(scoreDeltaText(0)).toBe('Stable sur 4 semaines');
    expect(scoreDeltaText(null)).toBeNull();
    expect([10, 30, 60, 90].map(scoreWord)).toEqual(['Ça démarre', 'Ça se construit', 'Solide', 'Très solide']);
    expect(scoreRules({ kind: 'endurance' }, true).join(' ')).not.toMatch(/RPE|EWMA|TSS/);
  });
});
