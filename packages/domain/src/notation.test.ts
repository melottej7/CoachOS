import { describe, expect, it } from 'vitest';
import { normalizeQuotes, parseNotation, toNotation } from './notation';
import { structureSchema } from './structure';

describe('notation texte (D-041)', () => {
  it('lit une séance de fractionné, phases déduites', () => {
    const { blocks, errors } = parseNotation("15' Z1 + 8×(400m Z5 + R200m) + 10' Z1", 'running');
    expect(errors).toEqual([]);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({ type: 'step', phase: 'warmup', measure: { kind: 'time', seconds: 900 }, intensity: { kind: 'zone', zone: 1 } });
    expect(blocks[1]).toMatchObject({ type: 'repeat', times: 8 });
    const rep = blocks[1] as Extract<(typeof blocks)[number], { type: 'repeat' }>;
    expect(rep.steps[0]).toMatchObject({ phase: 'work', measure: { kind: 'distance', meters: 400 }, intensity: { kind: 'zone', zone: 5 } });
    expect(rep.steps[1]).toMatchObject({ phase: 'recovery', measure: { kind: 'distance', meters: 200 }, intensity: { kind: 'none' } });
    expect(blocks[2]).toMatchObject({ phase: 'cooldown', measure: { kind: 'time', seconds: 600 } });
    expect(structureSchema.safeParse(blocks).success).toBe(true);
  });

  it('durées, distances, allures, puissance, FC, effort, note et multisport', () => {
    const { blocks, errors } = parseNotation("vélo 1h30 75%FTP + course 1'30 @4'30-4'15/km + 45\" RPE8 + 1,5km 150-160bpm « au train » + libre 70%FC", 'triathlon');
    expect(errors).toEqual([]);
    expect(blocks.map((b) => b.type === 'step' && b.measure)).toEqual([
      { kind: 'time', seconds: 5400 }, { kind: 'time', seconds: 90 }, { kind: 'time', seconds: 45 }, { kind: 'distance', meters: 1500 }, { kind: 'open' },
    ]);
    expect(blocks.map((b) => b.type === 'step' && b.intensity)).toEqual([
      { kind: 'power', unit: 'pct_ftp', min: 75, max: null },
      { kind: 'pace', unit: 'per_km', min: 255, max: 270 },
      { kind: 'rpe', min: 8, max: null },
      { kind: 'hr', unit: 'bpm', min: 150, max: 160 },
      { kind: 'hr', unit: 'pct_max', min: 70, max: null },
    ]);
    expect(blocks[0]).toMatchObject({ sport: 'cycling' });
    expect(blocks[1]).toMatchObject({ sport: 'running' });
    expect(blocks[3]).toMatchObject({ note: 'au train' });
    expect(structureSchema.safeParse(blocks).success).toBe(true);
  });

  it('signale les erreurs au lieu de deviner', () => {
    expect(parseNotation("15' Z1 + + 10'", 'running').errors[0]!.message).toMatch(/vide/);
    expect(parseNotation("8×(400m Z5 + R200m", 'running').errors[0]!.message).toMatch(/Parenthèses/);
    expect(parseNotation('Z5 400m', 'running').errors[0]!.message).toMatch(/durée ou distance attendue/);
    expect(parseNotation("400m Z5 vite", 'running').errors[0]!.message).toMatch(/« vite » non compris/);
    expect(parseNotation("60×200m", 'running').errors[0]!.message).toMatch(/2 à 50/);
    expect(parseNotation("2×(3×(2×200m))", 'running').errors[0]!.message).toMatch(/pas davantage/);
  });

  it('aller-retour : blocs → texte → mêmes blocs', () => {
    const samples = [
      "15' Z1 + 8×(400m Z5 + R200m) + 10' Z1",
      "20' Z2 + 3×(5×(300m Z6 + R1'30) + repos 3') + 10' Z1",
      "45' Z2",
      "échauffement 10' Z3 + 30' Z2",
      "vélo 1h Z2 + course 20' Z3",
      "1,5km @4'30-4'15/km + 2×1000m @3'50/km « régulier »",
    ];
    for (const text of samples) {
      const a = parseNotation(text, 'triathlon');
      expect(a.errors).toEqual([]);
      const back = toNotation(a.blocks, 'triathlon');
      const b = parseNotation(back, 'triathlon');
      expect(b.errors).toEqual([]);
      expect(b.blocks).toEqual(a.blocks);
    }
    expect(toNotation(parseNotation("15' Z1 + 8×(400m Z5 + R200m) + 10' Z1", 'running').blocks, 'running')).toBe("15' Z1 + 8×(400m Z5 + R200m) + 10' Z1");
  });

  it('D-242 : consigne après une répétition, récupération après l’étape répétée', () => {
    const a = parseNotation("2×(20' Z3 + R5' Z2) « allure marathon »", 'running');
    expect(a.errors).toEqual([]);
    expect(toNotation(a.blocks, 'running')).toBe("2×(20' Z3 « allure marathon » + R5' Z2)");
    const b = parseNotation("3×10' Z4 R2' « seuil »", 'running');
    expect(b.errors).toEqual([]);
    expect(b.blocks).toEqual(parseNotation("3×(10' Z4 « seuil » + R2')", 'running').blocks);
    expect(parseNotation("6×100m Z6 « lignes droites » R30\"", 'running').errors).toEqual([]);
    expect(parseNotation("6×(80m Z6 + R80m trot) « lignes droites »", 'running').errors).toEqual([]);
    expect(parseNotation("footing 40' Z2", 'running').errors).not.toEqual([]); // le nom va en consigne : 40' Z2 « footing »
  });
});

describe('D-251 · guillemets du clavier et de l’IA', () => {
  const ia = `20' Z2 « échauffement » + 12×(30" Z6 « 30/30 » + R30" Z2) + 15' Z2 « retour au calme »`;
  it.each([
    ['droits', `20' Z2 "échauffement" + 12×(30" Z6 "30/30" + R30" Z2) + 15' Z2 "retour au calme"`],
    ['courbes du Mac', `20' Z2 “échauffement” + 12×(30” Z6 “30/30” + R30” Z2) + 15' Z2 “retour au calme”`],
    ['mêlés', `20' Z2 « échauffement" + 12×(30" Z6 "30/30 » + R30" Z2) + 15' Z2 « retour au calme »`],
    ['guillemet en trop', `${ia} "`],
  ])('%s : même séance que l’IA', (_n, text) => {
    const r = parseNotation(text, 'running');
    expect(r.errors).toEqual([]);
    expect(toNotation(r.blocks, 'running')).toBe(toNotation(parseNotation(ia, 'running').blocks, 'running'));
  });
  it('le guillemet des secondes reste des secondes', () => {
    expect(normalizeQuotes(`10×(30" Z6 + R30")`)).toBe(`10×(30" Z6 + R30")`);
    expect(normalizeQuotes(`1'30" Z4`)).toBe(`1'30" Z4`);
    expect(normalizeQuotes(`3×45" gainage "par côté"`)).toBe(`3×45" gainage « par côté »`);
    expect(parseNotation(`10×(30” Z6 + R30”)`, 'running').errors).toEqual([]);
  });

  it('une consigne « … » se lit d’un bloc : son « + » ou ses parenthèses ne coupent pas l’étape', () => {
    const r = parseNotation(`50' Z2 « sortie longue nature, environ 250 m D+ » + 10' Z1`, 'trail');
    expect(r.errors).toEqual([]);
    expect(r.blocks).toHaveLength(2);
    expect(r.blocks[0]).toMatchObject({ type: 'step', note: 'sortie longue nature, environ 250 m D+' });
    expect(parseNotation(`35' Z2 « footing (tu peux parler) » + 10' Z1`, 'running').blocks).toHaveLength(2);
    // Un « « » jamais refermé ne protège rien.
    expect(parseNotation(`10' Z1 « oups + 5' Z2`, 'running').errors.length).toBeGreaterThan(0);
  });
  it('« renfo » devant une répétition vaut pour chacune de ses étapes, dans une séance d’endurance', () => {
    const r = parseNotation(`renfo 3×45" gainage`, 'trail');
    expect(r.errors).toEqual([]);
    expect(r.blocks[0]).toMatchObject({ type: 'repeat', times: 3, steps: [{ sport: 'strength', measure: { kind: 'time', seconds: 45 }, exercise: { name: 'Gainage' } }] });
    expect(parseNotation(toNotation(r.blocks, 'trail'), 'trail').blocks).toEqual(r.blocks);
    const two = parseNotation(`renfo 3×(10 squats + repos 1')`, 'running');
    expect(two.errors).toEqual([]);
    expect(two.blocks[0]).toMatchObject({ type: 'repeat', steps: [{ sport: 'strength', exercise: { name: 'Squats' } }, { sport: 'strength', phase: 'rest' }] });
    // Sans « renfo », la course garde ses règles.
    expect(parseNotation(`3×45" gainage`, 'trail').errors.length).toBeGreaterThan(0);
  });

  it('« R2\' marche » se lit aussi dans une séance de salle : « 5×(2\' Z2 + R2\' marche) » (dictée du 22 décembre)', () => {
    for (const sport of ['strength', 'fitness', 'running'] as const) {
      const r = parseNotation(`5×(2' Z2 + R2' marche)`, sport);
      expect(r.errors).toEqual([]);
      expect(r.blocks[0]).toMatchObject({ type: 'repeat', times: 5, steps: [{ measure: { seconds: 120 }, intensity: { zone: 2 } }, { phase: 'recovery', measure: { seconds: 120 } }] });
      expect(parseNotation(toNotation(r.blocks, sport), sport).blocks).toEqual(r.blocks);
    }
    expect(parseNotation(`5×(course 2' Z2 + course R2' trot)`, 'strength').errors).toEqual([]);
    // En salle, « 20' marche » reste le tapis.
    expect(parseNotation(`20' marche Z1`, 'strength').blocks[0]).toMatchObject({ cardio: { machine: 'treadmill' } });
  });
});
