import { describe, expect, it } from 'vitest';
import {
  describeWodScore, followSequence, parseNotation, saveFeedbackSchema, scoredWod, sessionView, strengthPlan, structureSchema, structureTotals, toNotation,
  wodLines, wodScoreSchema, wodTitle, type Block,
} from './index';

const parse = (t: string): Block[] => {
  const r = parseNotation(t, 'crossfit');
  expect(r.errors).toEqual([]);
  return r.blocks as Block[];
};

describe('formats chronométrés (AMRAP, EMOM, For time, Tabata)', () => {
  it('lit et réécrit chaque format', () => {
    for (const t of ["AMRAP 12'(10 Wall ball 9kg + 15 Burpees)", "EMOM 10'(5 Tractions + 10 Pompes)", "E2MOM 20'(500m Rameur + 10 Burpees)", "For time cap 15' 3×(21 Thrusters 40kg + 21 Tractions)", 'For time (1km SkiErg + 1km Course)']) {
      expect(toNotation(parse(t), 'crossfit')).toBe(t);
    }
  });

  it('donne le bon nombre de tours et le format', () => {
    const [amrap] = parse("AMRAP 12'(10 burpees)");
    expect(amrap).toMatchObject({ type: 'repeat', times: 1, format: { kind: 'amrap', minutes: 12 } });
    const [e2] = parse("E2MOM 20'(10 burpees)");
    expect(e2).toMatchObject({ times: 10, format: { kind: 'emom', everyMinutes: 2 } });
    const [ft] = parse("For time cap 15' 3×(10 burpees)");
    expect(ft).toMatchObject({ times: 3, format: { kind: 'fortime', capMinutes: 15 } });
  });

  it('Tabata : 8 × 20" et 10" de repos, deux mouvements alternés', () => {
    const [one] = parse('Tabata(burpees)');
    expect(one).toMatchObject({ type: 'repeat', times: 8 });
    expect(toNotation([one!], 'crossfit')).toBe('8×(20" Burpees + repos 10")');
    const [two] = parse('Tabata(squats + pompes)');
    expect(two).toMatchObject({ type: 'repeat', times: 4 });
    expect(structureTotals([two!]).seconds).toBe(240);
  });

  it('refuse un AMRAP trop long et un EMOM trop espacé', () => {
    expect(parseNotation("AMRAP 90'(10 burpees)", 'crossfit').errors[0]?.message).toMatch(/AMRAP/);
    expect(parseNotation("E12MOM 24'(10 burpees)", 'crossfit').errors[0]?.message).toMatch(/EMOM/);
  });

  it('compte la durée du chrono, pas celle des mouvements', () => {
    expect(structureTotals(parse("AMRAP 12'(10 burpees)")).seconds).toBe(720);
    expect(structureTotals(parse("EMOM 10'(5 tractions)")).seconds).toBe(600);
    expect(structureTotals(parse("For time cap 15' 3×(10 burpees)")).seconds).toBe(900);
  });

  it('valide la structure : un AMRAP a un seul tour, une répétition sans format au moins deux', () => {
    const block = (times: number, format?: unknown) => ({ type: 'repeat', times, steps: [{ type: 'step', phase: 'work', measure: { kind: 'reps', reps: 10 }, exercise: { name: 'Burpees' } }], ...(format ? { format } : {}) });
    expect(structureSchema.safeParse([block(1, { kind: 'amrap', minutes: 12 })]).success).toBe(true);
    expect(structureSchema.safeParse([block(3, { kind: 'amrap', minutes: 12 })]).success).toBe(false);
    expect(structureSchema.safeParse([block(1)]).success).toBe(false);
    expect(structureSchema.safeParse([block(1, { kind: 'fortime' })]).success).toBe(true);
  });

  it('titre et mouvements lisibles par l’élève', () => {
    const [b] = parse("For time cap 15' 3×(21 thrusters 40kg + 21 tractions)");
    expect(wodTitle(b as never)).toBe('For time, 3 tours, limite 15 min');
    expect(wodLines(b as never)).toEqual(['21 Thrusters · 40 kg', '21 Tractions']);
    const row = sessionView(parse("AMRAP 12'(10 wall ball 9kg + 15 burpees)"), 'crossfit').rows[0]!;
    expect(row).toMatchObject({ title: 'AMRAP 12 min', badge: '12′', detail: '10 Wall ball · 9 kg / 15 Burpees' });
  });

  it('« Suivre » : un WOD est un seul écran, hors du journal des séries', () => {
    const blocks = parse("8' effort 3/10 + AMRAP 12'(10 wall ball 9kg + 15 burpees) + 3×(10 squats + repos 1')");
    const seq = followSequence(blocks);
    const wod = seq.find((f) => f.wod)!;
    expect(wod.wod).toMatchObject({ title: 'AMRAP 12 min', seconds: 720, lines: ['10 Wall ball · 9 kg', '15 Burpees'] });
    expect(seq.filter((f) => f.wod)).toHaveLength(1);
    expect(strengthPlan(blocks).map((e) => e.name)).toEqual(['Squats']);
  });

  it('le score : bloc noté, texte, schéma du retour', () => {
    expect(scoredWod(parse("EMOM 10'(5 tractions)"))).toBeNull();
    expect(scoredWod(parse("EMOM 10'(5 tractions) + AMRAP 8'(10 burpees)"))?.format).toEqual({ kind: 'amrap', minutes: 8 });
    expect(describeWodScore({ kind: 'rounds', rounds: 5, reps: 12, scaled: false })).toBe('5 tours + 12 répétitions');
    expect(describeWodScore({ kind: 'time', seconds: 754, scaled: true })).toBe('12:34 · adapté');
    expect(describeWodScore({ kind: 'capped', reps: 143, scaled: false })).toBe('limite atteinte, 143 répétitions');
    expect(wodScoreSchema.safeParse({ kind: 'rounds', rounds: -1, reps: 0 }).success).toBe(false);
    const fb = saveFeedbackSchema.parse({ publishedRevision: 1, state: 'completed', wodScore: { kind: 'time', seconds: 600 } });
    expect(fb.wodScore).toEqual({ kind: 'time', seconds: 600, scaled: false });
    expect(saveFeedbackSchema.parse({ publishedRevision: 1, state: 'completed' }).wodScore).toBeNull();
  });
});
