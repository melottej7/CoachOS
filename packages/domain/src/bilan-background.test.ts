import { describe, expect, it } from 'vitest';
import {
  asksGoalDone, backgroundFacts, backgroundGoalKey, backgroundPatchSchema, backgroundProgress, backgroundSources, backgroundSteps, currentBackground, describeRace, goalPast,
  interviewPoints, longestPastRace, mergeBackground, methodSkeleton, parseWith, raceGoalTitle, rampOf, resumeBackground, sportOfEvent,
  type Background, type BilanAnswers, type MethodInput, type PastRace,
} from './index';

const TODAY = '2026-12-30';
const race = (p: Partial<PastRace> & Pick<PastRace, 'event' | 'year'>): PastRace => ({ seconds: null, name: null, km: null, climbM: null, ...p });
const marathon: BilanAnswers = {
  sport: 'running', practiceStatus: 'regular', experience: '1to3', weeklySessions: '2to3', recentHours: '2to4', level: 'intermediate', availableDays: [2, 4, 7],
  goalKind: 'dated', goalDistance: 'marathon', nextEventDate: '2027-04-18', goalTargetSeconds: 12_600,
};
const keys = (a: BilanAnswers, b: Background) => interviewPoints(a, b, TODAY).map((p) => p.key);

describe('bilan approfondi : les questions s’adaptent à l’essentiel', () => {
  it('coureur avec un marathon daté : ni raison d’arrêt, ni kilomètres à préciser', () => {
    expect(backgroundSteps(marathon, {})).toEqual(['races', 'peak', 'pastSports', 'coaching', 'why', 'ambition', 'event', 'confidence', 'otherRaces', 'now', 'habits', 'recap']);
  });
  it('un marathon cité dans ses courses : on ne redemande pas s’il l’a déjà fait', () => {
    const b: Background = { raced: true, races: [race({ event: 'marathon', year: 2023, seconds: 14_700 }), race({ event: 'marathon', year: 2024, seconds: 13_900 })] };
    expect(asksGoalDone(marathon, b)).toBe(false);
    expect(backgroundSteps(marathon, b)).not.toContain('event');
    expect(goalPast(marathon, b)).toEqual({ done: 'several', bestSeconds: 13_900, bestYear: 2024 });
  });
  it('trail : la distance et le dénivelé restent demandés ; deux trails ne se comparent pas au chrono', () => {
    const trail: BilanAnswers = { ...marathon, sport: 'trail', goalDistance: 'trail', goalTargetSeconds: null };
    const b: Background = { raced: true, races: [race({ event: 'trail', year: 2025, seconds: 20_000, km: 30, climbM: 1200 })] };
    expect(backgroundSteps(trail, b)).toContain('event');
    expect(goalPast(trail, b)).toEqual({ done: 'once', bestSeconds: null, bestYear: null });
  });
  it('débutant sans objectif : pas de grosse période, pas de confiance ; arrêt : sa raison ; musculation : aucune course', () => {
    const beginner = backgroundSteps({ sport: 'running', practiceStatus: 'beginner' }, {});
    expect(beginner).toEqual(['races', 'pastSports', 'coaching', 'why', 'otherRaces', 'now', 'habits', 'recap']);
    expect(backgroundSteps({ ...marathon, practiceStatus: 'stopped' }, {})).toContain('breakWhy');
    expect(backgroundSteps({ sport: 'strength', practiceStatus: 'regular', goalKind: 'general', goalGeneral: 'fitness' }, {})).toEqual(['peak', 'pastSports', 'coaching', 'why', 'confidence', 'now', 'habits', 'recap']);
  });
  it('avancement et reprise à la première question sans réponse', () => {
    const b: Background = { raced: false, peakHours: '4to6' };
    expect(backgroundProgress(marathon, b)).toEqual({ answered: 2, total: 11 });
    expect(resumeBackground(marathon, b)).toBe('pastSports');
  });
});

describe('bilan approfondi : réponses gardées', () => {
  it('seules les réponses envoyées changent ; nul ou vide efface ; textes nettoyés, courses triées', () => {
    const a = mergeBackground({ peakHours: '4to6', goalWhy: 'Ma sœur' }, { races: [race({ event: '10k', year: 2021 }), race({ event: 'half', year: 2024 })], goalVision: '  Courir encore  ', goalWhy: '' });
    expect(a).toEqual({ peakHours: '4to6', raced: true, races: [race({ event: 'half', year: 2024 }), race({ event: '10k', year: 2021 })], goalVision: 'Courir encore' });
    expect(mergeBackground(a, { raced: false })).toEqual({ peakHours: '4to6', raced: false, goalVision: 'Courir encore' });
    expect(mergeBackground({ goalDone: 'once', goalBestSeconds: 13_000 }, { goalDone: 'never' })).toEqual({ goalDone: 'never' });
    expect(mergeBackground({ pastSports: ['team'], pastYears: 'gt10', pastNote: 'Football' }, { pastSports: [] })).toEqual({});
  });
  it('envoi : une clé absente reste absente ; champ inconnu, santé ou valeur hors liste refusés', () => {
    const ok = parseWith(backgroundPatchSchema, { answers: { ageBand: '40to49', confidence: null } });
    expect(ok.ok && ok.value).toEqual({ answers: { ageBand: '40to49', confidence: null }, done: false });
    for (const answers of [{ injuries: 'genou' }, { weight: 70 }, { confidence: 6 }, { ageBand: '42' }, { sessionsWanted: 0 }, { goalKm: 0 },
      { races: Array.from({ length: 6 }, () => ({ event: '10k', year: 2020 })) }, { otherRaces: [{ name: ' ', date: '2027-05-01' }] }, { otherRaces: [{ name: 'X', date: '2027-02-30' }] }]) {
      expect(parseWith(backgroundPatchSchema, { answers }).ok, JSON.stringify(answers)).toBe(false);
    }
  });
  it('provenance : ce qui change prend la source de qui l’écrit', () => {
    expect(backgroundSources({ peakHours: '4to6', confidence: 3 }, { peakHours: '4to6', confidence: 4 }, { peakHours: 'athlete', confidence: 'athlete' }, 'interview')).toEqual({ peakHours: 'athlete', confidence: 'interview' });
  });
  it('objectif changé : ce qui en parlait ne vaut plus, le reste oui ; une date reportée ne change rien', () => {
    const b: Background = { confidence: 2, goalWhy: 'Paris', goalVision: 'Un ultra', peakHours: '4to6' };
    const key = backgroundGoalKey(marathon);
    expect(currentBackground(b, key, backgroundGoalKey({ ...marathon, goalDistance: '10k' }))).toEqual({ goalVision: 'Un ultra', peakHours: '4to6' });
    expect(backgroundGoalKey({ ...marathon, nextEventDate: '2027-10-10' } as BilanAnswers)).toBe(key);
    expect(currentBackground(b, key, key)).toEqual(b);
  });
});

describe('à creuser en entretien', () => {
  it('première fois, envie supérieure à aujourd’hui, chrono sans expérience', () => {
    const p = interviewPoints(marathon, { goalDone: 'never', sessionsWanted: 5, peakHours: '2to4', coaching: 'never', confidence: 2 }, TODAY);
    expect(p.map((x) => x.key)).toEqual(['first', 'confidence', 'sessions', 'peak', 'coaching']);
    expect(p[0]!.text).toBe('Première fois sur cette épreuve (marathon), dans 15 semaines : aller au bout en forme passe avant le chrono.');
    expect(p[2]!.text).toBe('Souhaite 5 séances par semaine, en fait 2 ou 3 aujourd’hui et a 3 jours disponibles : monte par paliers, et voyez quels jours.');
    const only = (sessionsWanted: number, a: Partial<BilanAnswers> = {}) => interviewPoints({ ...marathon, ...a }, { sessionsWanted }, TODAY).map((x) => x.text);
    expect(only(4, { availableDays: [1, 2, 4, 6, 7] })).toEqual(['Souhaite 4 séances par semaine, en fait 2 ou 3 aujourd’hui : monte par paliers.']);
    expect(only(4, { weeklySessions: '4to5' })).toEqual(['Souhaite 4 séances par semaine, a 3 jours disponibles : deux séances certains jours, ou moins de séances ?']);
    expect(only(3)).toEqual([]);
  });
  it('chrono visé comparé au meilleur : gros écart, cohérent, moins rapide', () => {
    const best = (goalBestSeconds: number) => interviewPoints(marathon, { goalDone: 'once', goalBestSeconds }, TODAY).find((x) => x.key === 'gain')!;
    expect(best(14_700)).toMatchObject({ tone: 'watch', text: expect.stringContaining('(14 % de mieux)') });
    expect(best(14_700).text).toContain('Demande de quand il date');
    const dated = interviewPoints(marathon, { raced: true, races: [race({ event: 'marathon', year: 2024, seconds: 14_700 })] }, TODAY)[0]!;
    expect(dated.text).toBe('Gros écart de chrono : vise 3 h 30, meilleur chrono 4 h 05 en 2024 (14 % de mieux). Prévois une étape.');
    expect(best(13_000).tone).toBe('good');
    expect(best(12_000).tone).toBe('ask');
  });
  it('ambition et chrono se contredisent ; passé solide ; dénivelé sans côtes', () => {
    expect(keys({ ...marathon, goalTargetSeconds: null }, { ambition: 'time' })).toEqual(['target']);
    expect(keys(marathon, { ambition: 'finish' })).toEqual(['target']);
    expect(interviewPoints(marathon, { peakHours: '6to10', peakWhen: '1to3y' }, TODAY)[0]).toMatchObject({ key: 'peak', tone: 'good' });
    expect(keys({ ...marathon, sport: 'trail', goalDistance: 'trail', goalTargetSeconds: null }, { goalClimbM: 1800, hills: 'flat' })).toEqual(['hills']);
  });
  it('autres courses : juste avant, juste après, aussi importante ; la même date et le passé ne comptent pas', () => {
    const at = (date: string, priority: 'main' | 'prep' = 'prep') => keys(marathon, { otherRaces: [{ name: 'X', date, event: null, priority }] });
    expect(at('2027-04-08')).toEqual(['race-2027-04-08']);
    expect(at('2027-04-25')).toEqual(['race-2027-04-25']);
    expect(at('2027-02-14')).toEqual([]);
    expect(at('2027-02-14', 'main')).toEqual(['race-2027-02-14']);
    expect(at('2027-04-18', 'main')).toEqual([]);
    expect(at('2026-12-01', 'main')).toEqual([]);
  });
  it('sans réponse, rien n’est inventé', () => { expect(interviewPoints(marathon, {}, TODAY)).toEqual([]); });
});

describe('ce qui part ailleurs', () => {
  it('IA : choix et chiffres seulement, jamais les phrases ni les noms de courses', () => {
    const b: Background = {
      raced: true, races: [race({ event: '10k', year: 2024, seconds: 2820, name: 'Course de Zoé' })], goalWhy: 'Pour Zoé', goalVision: 'Zoé', pastSports: ['team'], pastNote: 'Zoé', coaching: 'club', coachingNote: 'Zoé',
      fixedSessions: 'Zoé', expectations: 'Zoé', otherRaces: [{ name: 'Trail de Zoé', date: '2027-03-01', event: 'trail', priority: 'prep' }], ageBand: '50to59', sessionsWanted: 4,
    };
    const facts = backgroundFacts(marathon, b)!;
    expect(JSON.stringify(facts)).not.toContain('Zoé');
    expect(facts).toMatchObject({ trancheAge: '50 à 59 ans', seancesSouhaitees: 4, coursesFaites: [{ epreuve: '10 km', annee: 2024, tempsSecondes: 2820, km: 10 }], autresCourses: [{ date: '2027-03-01', epreuve: 'Trail' }] });
    expect(backgroundFacts(marathon, {})).toBeNull();
  });
  it('calendrier : la distance se lit dans le titre ; le sport vient de l’épreuve', () => {
    expect(raceGoalTitle({ name: 'Course des Flandres', date: '2027-03-01', event: '10k', priority: 'prep' })).toBe('Course des Flandres (10 km)');
    expect(raceGoalTitle({ name: '20 km de Bruxelles', date: '2027-05-30', event: 'other', priority: 'prep' })).toBe('20 km de Bruxelles');
    expect(raceGoalTitle({ name: 'Marathon de Paris', date: '2027-04-11', event: 'marathon', priority: 'main' })).toBe('Marathon de Paris');
    expect(sportOfEvent('tri_m', 'running')).toBe('triathlon');
    expect(sportOfEvent('other', 'cycling')).toBe('cycling');
  });
  it('faisabilité : la plus longue course citée dans ce sport', () => {
    const b: Background = { raced: true, races: [race({ event: 'half', year: 2022 }), race({ event: 'tri_m', year: 2023 }), race({ event: 'other', year: 2024, km: 30 })] };
    expect(longestPastRace(b, 'running')).toBe(30);
    expect(longestPastRace(b, 'cycling')).toBe(30); // « autre » : comptée dans le sport regardé
    expect(longestPastRace(null, 'running')).toBeNull();
    expect(describeRace(race({ event: 'trail', year: 2025, seconds: 20_400, km: 42, climbM: 2100, name: 'La Bouillonnante' }))).toBe('Trail · 42 km · 2 100 m D+ · La Bouillonnante · 2025 · 5 h 40');
    expect(describeRace(race({ event: 'half', year: 2024, name: 'Semi de Namur' }))).toBe('Semi de Namur · 2024');
    expect(describeRace(race({ event: '10k', year: 2024, name: 'Corrida' }))).toBe('10 km · Corrida · 2024');
    expect(describeRace(race({ event: 'other', year: 2024 }))).toBe('Autre distance · 2024');
  });
});

describe('méthode de l’IA : âge et séances souhaitées', () => {
  const input = (p: Partial<MethodInput> = {}): MethodInput => ({
    sport: 'running', weeks: 16, startMonday: '2027-01-04', level: 'intermediate', practiceStatus: 'regular', experience: '1to3', breakLength: null, resumedSince: null, longestRecent: '45to60',
    weeklySessions: '2to3', weeklyHours: '4to6', availableDays: [1, 2, 4, 6, 7], recentWeeklyMin: null, goal: { distanceKm: 21.1, eventDate: '2027-04-25', targetSeconds: null }, referenceKnown: true, ...p,
  });
  const light = (p: Partial<MethodInput> = {}) => methodSkeleton(input(p))!.semaines.filter((w) => w.phase === 'recuperation').length;
  it('50 ans et plus : +10 %, une semaine allégée sur trois ; un ancien pratiquant garde une reprise plus vive', () => {
    const base = { level: 'intermediate', practiceStatus: 'regular', breakLength: null } as const;
    expect(rampOf({ ...base, experience: '1to3', ageBand: '50to59' })).toMatchObject({ kind: 'prudent', pct: 10 });
    expect(rampOf({ ...base, experience: 'gt5', ageBand: '60plus' })).toMatchObject({ kind: 'passif', pct: 10, fastPct: 15 });
    expect(rampOf({ ...base, experience: 'gt5', ageBand: '40to49' })).toEqual(rampOf({ ...base, experience: 'gt5' }));
    expect(light({ ageBand: '50to59' })).toBeGreaterThan(light());
    expect(methodSkeleton(input({ ageBand: '50to59' }))!.notes).toContain('50 ans et plus : une semaine allégée sur trois.');
  });
  it('séances souhaitées : jamais plus que voulu, ni plus que les jours disponibles', () => {
    const most = (p: Partial<MethodInput>) => Math.max(...methodSkeleton(input(p))!.semaines.map((w) => w.seances));
    expect(most({})).toBe(5);
    expect(most({ sessionsWanted: 3 })).toBe(3);
    expect(most({ sessionsWanted: 7, availableDays: [2, 4, 6, 7] })).toBe(4);
  });
});
