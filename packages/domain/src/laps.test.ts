import { describe, expect, it } from 'vitest';
import { cleanLaps, lapBlocks } from './laps';
import { lapsFromStrava } from './strava';

// Décision 2026-12-10-blocs-de-seance : blocs rapides tirés des tours, sans IA.
describe('blocs d’une séance', () => {
  const fractionne = [
    { seconds: 900, distanceM: 2500 }, { seconds: 232, distanceM: 1000 }, { seconds: 120, distanceM: 300 },
    { seconds: 229, distanceM: 1000 }, { seconds: 120, distanceM: 310 }, { seconds: 231, distanceM: 1000 }, { seconds: 628, distanceM: 1220 },
  ];
  it('3 × 1000 : trois blocs rapides, allure moyenne, sans échauffement ni récupération', () => {
    const b = lapBlocks(fractionne, 'running');
    expect(b.rows.filter((r) => r.fast).map((r) => r.n)).toEqual([2, 4, 6]);
    expect(b.fast).toMatchObject({ count: 3, seconds: 692, distanceM: 3000, paceSecPerKm: 231 });
    expect(b.rows[1]).toMatchObject({ paceSecPerKm: 232, speedKmh: 15.5 });
  });
  it('allure régulière (tours au kilomètre) : aucun bloc rapide', () => {
    const regular = [300, 305, 298, 302].map((s) => ({ seconds: s, distanceM: 1000 }));
    expect(lapBlocks(regular, 'running').fast).toBeNull();
  });
  it('vélo : vitesse, pas d’allure ; moins de trois tours mesurés : rien de rapide', () => {
    const b = lapBlocks([{ seconds: 600, distanceM: 5000 }, { seconds: 300, distanceM: 3500 }, { seconds: 600, distanceM: 5000 }], 'cycling');
    expect(b.rows[1]).toMatchObject({ paceSecPerKm: null, speedKmh: 42, fast: true });
    expect(lapBlocks([{ seconds: 600, distanceM: 2000 }, { seconds: 200, distanceM: 1000 }], 'running').fast).toBeNull();
  });
  it('tours lus : un seul tour ne compte pas ; Strava : temps en mouvement, sinon écoulé', () => {
    expect(cleanLaps([{ seconds: 3000, distanceM: 10000 }])).toEqual([]);
    expect(lapsFromStrava([{ moving_time: 230, elapsed_time: 240, distance: 1000.4 }, { moving_time: 0, elapsed_time: 125, distance: 290 }]))
      .toEqual([{ seconds: 230, distanceM: 1000 }, { seconds: 125, distanceM: 290 }]);
  });
});
