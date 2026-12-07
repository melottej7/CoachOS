import { describe, expect, it } from 'vitest';
import {
  PREFERRED_TIME_LABELS, athleteProfileSchema, bilanCompletion, bilanEstimates, bilanSports, bilanSteps, cssFrom400, deriveBilan, describeReference, equipmentFor,
  goalDistancesFor, nextSources, parseMinSec, parseWith, refKindsFor, resumeStep, vmaFromBilan,
} from './index';

describe('bilan d’arrivée (D-054)', () => {
  it('les écrans s’adaptent aux réponses, comme dans Foulée', () => {
    expect(bilanSteps({})).toEqual(['sport', 'status', 'experience', 'sessions', 'longest', 'level', 'hours', 'days', 'time', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSteps({ practiceStatus: 'resumed' })).toEqual(['sport', 'status', 'experience', 'break', 'resumed', 'sessions', 'volume', 'longest', 'level', 'hours', 'days', 'time', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSteps({ practiceStatus: 'stopped' })).toEqual(['sport', 'status', 'experience', 'break', 'level', 'hours', 'days', 'time', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSteps({ practiceStatus: 'beginner' })).toEqual(['sport', 'status', 'sessions', 'longest', 'hours', 'days', 'time', 'equipment', 'goal', 'commitment', 'recap']);
  });

  it('réponses déduites, complétude, reprise au premier écran sans réponse', () => {
    const b = deriveBilan({ sport: 'running', practiceStatus: 'beginner', weeklySessions: '2to3' });
    expect(b).toMatchObject({ experience: 'lt1', level: 'beginner' });
    expect(bilanCompletion(b)).toEqual({ answered: 3, total: 3, complete: true });
    const r = { sport: 'cycling' as const, practiceStatus: 'resumed' as const, experience: '3to5' as const };
    expect(bilanCompletion(r)).toEqual({ answered: 3, total: 7, complete: false });
    expect(resumeStep(r)).toBe('break');
    expect(deriveBilan({ practiceStatus: 'stopped', weeklySessions: '4to5' })).toMatchObject({ weeklySessions: '0to1' });
  });

  it('cohérence vérifiée à l’envoi : durée d’arrêt et date de reprise', () => {
    const base = { sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3' };
    expect(parseWith(athleteProfileSchema, { ...base, practiceStatus: 'resumed', breakLength: '3to6m' }).ok).toBe(false);
    expect(parseWith(athleteProfileSchema, { ...base, practiceStatus: 'resumed', breakLength: '3to6m', resumedSince: '1to3m' }).ok).toBe(true);
    expect(parseWith(athleteProfileSchema, base).ok).toBe(true); // profils déjà enregistrés sans les nouvelles questions
  });

  it('provenance : les champs modifiés prennent la nouvelle source', () => {
    const prev = { sport: 'running' as const, level: 'intermediate' as const, mainGoal: 'Finir un 10 km' };
    const next = parseWith(athleteProfileSchema, { sport: 'running', level: 'advanced', experience: '1to3', weeklySessions: '2to3', mainGoal: 'Finir un 10 km' });
    if (!next.ok) throw new Error('profil invalide');
    expect(nextSources(prev, next.value, { sport: 'athlete', level: 'athlete', mainGoal: 'athlete' }, 'interview'))
      .toEqual({ sport: 'athlete', level: 'interview', experience: 'interview', weeklySessions: 'interview', mainGoal: 'athlete' });
  });

  it('profil antérieur sans provenance : les réponses inchangées restent déclarées par l’élève', () => {
    const prev = { sport: 'cycling' as const, level: 'intermediate' as const };
    const next = parseWith(athleteProfileSchema, { sport: 'cycling', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', practiceStatus: 'regular' });
    if (!next.ok) throw new Error('profil invalide');
    expect(nextSources({ ...prev, experience: '1to3', weeklySessions: '2to3' }, next.value, {}, 'interview'))
      .toEqual({ sport: 'athlete', level: 'athlete', experience: 'athlete', weeklySessions: 'athlete', practiceStatus: 'interview' });
  });

  it('temps, préférences et matériel (D-066) : facultatifs, matériel selon le sport, valeurs bornées', () => {
    const base = { sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3' };
    const ok = parseWith(athleteProfileSchema, { ...base, weekdayMinutes: '45to60', preferredTime: 'morning', longDay: 7, equipment: ['track', 'gps_watch', 'track'], practicalConstraints: '  Horaires décalés  ' });
    expect(ok.ok && ok.value).toMatchObject({ weekdayMinutes: '45to60', preferredTime: 'morning', longDay: 7, equipment: ['gps_watch', 'track'], practicalConstraints: 'Horaires décalés' });
    expect(parseWith(athleteProfileSchema, base).ok && (parseWith(athleteProfileSchema, base) as { value: { equipment: unknown } }).value.equipment).toEqual([]);
    expect(parseWith(athleteProfileSchema, { ...base, longDay: 8 }).ok).toBe(false);
    expect(parseWith(athleteProfileSchema, { ...base, equipment: ['hr_strap'] }).ok).toBe(false); // pas de capteur cardiaque
    expect(parseWith(athleteProfileSchema, { ...base, practicalConstraints: 'x'.repeat(301) }).ok).toBe(false);
    expect(equipmentFor('swimming')).toContain('pool');
    expect(equipmentFor('running')).not.toContain('pool');
    expect(bilanCompletion({ ...base, practiceStatus: 'regular' } as never).complete).toBe(true); // les nouveaux écrans ne bloquent pas l’envoi
  });
});

describe('bilan multisport et musculation (D-108)', () => {
  it('plusieurs sports : on demande le principal ; musculation : pas de « plus longue sortie », question « à travailler »', () => {
    expect(bilanSteps({ sport: 'running', otherSports: ['strength'] })).toEqual(['sport', 'mainSport', 'status', 'experience', 'sessions', 'longest', 'level', 'reference', 'focus', 'hours', 'days', 'time', 'place', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSteps({ sport: 'strength' })).toEqual(['sport', 'status', 'experience', 'sessions', 'level', 'focus', 'hours', 'days', 'time', 'place', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSports({ sport: 'strength', otherSports: ['running', 'strength'] })).toEqual(['strength', 'running']);
  });
  it('réponses déduites : principal retiré des autres sports, pas de séance longue en musculation, rien à travailler sans musculation', () => {
    expect(deriveBilan({ sport: 'strength', otherSports: ['strength', 'running'], longestRecent: '30to45', longDay: 6 })).toMatchObject({ otherSports: ['running'], longestRecent: null, longDay: null });
    expect(deriveBilan({ sport: 'running', strengthFocus: ['muscle'] }).strengthFocus).toEqual([]);
    const p = parseWith(athleteProfileSchema, { sport: 'running', otherSports: ['strength', 'strength'], strengthFocus: ['muscle', 'mobility'], level: 'intermediate', experience: '1to3', weeklySessions: '2to3' });
    expect(p.ok && p.value).toMatchObject({ otherSports: ['strength'], strengthFocus: ['muscle', 'mobility'] });
    expect(parseWith(athleteProfileSchema, { sport: 'running', strengthFocus: ['poids'], level: 'intermediate', experience: '1to3', weeklySessions: '2to3' }).ok).toBe(false);
  });
});

describe('moment préféré (D-109)', () => {
  it('« L’après-midi » est proposé et accepté', () => {
    expect(PREFERRED_TIME_LABELS.afternoon).toBe('L’après-midi');
    const p = parseWith(athleteProfileSchema, { sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', preferredTime: 'afternoon' });
    expect(p.ok && p.value.preferredTime).toBe('afternoon');
  });
});

describe('lieu de musculation (D-110)', () => {
  it('matériel de maison gardé seulement si l’élève s’entraîne à la maison ; lieux effacés sans musculation', () => {
    expect(deriveBilan({ sport: 'strength', trainingPlaces: ['gym'], equipment: ['dumbbells', 'bodyweight'] }).equipment).toEqual([]);
    expect(deriveBilan({ sport: 'strength', trainingPlaces: ['gym', 'home'], equipment: ['dumbbells'] }).equipment).toEqual(['dumbbells']);
    expect(deriveBilan({ sport: 'running', otherSports: ['strength'], trainingPlaces: ['outdoor'], equipment: ['gps_watch', 'kettlebell'] }).equipment).toEqual(['gps_watch']);
    expect(deriveBilan({ sport: 'running', trainingPlaces: ['home'] }).trainingPlaces).toEqual([]);
    expect(equipmentFor('strength')).toEqual(['bodyweight', 'dumbbells', 'kettlebell', 'bands', 'pullup_bar', 'bench', 'mat']);
  });
});

describe('bilan plus complet, adapté à chaque sport (D-262)', () => {
  it('volume récent pour qui s’entraîne, repère du sport principal, investissement après l’objectif', () => {
    expect(bilanSteps({ sport: 'cycling', practiceStatus: 'regular' })).toEqual(['sport', 'status', 'experience', 'sessions', 'volume', 'longest', 'level', 'reference', 'hours', 'days', 'time', 'equipment', 'goal', 'commitment', 'recap']);
    expect(bilanSteps({ sport: 'swimming', practiceStatus: 'beginner' })).not.toContain('reference');
    expect(refKindsFor('triathlon')).toEqual(['swim', 'bike', 'run']);
    expect(refKindsFor('duathlon')).toEqual(['run', 'bike']);
    expect(refKindsFor('strength')).toEqual([]);
  });
  it('seuls les repères du sport principal sont gardés ; débutant ou arrêt : ni volume récent ni repère', () => {
    const tri = deriveBilan({ sport: 'cycling', practiceStatus: 'regular', refFtpW: 230, refSwim400S: 400, refRunDistance: '10k', refRunSeconds: 2700, refAge: 'lt3m', intervalsTaste: 'like' });
    expect(tri).toMatchObject({ refFtpW: 230, refSwim400S: null, refRunDistance: null, refRunSeconds: null, refAge: 'lt3m' });
    expect(deriveBilan({ sport: 'running', practiceStatus: 'beginner', recentHours: '2to4', refRunDistance: '5k', refRunSeconds: 1800, refAge: 'lt3m' }))
      .toMatchObject({ recentHours: null, refRunDistance: null, refRunSeconds: null, refAge: null });
    expect(deriveBilan({ sport: 'running', practiceStatus: 'stopped', recentHours: '2to4' }).recentHours).toBeNull();
    expect(deriveBilan({ sport: 'strength', intervalsTaste: 'dislike' }).intervalsTaste).toBeNull();
  });
  it('le profil garde un chrono avec une course et une distance avec le test de 6 minutes', () => {
    const base = { sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3' } as const;
    expect(athleteProfileSchema.parse({ ...base, refRunDistance: 'test6', refRunSeconds: 1500, refRunTestM: 1500, refAge: 'lt3m' }))
      .toMatchObject({ refRunDistance: 'test6', refRunSeconds: null, refRunTestM: 1500, refAge: 'lt3m' });
    expect(athleteProfileSchema.parse({ ...base, refRunDistance: '10k', refAge: 'lt3m' })).toMatchObject({ refRunDistance: null, refAge: null });
    expect(athleteProfileSchema.safeParse({ ...base, refFtpW: 900 }).success).toBe(false);
    expect(goalDistancesFor('triathlon')).toEqual(['tri_s', 'tri_m', 'tri_l', 'tri_xl', 'other']);
    expect(goalDistancesFor('cycling', 'half')).toEqual(['half', 'cyclo', 'tt', 'other']);
    expect(parseMinSec('6:40')).toBe(400);
    expect(parseMinSec("7'05")).toBe(425);
  });
  it('repères estimés : VMA d’après un chrono ou le test de 6 minutes, CSS d’après le 400 m, ancienneté', () => {
    expect(vmaFromBilan({ refRunDistance: '10k', refRunSeconds: 45 * 60 })).toBe(15.7);
    expect(vmaFromBilan({ refRunDistance: 'test6', refRunTestM: 1500 })).toBe(15);
    expect(vmaFromBilan({ refRunDistance: 'marathon', refRunSeconds: 3.5 * 3600 })).toBeGreaterThan(12);
    expect(cssFrom400(400)).toBe(106);
    const e = bilanEstimates({ refRunDistance: '10k', refRunSeconds: 2700, refFtpW: 230, refSwim400S: 400, refAge: 'gt1y' });
    expect(e).toMatchObject({ ftpW: 230, cssSecPer100: 106, fresh: false });
    expect(describeReference({ refRunDistance: '10k', refRunSeconds: 2700, refAge: 'lt3m' })).toBe('10 km en 45 min (moins de 3 mois)');
    expect(bilanEstimates({}).fresh).toBe(false);
  });
});

