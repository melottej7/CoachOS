import { describe, expect, it } from 'vitest';
import { describeBlock, describeTotals, parseWith, PRESETS, structureSchema, structureTotals, workoutInputSchema, zonePace, type Block } from './index';

const blocks = (input: unknown) => {
  const r = parseWith(structureSchema, input);
  if (!r.ok) throw new Error(JSON.stringify(r.fields));
  return r.value as Block[];
};

describe('séance structurée', () => {
  const session = [
    { type: 'step', phase: 'warmup', measure: { kind: 'time', seconds: 900 }, intensity: { kind: 'zone', zone: 1 } },
    {
      type: 'repeat', times: 3, steps: [
        { type: 'repeat', times: 5, steps: [
          { type: 'step', phase: 'work', measure: { kind: 'distance', meters: 400 }, intensity: { kind: 'pace', unit: 'per_km', min: 210, max: 220 } },
          { type: 'step', phase: 'recovery', measure: { kind: 'distance', meters: 200 }, intensity: { kind: 'zone', zone: 1 } },
        ] },
        { type: 'step', phase: 'rest', measure: { kind: 'time', seconds: 180 } },
      ],
    },
    { type: 'step', phase: 'cooldown', measure: { kind: 'time', seconds: 600 }, intensity: { kind: 'zone', zone: 1 } },
  ];

  it('accepte séries imbriquées, allure en fourchette, phases et intensités variées', () => {
    expect(blocks(session)).toHaveLength(3);
  });

  it('calcule durée et distance, en signalant l’estimation et la part inconnue', () => {
    const t = structureTotals(blocks(session));
    expect(t.meters).toBe(3 * 5 * 600);
    // 900 + 600 + 3 × 180 s mesurés ; 15 × 400 m à 3:35 /km ≈ 86 s chacun estimés ; 200 m sans allure : inconnu
    expect(t.seconds).toBe(900 + 600 + 540 + 15 * 86);
    expect(t.estimated).toBe(true);
    expect(t.unknownTime).toBe(true);
  });

  it('accepte les 7 zones, refuse la 8e', () => {
    const one = (zone: number) => [{ type: 'step', phase: 'work', measure: { kind: 'time', seconds: 60 }, intensity: { kind: 'zone', zone } }];
    expect(parseWith(structureSchema, one(7)).ok).toBe(true);
    expect(parseWith(structureSchema, one(8)).ok).toBe(false);
    expect(describeBlock(blocks(one(6))[0]!)).toBe('Effort · 1 min · Z6 (VMA)');
  });

  it('estime distance et durée avec la VMA (zones) ou l’allure donnée', () => {
    // VMA 15 km/h : Z2 = 73-79 % (8 déc. 2026), allure 5:30 à 5:05 /km, arrondie à 5 s.
    expect(zonePace(2, 15)).toEqual([330, 305]);
    // VMA 12,2 km/h : les allures données par le fondateur, zone par zone.
    const m = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
    expect(([1, 2, 3, 4, 5, 6, 7] as const).map((z) => zonePace(z, 12.2).map(m).join('-'))).toEqual(
      ['7:30-6:45', '6:45-6:15', '6:15-5:45', '5:45-5:20', '5:20-5:00', '5:00-4:40', '4:40-4:20'],
    );
    const run = blocks([
      { type: 'step', phase: 'warmup', measure: { kind: 'time', seconds: 1200 }, intensity: { kind: 'zone', zone: 2 } },
      { type: 'repeat', times: 5, steps: [{ type: 'step', phase: 'work', measure: { kind: 'distance', meters: 400 }, intensity: { kind: 'zone', zone: 6 } }] },
    ]);
    const without = structureTotals(run, { sport: 'running' });
    expect(without.meters).toBe(2000);
    expect(without.unknownDistance).toBe(true);
    expect(without.unknownTime).toBe(true);
    const withVma = structureTotals(run, { sport: 'running', refs: { vmaKmh: 15 } });
    // 20 min à 76 % de 15 km/h = 3 800 m ; 5 × 400 m à 101,5 % ≈ 95 s chacun.
    expect(withVma.totalMeters).toBe(2000 + 3800);
    expect(withVma.seconds).toBe(1200 + 5 * 95);
    expect(describeTotals(withVma)).toBe('environ 28 min · environ 5,8 km');
    // Cyclisme : les zones ne se convertissent pas avec la VMA.
    expect(structureTotals(run, { sport: 'cycling', refs: { vmaKmh: 15 } }).unknownDistance).toBe(true);
    // Allure donnée : estimation sans VMA.
    const paced = blocks([{ type: 'step', phase: 'work', measure: { kind: 'time', seconds: 1800 }, intensity: { kind: 'pace', unit: 'per_km', min: 300, max: null } }]);
    expect(structureTotals(paced).totalMeters).toBe(6000);
  });

  it('décrit chaque bloc en français lisible', () => {
    const [w, rep] = blocks(session);
    expect(describeBlock(w!)).toBe('Échauffement · 15 min · Z1 (récupération)');
    expect(describeBlock(rep!)).toBe('3 × (5 × (400 m · 3:30 à 3:40 /km / 200 m · Z1 (récupération)) / repos 3 min)');
  });

  it('refuse imbrication trop profonde, répétition d’une fois, fourchette inversée, unité inconnue', () => {
    const deep = [{ type: 'repeat', times: 2, steps: [{ type: 'repeat', times: 2, steps: [{ type: 'repeat', times: 2, steps: [] }] }] }];
    expect(parseWith(structureSchema, deep).ok).toBe(false);
    expect(parseWith(structureSchema, [{ type: 'repeat', times: 1, steps: [session[0]] }]).ok).toBe(false);
    expect(parseWith(structureSchema, [{ ...session[0], intensity: { kind: 'hr', unit: 'bpm', min: 160, max: 150 } }]).ok).toBe(false);
    expect(parseWith(structureSchema, [{ ...session[0], intensity: { kind: 'power', unit: 'kcal', min: 1 } }]).ok).toBe(false);
    expect(parseWith(structureSchema, [{ ...session[0], extra: true }]).ok).toBe(false);
  });

  it('chaque modèle rapide est valide et passe dans une séance', () => {
    for (const p of PRESETS) {
      const r = parseWith(workoutInputSchema, { localDate: '2026-11-17', timeZone: 'Europe/Brussels', sport: p.sports[0], title: p.label, intervals: p.blocks() });
      expect(r.ok, p.id).toBe(true);
    }
  });
});
