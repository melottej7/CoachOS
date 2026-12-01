import { describe, expect, it } from 'vitest';
import { followSequence } from './exercises';
import { announce, announceExercise, reminderAt } from './follow-voice';
import type { Block } from './structure';
import { VOICE_CLIP_IDS, VOICE_CLIPS, voicePlan } from './voice-clips';

// D-223 · Voix enregistrée : phrases fixes enregistrées, le reste en synthèse, dans l’ordre.

const all = VOICE_CLIP_IDS;
const none = new Set<string>();
const planche: Block = {
  type: 'repeat', times: 3, steps: [
    { type: 'step', phase: 'work', sport: null, measure: { kind: 'time', seconds: 20 }, intensity: { kind: 'none' }, cadence: null, note: null, exercise: { id: null, name: 'Planche' } },
    { type: 'step', phase: 'rest', sport: null, measure: { kind: 'time', seconds: 40 }, intensity: { kind: 'none' }, cadence: null, note: null },
  ],
};

describe('voix enregistrée (D-223)', () => {
  it('liste courte, identifiants uniques et lisibles comme noms de fichiers', () => {
    expect(VOICE_CLIPS.length).toBeLessThanOrEqual(40);
    expect(all.size).toBe(VOICE_CLIPS.length);
    for (const c of VOICE_CLIPS) expect(c.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('sans enregistrement, tout passe par la synthèse en une seule phrase', () => {
    expect(voicePlan('Série 1 sur 3. Planche. 20 secondes.', none)).toEqual([{ say: 'Série 1 sur 3. Planche. 20 secondes.' }]);
  });

  it('les phrases fixes du suivi sont toutes couvertes', () => {
    for (const t of ['Séance terminée. Bravo !', 'Repos. Repars quand tu es prêt.', 'Prépare-toi.', reminderAt(300, 60)!, reminderAt(40, 10)!, reminderAt(300, 150)!]) {
      const plan = voicePlan(t, all);
      expect(plan, t).toHaveLength(1);
      expect('clip' in plan[0]!, t).toBe(true);
    }
  });

  it('une annonce mêle l’enregistrement (début) et la synthèse (nom, durée), dans l’ordre', () => {
    const seq = followSequence([planche]);
    expect(voicePlan(announce(seq[0]!, seq[1]!), all)).toEqual([{ clip: 'serie-1-sur-3' }, { say: 'Planche. 20 secondes.' }]);
    expect(voicePlan(announce(seq[1]!, seq[2]!), all)).toEqual([{ clip: 'recuperation' }, { say: '40 secondes.' }, { clip: 'ensuite' }, { say: 'Planche.' }]);
    expect(voicePlan(announceExercise({ block: 0, first: 0, last: 0, name: 'Squat goblet', summary: '3 × 10', phase: null } as never, 1, 3, true), all))
      .toEqual([{ clip: 'exercice-termine' }, { clip: 'premier-exercice' }, { say: 'Squat goblet. 3 × 10.' }, { clip: 'lance-toi' }]);
  });

  it('une phrase dont l’enregistrement manque est dite par la synthèse', () => {
    expect(voicePlan('Encore 10 secondes.', new Set(['prepare-toi']))).toEqual([{ say: 'Encore 10 secondes.' }]);
    expect(voicePlan('Série 6 sur 6. Planche.', all)).toEqual([{ say: 'Série 6 sur 6. Planche.' }]);
  });
});

describe('liste à enregistrer (D-223)', () => {
  it('pas de « Série n sur n » : la dernière se dit « Dernière série »', () => {
    expect(VOICE_CLIPS.map((c) => c.text)).not.toContain('Série 3 sur 3.');
    expect(VOICE_CLIPS).toHaveLength(28);
  });
});
