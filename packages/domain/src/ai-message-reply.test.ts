import { describe, expect, it } from 'vitest';
import { replyOutputSchema } from './ai-feedback-reply';
import { AI_MESSAGE_REPLY_CONTEXT, messageReplyFacts, messageReplyHasSubstance, messageReplyUserMessage, simulateMessageReply } from './ai-message-reply';

const names = ['Camille Laurent', 'Marine Dupont'];
const m = (fromCoach: boolean, body: string, workoutTitle: string | null = null) => ({ fromCoach, body, workoutTitle });

describe('réponse proposée à un message (décision 2026-12-08-messages-a-traiter)', () => {
  it('envoie les derniers messages écrits, sans nom, sans vocal', () => {
    const many = Array.from({ length: 12 }, (_, i) => m(i % 2 === 0, `Message ${i}`));
    const f = messageReplyFacts({ names, messages: [...many, m(true, 'Bien vu Camille.'), m(false, ''), m(false, 'Camille ici : je peux décaler la sortie longue à dimanche ?', 'Sortie longue de Camille')] });
    expect(f.echanges).toHaveLength(AI_MESSAGE_REPLY_CONTEXT);
    expect(f.echanges.at(-1)).toEqual({ de: 'élève', texte: 'l’élève ici : je peux décaler la sortie longue à dimanche ?' });
    expect(f.seanceCitee).toBe('Sortie longue de l’élève');
    expect(messageReplyUserMessage(f)).not.toMatch(/Camille|Laurent|Marine/);
    expect(messageReplyHasSubstance(f)).toBe(true);
  });

  it('s’abstient quand le coach a écrit en dernier, ou quand rien n’est écrit', () => {
    const answered = messageReplyFacts({ names, messages: [m(false, 'Merci !'), m(true, 'Avec plaisir.')] });
    expect(messageReplyHasSubstance(answered)).toBe(false);
    expect(simulateMessageReply(answered).status).toBe('abstain');
    const voiceOnly = messageReplyFacts({ names, messages: [m(false, '')] });
    expect(messageReplyHasSubstance(voiceOnly)).toBe(false);
    expect(voiceOnly.seanceCitee).toBeNull();
  });

  it('simulation : brouillon court ; une douleur devient un signal pour le coach, sans conseil médical', () => {
    const q = simulateMessageReply(messageReplyFacts({ names, messages: [m(false, 'Je peux courir demain matin plutôt ?')] }));
    expect(replyOutputSchema.parse(q)).toBeTruthy();
    expect(q).toMatchObject({ status: 'ready', vigilance: '' });
    expect(q.reponse).toMatch(/Bonne question/);
    const pain = simulateMessageReply(messageReplyFacts({ names, messages: [m(false, 'J’ai mal au genou depuis hier.')] }));
    expect(pain.reponse).toMatch(/consulte/);
    expect(pain.vigilance).toMatch(/douleur/);
  });
});
