import { describe, expect, it } from 'vitest';
import { coachosSession, coachosSessions } from './coachos-sessions';
import { drill, DRILL_SPORTS, DRILLS, drillsFor, drillsInBlocks, drillsInText, searchDrills } from './drills';
import { parseNotation } from './notation';
import type { Block } from './structure';

describe('éducatifs techniques (bibliothèque, tranche 3)', () => {
  it('chaque sport a ses éducatifs, chacun avec une fiche complète', () => {
    for (const sp of DRILL_SPORTS) expect([sp, DRILLS.filter((x) => x.sport === sp).length >= 3]).toEqual([sp, true]);
    expect(new Set(DRILLS.map((x) => x.key)).size).toBe(DRILLS.length);
    expect(new Set(DRILLS.map((x) => x.name.toLowerCase())).size).toBe(DRILLS.length);
    for (const x of DRILLS) {
      expect(x.key).toMatch(/^edu-[a-z0-9-]+$/);
      expect([x.key, x.steps.length >= 3 && x.steps.length <= 4]).toEqual([x.key, true]);
      expect(x.purpose.length).toBeGreaterThan(30);
      expect(x.feel.length).toBeGreaterThan(15);
      expect([x.key, x.mistakes.length >= 2]).toEqual([x.key, true]);
      expect(x.dose.length).toBeGreaterThan(5);
      for (const v of [x.easier, x.harder]) if (v) expect([x.key, v, Boolean(drill(v))]).toEqual([x.key, v, true]);
    }
  });

  it('se retrouvent dans une note, par leur nom ou une autre écriture, sans accents ni majuscules', () => {
    expect(drillsInText('25 m RATTRAPE puis nage complète').map((x) => x.key)).toEqual(['edu-rattrape']);
    expect(drillsInText('« 25 m point mort, 25 m un bras »').map((x) => x.key)).toEqual(['edu-point-mort', 'edu-un-bras']);
    expect(drillsInText('Talons fesses puis montées de genoux').map((x) => x.key)).toEqual(['edu-talons-fesses', 'edu-montees-genoux']);
    expect(drillsInText('vélocité, 100 à 110 tr/min').map((x) => x.key)).toEqual(['edu-velocite']);
    expect(drillsInText('en côte, 50 à 60 tr/min, assis').map((x) => x.key)).toEqual(['edu-cadence-basse']);
    expect(drillsInText('T1 : combinaison, casque').map((x) => x.key)).toEqual(['edu-transition-t1']);
    // Un mot ne compte qu’une fois : « skipping haut » est la montée de genoux, pas le skipping.
    expect(drillsInText('skipping haut').map((x) => x.key)).toEqual(['edu-montees-genoux']);
    expect(drillsInText('footing facile')).toEqual([]);
    expect(drillsInText(null)).toEqual([]);
    expect(drillsInText('tarte1 ou pull-over')).toEqual([]);
  });

  it('les séances CoachOS nomment leurs éducatifs : l’élève retrouve chaque fiche sous sa séance', () => {
    const keys = (id: string) => drillsInBlocks(coachosSession(id)!.workout.intervals as Block[]).map((x) => x.key);
    expect(keys('coachos-nat-technique-crawl')).toEqual(['edu-battements-cote', 'edu-rattrape', 'edu-respiration-3-temps']);
    expect(keys('coachos-course-gammes-i')).toEqual(['edu-montees-genoux', 'edu-griffe', 'edu-foulees-bondissantes', 'edu-pas-chasses', 'edu-lignes-droites']);
    expect(keys('coachos-tri-simulation-sprint')).toEqual(['edu-transition-t1', 'edu-transition-t2']);
    const named = new Set(coachosSessions().flatMap((s) => drillsInBlocks(s.workout.intervals as Block[]).map((x) => x.sport)));
    for (const sp of DRILL_SPORTS) expect([sp, named.has(sp)]).toEqual([sp, true]);
    expect(drillsInBlocks(parseNotation("2×(25m « rattrapé » + R20\") + 4×(50m « rattrapé » + R15\")", 'swimming').blocks as Block[]).length).toBe(1);
  });

  it('par sport : le triathlon reprend la nage, le vélo et la course ; la recherche trouve sans accents', () => {
    expect(drillsFor('swimming').every((x) => x.sport === 'swimming')).toBe(true);
    expect(new Set(drillsFor('triathlon').map((x) => x.sport))).toEqual(new Set(['swimming', 'cycling', 'running', 'triathlon']));
    expect(new Set(drillsFor('trail').map((x) => x.sport))).toEqual(new Set(['trail', 'running']));
    expect(drillsFor('strength')).toEqual([]);
    expect(searchDrills('eclair').map((x) => x.key)).toEqual(['edu-fermeture-eclair']);
    expect(searchDrills('', 'cycling').every((x) => x.sport === 'cycling')).toBe(true);
  });
});
