import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A } from './db/fixtures';
import { SEED_WORKOUTS } from './db/seed';
import { AppError } from './errors';
import { setAnthropicClient } from './ai/client';
import { saveFeedback } from './commands/feedback';
import { proposeFeedbackReply, proposeMessageReply, settleReplySuggestion, type ReplyResponse } from './commands/ai-reply';
import { openConversation, sendMessage } from './commands/messages';

// IA-6 (D-206) : réponse proposée à un retour d’élève. Brouillon seulement, sans nom ; droits ; issue notée une fois.

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
const on = (actorId: string, workoutId: string = SEED_WORKOUTS.camilleYesterday) => ({ ...meta(actorId), athleteId: ATHLETES.camille, workoutId });
async function code(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const env = { ...process.env };
afterEach(() => {
  setAnthropicClient(null);
  for (const k of ['ANTHROPIC_API_KEY', 'COACHOS_AI']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
});
function fakeClaude(text: string, seen: Record<string, unknown>[]) {
  process.env.ANTHROPIC_API_KEY = 'test-sans-appel';
  delete process.env.COACHOS_AI;
  setAnthropicClient({ beta: { messages: { create: async (b: Record<string, unknown>) => {
    seen.push(b);
    return { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 120 }, content: [{ type: 'text', text }] };
  } } } } as unknown as Anthropic);
}

beforeAll(async () => { setDb(await openDatabase()); });

describe('réponse proposée à un retour (IA-6)', () => {
  it('sans clé : une réponse simulée, tracée, sans le nom de l’élève', async () => {
    const r = await proposeFeedbackReply(on(USERS.marine), {});
    expect(r.status).toBe(200);
    const b = r.body as ReplyResponse;
    expect(b).toMatchObject({ source: 'simulation', status: 'ready' });
    expect(b.reply).toMatch(/Merci pour ton retour/);
    expect(b.reply).not.toMatch(/Camille|Laurent/);
    const row = await commandAs(USERS.marine, (tx) => tx.query<{ module: string; state: string; athlete_id: string }>('select module, state, athlete_id from public.ai_suggestions where id = $1', [b.suggestionId]));
    expect(row.rows[0]).toMatchObject({ module: 'feedback', state: 'ready', athlete_id: ATHLETES.camille });
  });

  it('avec Claude : faits sans nom ni activités envoyés ; nom resté dans la réponse retiré', async () => {
    const seen: Record<string, unknown>[] = [];
    fakeClaude(JSON.stringify({ status: 'ready', reponse: 'Bien joué Camille, jambes lourdes au départ c’est normal.', ajustement: 'Rien à changer.', vigilance: '', remarque: '' }), seen);
    const b = (await proposeFeedbackReply(on(USERS.marine), {})).body as ReplyResponse;
    expect(b).toMatchObject({ source: 'claude', status: 'ready', adjustment: 'Rien à changer.', caution: '' });
    expect(b.reply).toBe('Bien joué l’élève, jambes lourdes au départ c’est normal.');
    const sent = JSON.stringify(seen[0]);
    expect(sent).not.toMatch(/Camille|Laurent/);
    expect(sent).toContain('Jambes un peu lourdes');
    expect(sent).not.toMatch(/activit/i);
  });

  it('droits : l’élève, un coach d’un autre espace et une séance sans retour sont refusés', async () => {
    expect(await code(proposeFeedbackReply(on(USERS.camille), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeFeedbackReply({ ...on(USERS.hugo) }, {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeFeedbackReply(on(USERS.marine, SEED_WORKOUTS.camilleDraft), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeFeedbackReply(on(USERS.marine), { texte: 'non' }))).toBe('INVALID_FIELDS');
  });

  it('un retour qui ne dit rien : abstention, sans appel à l’IA', async () => {
    await saveFeedback({ ...meta(USERS.camille), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleToday }, { publishedRevision: 1, state: 'completed' });
    const seen: Record<string, unknown>[] = [];
    fakeClaude('{}', seen);
    const b = (await proposeFeedbackReply(on(USERS.marine, SEED_WORKOUTS.camilleToday), {})).body as ReplyResponse;
    expect(b).toMatchObject({ status: 'abstain', reply: '' });
    expect(seen).toHaveLength(0);
  });

  it('issue notée une seule fois, par son coach seulement', async () => {
    const b = (await proposeFeedbackReply(on(USERS.marine), {})).body as ReplyResponse;
    const s = (who: string, outcome: unknown) => settleReplySuggestion({ ...meta(who), suggestionId: b.suggestionId }, { outcome });
    expect(await code(s(USERS.camille, 'sent'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(s(USERS.hugo, 'sent'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(s(USERS.marine, 'envoyée'))).toBe('INVALID_FIELDS');
    expect((await s(USERS.marine, 'edited')).body).toEqual({ id: b.suggestionId, outcome: 'edited' });
    expect(await code(s(USERS.marine, 'dismissed'))).toBe('RESOURCE_NOT_VISIBLE');
    const row = await commandAs(USERS.marine, (tx) => tx.query<{ state: string }>('select state from public.ai_suggestions where id = $1', [b.suggestionId]));
    expect(row.rows[0]?.state).toBe('updated');
  });
});

// Décision 2026-12-08-messages-a-traiter : brouillon de réponse au dernier message écrit de l’élève, dans la conversation.
describe('réponse proposée à un message', () => {
  const to = (actorId: string, athleteId: string = ATHLETES.camille) => ({ ...meta(actorId), athleteId });
  async function say(actorId: string, body: string) {
    const c = await openConversation(to(actorId));
    return sendMessage({ ...meta(actorId), conversationId: (c.body as { id: string }).id }, { body });
  }

  it('rien à quoi répondre tant que le coach a écrit en dernier : abstention, sans appel', async () => {
    await say(USERS.marine, 'Bonne séance demain.');
    const seen: Record<string, unknown>[] = [];
    fakeClaude('{}', seen);
    const b = (await proposeMessageReply(to(USERS.marine), {})).body as ReplyResponse;
    expect(b).toMatchObject({ status: 'abstain', reply: '' });
    expect(seen).toHaveLength(0);
  });

  it('sans clé : un brouillon simulé, tracé, que le coach règle par la même route', async () => {
    await say(USERS.camille, 'Je peux décaler la sortie de jeudi à vendredi ?');
    const b = (await proposeMessageReply(to(USERS.marine), {})).body as ReplyResponse;
    expect(b).toMatchObject({ source: 'simulation', status: 'ready' });
    expect(b.reply).toMatch(/Bonne question/);
    const row = await commandAs(USERS.marine, (tx) => tx.query<{ module: string; state: string; athlete_id: string; kind: string }>(`select module, state, athlete_id, output->>'kind' as kind from public.ai_suggestions where id = $1`, [b.suggestionId]));
    expect(row.rows[0]).toMatchObject({ module: 'feedback', state: 'ready', athlete_id: ATHLETES.camille, kind: 'message' });
    expect((await settleReplySuggestion({ ...meta(USERS.marine), suggestionId: b.suggestionId }, { outcome: 'sent' })).body).toEqual({ id: b.suggestionId, outcome: 'sent' });
  });

  it('avec Claude : les messages partent sans nom ; un nom resté dans le brouillon est retiré', async () => {
    await say(USERS.camille, 'Camille ici : jambes lourdes ce matin, je garde la séance ?');
    const seen: Record<string, unknown>[] = [];
    fakeClaude(JSON.stringify({ status: 'ready', reponse: 'Oui Camille, garde-la en restant facile.', ajustement: '', vigilance: '', remarque: '' }), seen);
    const b = (await proposeMessageReply(to(USERS.marine), {})).body as ReplyResponse;
    expect(b).toMatchObject({ source: 'claude', status: 'ready' });
    expect(b.reply).toBe('Oui l’élève, garde-la en restant facile.');
    const sent = JSON.stringify(seen[0]);
    expect(sent).not.toMatch(/Camille|Laurent/);
    expect(sent).toContain('jambes lourdes ce matin');
  });

  it('droits : l’élève, un coach d’un autre espace et un corps inattendu sont refusés', async () => {
    expect(await code(proposeMessageReply(to(USERS.camille), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeMessageReply(to(USERS.hugo), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeMessageReply(to(USERS.marine, randomUUID()), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(proposeMessageReply(to(USERS.marine), { texte: 'non' }))).toBe('INVALID_FIELDS');
  });
});
