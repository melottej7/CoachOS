import { describe, expect, it } from 'vitest';
import { activityFingerprint, measuredFromStrava, saveFeedbackSchema } from './feedback';
import { replyFacts } from './ai-feedback-reply';
import { fromStrava, rankStrava, sportFits, stravaQueryBounds, stravaSport, stravaWindow } from './strava';

// D-260 · Strava relié par l’élève : lecture d’une activité, jours proposés, rapprochement (règles de Foulée), et
// aucune mesure Strava vers l’IA.

const raw = { id: 12345678901, name: 'Footing du matin', sport_type: 'Run', start_date: '2026-12-06T06:30:00Z', moving_time: 2712.4, elapsed_time: 2790, distance: 8123.4, total_elevation_gain: 64.4 };

describe('Strava (D-260)', () => {
  it('lit une activité : temps en mouvement, mètres arrondis, dénivelé, identifiant ; le reste est ignoré', () => {
    const it0 = fromStrava({ ...raw, map: { summary_polyline: 'abc' } } as never)!;
    expect(it0.name).toBe('Footing du matin');
    expect(it0.activity).toEqual({ format: 'strava', sport: 'running', startedAt: '2026-12-06T06:30:00.000Z', seconds: 2712, distanceM: 8123, elevationM: 64, externalId: '12345678901', laps: [] });
    expect(fromStrava({ ...raw, moving_time: 0 })!.activity.seconds).toBe(2790);
    expect(fromStrava({ ...raw, name: '  ' })!.name).toBe('Activité Strava');
    expect(fromStrava({ ...raw, id: undefined })).toBeNull();
    expect(fromStrava({ ...raw, moving_time: 0, elapsed_time: 0, distance: 0 })).toBeNull();
    expect(fromStrava({ ...raw, distance: 0, sport_type: 'Yoga' })!.activity).toMatchObject({ sport: null, distanceM: null, seconds: 2712 });
  });

  it('types Strava vers les sports de CoachOS ; les autres restent sans sport', () => {
    expect(stravaSport('TrailRun')).toBe('trail');
    expect(stravaSport('VirtualRun')).toBe('running');
    expect(stravaSport('GravelRide')).toBe('cycling');
    expect(stravaSport('Swim')).toBe('swimming');
    expect(stravaSport('WeightTraining')).toBe('strength');
    expect(stravaSport('Crossfit')).toBe('crossfit');
    expect(stravaSport('HighIntensityIntervalTraining')).toBe('fitness');
    expect(stravaSport('Walk')).toBeNull();
    expect(stravaSport(null)).toBeNull();
    expect(sportFits('trail', 'running')).toBe(true);
    expect(sportFits('triathlon', 'swimming')).toBe(true);
    expect(sportFits('running', 'cycling')).toBe(false);
    expect(sportFits('running', null)).toBe(false);
  });

  it('jours proposés : trois avant, le jour même, le lendemain ; Strava est interrogé un jour plus large', () => {
    expect(stravaWindow('2026-12-06')).toEqual({ from: '2026-12-03', to: '2026-12-07' });
    expect(stravaQueryBounds('2026-12-03', '2026-12-07')).toEqual({ after: Date.parse('2026-12-02T00:00:00Z') / 1000, before: Date.parse('2026-12-09T00:00:00Z') / 1000 });
  });

  it('rapprochement : le jour et le sport de la séance d’abord, une seule proposée ; hors des jours proposés, rien', () => {
    const mk = (id: number, sport: string, start: string, sec: number) => fromStrava({ id, name: `a${id}`, sport_type: sport, start_date: start, moving_time: sec, distance: 5000 })!;
    const list = [
      mk(1, 'Ride', '2026-12-06T07:00:00Z', 3600), // même jour, autre sport
      mk(2, 'Run', '2026-12-05T07:00:00Z', 2700), // la veille, bon sport
      mk(3, 'Run', '2026-12-06T17:00:00Z', 1500), // même jour, bon sport, durée éloignée
      mk(4, 'Run', '2026-12-06T06:00:00Z', 2600), // même jour, bon sport, durée proche
      mk(5, 'Run', '2026-11-28T07:00:00Z', 2700), // trop ancienne
      mk(6, 'Run', '2026-12-05T23:30:00Z', 2700), // 0 h 30 le 6 à Bruxelles : même jour
    ];
    const r = rankStrava(list, { date: '2026-12-06', sport: 'running', seconds: 2700 }, 'Europe/Brussels');
    expect(r.map((x) => x.activity.externalId)).toEqual(['6', '4', '3', '1', '2']);
    expect(r.filter((x) => x.suggested).map((x) => x.activity.externalId)).toEqual(['6']);
    expect(r[0]!.localDate).toBe('2026-12-06');
    // Rien du bon jour et du bon sport : rien n’est proposé d’office.
    expect(rankStrava([list[0]!, list[1]!], { date: '2026-12-06', sport: 'running', seconds: null }, 'Europe/Brussels').some((x) => x.suggested)).toBe(false);
  });

  it('retour : une activité Strava porte son identifiant (et elle seule) ; empreinte par identifiant', () => {
    const a = fromStrava(raw)!.activity;
    expect(saveFeedbackSchema.safeParse({ publishedRevision: 1, state: 'completed', durationSeconds: 2712, measureFile: 'strava', activities: [a] }).success).toBe(true);
    expect(saveFeedbackSchema.safeParse({ publishedRevision: 1, state: 'completed', activities: [{ ...a, externalId: null }] }).success).toBe(false);
    expect(saveFeedbackSchema.safeParse({ publishedRevision: 1, state: 'completed', activities: [{ ...a, format: 'fit' }] }).success).toBe(false);
    expect(saveFeedbackSchema.safeParse({ publishedRevision: 1, state: 'completed', activities: [{ ...a, externalId: '12a' }] }).success).toBe(false);
    expect(activityFingerprint(a)).toBe('strava|id|12345678901');
    expect(activityFingerprint({ ...a, distanceM: 9000 })).toBe(activityFingerprint(a)); // corrigée sur Strava : la même activité
  });

  it('rien de Strava vers l’IA : durée et distance retirées des faits du retour', () => {
    const a = fromStrava(raw)!.activity;
    expect(measuredFromStrava({ measureFile: 'strava', activities: [] })).toBe(true);
    expect(measuredFromStrava({ measureFile: 'fit', activities: [{ format: 'fit' }, a] })).toBe(true);
    expect(measuredFromStrava({ measureFile: 'fit', activities: [{ format: 'fit' }] })).toBe(false);
    const base = {
      names: ['Camille'],
      workout: { sport: 'running' as const, title: 'Footing', instructions: null, intervals: [] },
      feedback: { state: 'completed' as const, overallFeeling: 4, rpe: 5, readiness: null, difficulties: [], changes: [], durationSeconds: 2712, distanceM: 8123, strengthLog: [], comment: null },
    };
    expect(replyFacts(base).retour).toMatchObject({ dureeMin: 45, distanceKm: 8.1 });
    expect(replyFacts({ ...base, feedback: { ...base.feedback, fromStrava: true } }).retour).toMatchObject({ dureeMin: null, distanceKm: null });
  });
});
