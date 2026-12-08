import { describe, expect, it } from 'vitest';
import { checkProgramDraft, simulateProgram } from './ai-program';
import { methodSkeleton, type MethodInput } from './program-method';
import { cssFromTest, formatRef, ftpFrom20, groupTarget, groupWords, testProposal, vmaFrom6, zoneGroups, zoneRefsFor, zoneTestOf } from './zone-tests';

// D-263 : « Mes zones » (5 ou 7 selon le niveau) et tests qui précisent les repères.

const step = (meters: number) => ({ type: 'step', phase: 'work', measure: { kind: 'distance', meters } });

describe('zones selon le niveau', () => {
  it('confirmé : 7 zones ; débutant ou intermédiaire : 5, qui couvrent les 7 sans trou', () => {
    expect(zoneGroups('advanced')).toHaveLength(7);
    const five = zoneGroups('intermediate');
    expect(five.map((g) => g.code)).toEqual(['Z1-Z2', 'Z3', 'Z4', 'Z5-Z6', 'Z7']);
    expect(five.flatMap((g) => g.zones)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(zoneGroups(null)).toHaveLength(5);
    expect(groupWords(five[0]!)).toBe('très facile ou facile');
  });
});

describe('tests reconnus et repères proposés', () => {
  it('par titre et par sport', () => {
    expect(zoneTestOf('Test 6 minutes', 'running', [])).toEqual({ kind: 'vma6' });
    expect(zoneTestOf('Test 6 minutes (VMA) ou test 5 km', 'triathlon', [])).toEqual({ kind: 'vma6' });
    expect(zoneTestOf('Test 5 km', 'running', [step(5000)])).toEqual({ kind: 'distance', meters: 5000 });
    expect(zoneTestOf('Test 20 minutes (FTP)', 'cycling', [])).toEqual({ kind: 'ftp20' });
    expect(zoneTestOf('Test 400 m puis 200 m (CSS)', 'swimming', [])).toEqual({ kind: 'css' });
    expect(zoneTestOf('Seuil 3 × 10 minutes', 'running', [])).toBeNull();
    expect(zoneTestOf('Test 6 minutes', 'strength', [])).toBeNull();
  });
  it('calculs : VMA du 6 minutes, FTP à 95 %, CSS (T400 − T200) / 2', () => {
    expect(vmaFrom6(1500)).toBe(15);
    expect(ftpFrom20(240)).toBe(228);
    expect(cssFromTest(400, 190)).toBe(105);
    expect(cssFromTest(190, 400)).toBeNull();
    expect(testProposal({ kind: 'vma6' }, 'running', { meters: 1450 })).toEqual({ ref: 'vma', value: 14.5 });
    expect(testProposal({ kind: 'ftp20' }, 'cycling', { watts: 240 })).toEqual({ ref: 'ftp', value: 228 });
    expect(testProposal({ kind: 'css' }, 'swimming', { seconds: 400, seconds200: 190 })).toEqual({ ref: 'css', value: 105 });
    expect(testProposal({ kind: 'distance', meters: 5000 }, 'running', { seconds: 1500 })).toMatchObject({ ref: 'vma' });
    expect(testProposal({ kind: 'css' }, 'swimming', { seconds: 400 })).toEqual({ ref: 'css', value: 106 });
    expect(zoneTestOf('Test 10 km', 'cycling', [step(10000)])).toEqual({ kind: 'distance', meters: 10000 });
  });
  it('la simulation écrit le test du sport, lisible par le contrôle', () => {
    const base: MethodInput = {
      sport: 'cycling', weeks: 4, startMonday: '2027-01-04', level: 'intermediate', practiceStatus: 'regular', experience: '1to3', breakLength: null, resumedSince: null,
      longestRecent: '60to90', weeklySessions: '2to3', weeklyHours: '4to6', availableDays: [2, 4, 7], recentWeeklyMin: null, goal: null, referenceKnown: false,
    };
    for (const sport of ['cycling', 'swimming'] as const) {
      const sk = methodSkeleton({ ...base, sport })!;
      const c = checkProgramDraft(simulateProgram({ text: 'x', weeks: 4, sport, exercises: [], loads: {}, skeleton: sk }), '2027-01-04', 4, { method: true });
      const t = c.weeks[0]!.sessions.find((s) => /^Test/.test(s.title))!;
      expect(zoneTestOf(t.title, sport, [])).toEqual({ kind: sport === 'cycling' ? 'ftp20' : 'css' });
      expect(t.lines.every((l) => l.error === null)).toBe(true);
    }
  });
});

describe('cibles par groupe de zones', () => {
  it('allure, puissance et allure de nage d’un groupe, du plus lent au plus rapide', () => {
    const [easy, , , hard] = zoneGroups('intermediate');
    expect(groupTarget(easy!, 'vma', 15)).toBe('6:05 à 5:05 /km');
    expect(groupTarget(hard!, 'ftp', 240)).toBe('255 à 360 W');
    expect(groupTarget(easy!, 'css', 105)).toBe('2:30 à 1:59 /100 m');
    expect(formatRef('vma', 15.2)).toBe('15,2 km/h');
    expect(formatRef('css', 105)).toBe('1:45 /100 m');
    expect(zoneRefsFor('triathlon')).toEqual(['vma', 'ftp', 'css']);
    expect(zoneRefsFor('trail')).toEqual(['vma']);
    expect(zoneRefsFor('swimming')).toEqual(['css']);
  });
});

