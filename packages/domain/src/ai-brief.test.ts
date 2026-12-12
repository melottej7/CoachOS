import { describe, expect, it } from 'vitest';
import { briefOutputSchema, briefUserMessage, resolveBrief, simulateBrief, type BriefAthleteFacts } from './ai-brief';

const base: BriefAthleteFacts = { ref: 'E1', sport: 'running', level: null, done: 2, partial: 0, missed: 0, silent: 0, upcoming: 2, openReviews: 0, regularityPct: 95, avgEffort: 5, noUpcoming: false, goalInDays: null };

describe('brief du matin', () => {
  it('le message ne porte que des références et des chiffres', () => {
    const m = briefUserMessage({ weekday: 'mardi 8 décembre', athletes: [base, { ...base, ref: 'E2', silent: 2 }], others: 30 });
    expect(m).toContain('E1 · Course à pied');
    expect(m).toContain('sans nouvelle 2');
    expect(m).toContain('30 autres sans signal');
  });

  it('sans clé : les silences d’abord, puis les retours, un encouragement pour qui va bien', () => {
    const out = simulateBrief({ weekday: 'mardi', others: 10, athletes: [
      base, { ...base, ref: 'E2', silent: 1, missed: 1 }, { ...base, ref: 'E3', openReviews: 2, regularityPct: 60 },
    ] });
    expect(briefOutputSchema.parse(out)).toEqual(out);
    expect(out.lignes.map((l) => [l.kind, l.ref])).toEqual([['urgent', 'E2'], ['decide', 'E3'], ['info', 'E1']]);
    expect(out.resume).toBe('13 élèves suivis : 2 demandent une action aujourd’hui.');
  });

  it('une référence inventée par l’IA est retirée', () => {
    const r = resolveBrief({ resume: 'ok', lignes: [{ kind: 'urgent', ref: 'E9', texte: 'x' }, { kind: 'info', ref: null, texte: 'y' }, { kind: 'decide', ref: 'E1', texte: 'z' }] }, new Map([['E1', { id: 'a' }]]));
    expect(r.lignes).toEqual([{ kind: 'info', who: null, texte: 'y' }, { kind: 'decide', who: { id: 'a' }, texte: 'z' }]);
  });

  it('borne la sortie : six lignes, textes coupés', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ kind: 'info', ref: null, texte: 'a'.repeat(300 + i) }));
    const p = briefOutputSchema.parse({ resume: 'r', lignes: many });
    expect(p.lignes).toHaveLength(6);
    expect(p.lignes[0]!.texte.length).toBeLessThanOrEqual(200);
  });
});
