import { describe, expect, it } from 'vitest';
import { starterLibrary } from './library';
import { pushRecentTemplate, recentTemplates, searchTemplates, templateOption, templateSports } from './template-picker';

const options = starterLibrary().map((t, k) => templateOption({ id: `t${k}`, ...t }));

describe('partir d’une séance type (D-201)', () => {
  it('résume chaque séance de départ : titre, total, premiers blocs sur une ligne bornée', () => {
    expect(options.length).toBeGreaterThan(5);
    for (const o of options) {
      expect(o.title).toBeTruthy();
      expect(o.summary).toBeTruthy();
      expect(o.blocks.length).toBeLessThanOrEqual(160);
      expect(o.tier).toBeNull();
      expect(o.favorite).toBe(false);
    }
    expect(options.find((o) => o.category === 'hills')!.blocks).toMatch(/^8 × \(/);
    expect(options.some((o) => o.blocks.includes(' + '))).toBe(true);
  });

  it('garde le repère Foulée et résume une séance sans blocs par sa durée ou ses consignes', () => {
    const o = templateOption({ id: 'x', category: 'endurance', meta: { tier: 2, tiers: 4 },
      workout: { sport: 'running', title: 'Footing', instructions: 'Facile,\n en aisance.', durationSeconds: 2700, distanceM: null, intervals: [] } });
    expect(o).toMatchObject({ summary: '45 min', blocks: 'Facile, en aisance.', tier: 'palier 2/4', favorite: false });
    expect(templateOption({ id: 'z', category: 'other', favorite: true, workout: { sport: 'running', title: 'Étoilée', instructions: null, durationSeconds: 600, distanceM: null, intervals: [] } }).favorite).toBe(true);
    expect(templateOption({ id: 'y', category: 'other', workout: { sport: 'running', title: 'Libre', instructions: null, durationSeconds: null, distanceM: null, intervals: [] } }).summary).toBe('Durée libre');
  });

  it('cherche sans accents, par titre, sport ou catégorie, le titre qui commence par la recherche d’abord', () => {
    expect(searchTemplates(options, 'cotes').some((o) => o.category === 'hills')).toBe(true);
    expect(searchTemplates(options, 'natation').every((o) => o.sport === 'swimming')).toBe(true);
    expect(searchTemplates(options, 'zzzz')).toEqual([]);
    const first = searchTemplates(options, options[3]!.title.slice(0, 4))[0]!;
    expect(first.title.toLowerCase().startsWith(options[3]!.title.slice(0, 4).toLowerCase())).toBe(true);
    expect(searchTemplates(options, '', 'cycling').every((o) => o.sport === 'cycling')).toBe(true);
  });

  it('propose les sports présents, celui de la séance en cours d’abord', () => {
    const all = templateSports(options);
    expect(templateSports(options, 'cycling')[0]).toBe('cycling');
    expect(templateSports(options, 'cycling').sort()).toEqual([...all].sort());
    expect(templateSports([], 'cycling')).toEqual([]);
  });

  it('tient les récentes : la dernière en tête, sans doublon, seulement celles qui existent encore', () => {
    let ids = pushRecentTemplate([], 't1');
    ids = pushRecentTemplate(ids, 't2');
    ids = pushRecentTemplate(ids, 't1');
    expect(ids).toEqual(['t1', 't2']);
    expect(recentTemplates(options, ['disparue', ...ids]).map((o) => o.id)).toEqual(['t1', 't2']);
    expect(pushRecentTemplate(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
});
