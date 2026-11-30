import { describe, expect, it } from 'vitest';
import { cleanReply, replyFacts, replyHasSubstance, replyOutputSchema, replyUserMessage, simulateReply } from './ai-feedback-reply';

const workout = { sport: 'running' as const, title: 'Côtes de Camille', instructions: 'Camille, relance en haut.', intervals: [] };
const feedback = {
  state: 'completed' as const, overallFeeling: 4, rpe: 8, readiness: 'not_quite' as const, difficulties: ['fatigue' as const], changes: [],
  durationSeconds: 3000, distanceM: 8420, strengthLog: [], comment: 'Camille ici : un peu mal au genou à la fin.',
};

describe('réponse proposée à un retour (D-206)', () => {
  it('envoie des faits sans nom ni activités de montre', () => {
    const f = replyFacts({ names: ['Camille Laurent'], workout, feedback });
    const text = replyUserMessage(f);
    expect(text).not.toMatch(/Camille|Laurent/);
    expect(f.retour).toMatchObject({ etat: 'Réalisée', effort: '8/10', forme: 'Pas tout à fait à 100 %', dureeMin: 50, distanceKm: 8.4, difficultes: ['Fatigue'] });
    expect(f.retour.commentaire).toContain('l’élève');
    expect(JSON.stringify(f)).not.toMatch(/activit|strava|fit|gpx/i);
  });

  it('simulation : réponse courte, signal de douleur pour le coach, piste après un effort élevé', () => {
    const out = simulateReply(replyFacts({ names: ['Camille Laurent'], workout, feedback }));
    expect(replyOutputSchema.parse(out)).toBeTruthy();
    expect(out.status).toBe('ready');
    expect(out.reponse).toMatch(/consulte/);
    expect(out.vigilance).toMatch(/douleur/);
    expect(out.ajustement).not.toBe('');
  });

  it('s’abstient quand le retour ne dit rien ; répond à une séance manquée', () => {
    const empty = replyFacts({ names: [], workout, feedback: { ...feedback, overallFeeling: null, rpe: null, readiness: null, difficulties: [], comment: null } });
    expect(replyHasSubstance(empty)).toBe(false);
    expect(simulateReply(empty).status).toBe('abstain');
    const missed = simulateReply(replyFacts({ names: [], workout, feedback: { ...feedback, state: 'missed', rpe: null, durationSeconds: null, distanceM: null, comment: null } }));
    expect(missed.reponse).toMatch(/prévenu/);
  });

  it('nettoie la réponse : nom retiré, espaces, longueur', () => {
    const c = cleanReply({ status: 'ready', reponse: `  Bravo   Camille !  ${'x'.repeat(700)}`, ajustement: 'Camille : plus facile', vigilance: '', remarque: '' }, ['Camille Laurent']);
    expect(c.reponse.startsWith('Bravo l’élève !')).toBe(true);
    expect(c.reponse.length).toBeLessThanOrEqual(600);
    expect(c.ajustement).toBe('l’élève : plus facile');
  });
});
