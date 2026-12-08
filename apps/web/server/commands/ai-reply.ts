import {
  AI_MESSAGE_REPLY_PROMPT_VERSION, AI_MESSAGE_REPLY_SYSTEM_PROMPT, messageReplyFacts, messageReplyHasSubstance, messageReplyUserMessage, simulateMessageReply,
  AI_REPLY_JSON_SCHEMA, AI_REPLY_PROMPT_VERSION, AI_REPLY_SYSTEM_PROMPT, cleanReply, measuredFromStrava, parseWith, replyFacts, replyHasSubstance, replyOutputSchema,
  replyRequestSchema, replyUserMessage, simulateReply, type ReplyOutput,
} from '@coachos/domain';
import { z } from 'zod';
import { AI_COULD_NOT, askStructured, evidenceHash, recordSuggestion } from '../ai/call';
import { openScope } from '../ai/tools';
import { commandAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { coachWorkout } from '../repo/coach';
import { directThread } from '../repo/messages';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { readCoachMethod } from './coach-method';
import { requireAssigned } from './portfolio';

/**
 * IA-6 (D-206) · Réponse proposée à un retour d’élève. L’IA lit la séance publiée et le retour (sans nom, sans activités
 * de montre) ; elle propose un message, une piste et un signal pour le coach seul. Rien n’est envoyé : le coach relit,
 * corrige et envoie lui-même. L’issue (envoyée telle quelle, corrigée, écartée) est notée pour mesurer l’aide réelle.
 */

const MANUAL = 'Tu peux répondre à la main (phrases toutes faites ou texte libre)';
const MANUAL_MESSAGE = 'Tu peux répondre à la main';

export interface ReplyResponse {
  suggestionId: string;
  source: 'simulation' | 'claude';
  status: 'ready' | 'abstain';
  reply: string;
  adjustment: string;
  caution: string;
  note: string;
}

type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string };

/** proposeFeedbackReply · C : brouillon de réponse au retour d’une séance (rien n’est envoyé). */
export async function proposeFeedbackReply(meta: Meta & { athleteId: string; workoutId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(replyRequestSchema, body ?? {});
  if (!p.ok) throw invalid(p.fields);
  const wid = meta.workspaceId;
  const aid = meta.athleteId;
  await openScope(meta.actorId, wid); // coach de l’espace, sinon refus
  await commandAs(meta.actorId, (tx) => requireAssigned(tx, wid, aid));
  const w = await coachWorkout(meta.actorId, wid, aid, meta.workoutId);
  if (!w || !w.feedback) throw notVisible();
  const rev = w.published ?? w.working;
  const names = [w.athlete.displayName];
  const fb = w.feedback;
  const facts = replyFacts({
    names,
    workout: { sport: rev.sport, title: rev.title, instructions: rev.instructions || null, intervals: rev.intervals },
    feedback: {
      state: fb.state, overallFeeling: fb.overallFeeling, rpe: fb.rpe, readiness: fb.readiness, difficulties: fb.difficulties, changes: fb.changes,
      durationSeconds: fb.durationSeconds, distanceM: fb.distanceM, strengthLog: fb.strengthLog, comment: fb.comment,
      fromStrava: measuredFromStrava(fb), // D-260 : rien de Strava vers l’IA
    },
  });
  // Un retour vide : rien à quoi répondre, aucun appel (aucun coût).
  const empty: ReplyOutput = { status: 'abstain', reponse: '', ajustement: '', vigilance: '', remarque: 'Le retour ne dit encore rien à quoi répondre.' };
  const answer = replyHasSubstance(facts)
    ? await askStructured<ReplyOutput>({
      actorId: meta.actorId, workspaceId: wid, manual: MANUAL, effort: 'low', maxTokens: 1200,
      system: AI_REPLY_SYSTEM_PROMPT, method: (await readCoachMethod(meta.actorId, wid)).method, user: replyUserMessage(facts),
      jsonSchema: AI_REPLY_JSON_SCHEMA as unknown as Record<string, unknown>, schema: replyOutputSchema,
      simulate: () => simulateReply(facts),
    })
    : null;
  const raw: ReplyOutput = answer ? answer.output ?? { ...empty, remarque: `${AI_COULD_NOT} ${MANUAL}.` } : empty;
  const out = cleanReply(raw, names);
  const hash = evidenceHash({ facts, v: AI_REPLY_PROMPT_VERSION });
  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.reply', key: meta.idempotencyKey, body: { aid, sid: meta.workoutId, rev: fb.revision } }, async () => {
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: aid, module: 'feedback', model: answer?.model ?? 'aucun', promptVersion: AI_REPLY_PROMPT_VERSION, hash,
      output: { source: answer?.source ?? 'simulation', workoutId: meta.workoutId, feedbackRevision: fb.revision, facts, output: out, usage: answer?.usage ?? null, declined: answer?.declined ?? null },
    });
    await audit(tx, wid, meta.actorId, 'ai.reply', id, meta.requestId);
    const resp: ReplyResponse = {
      suggestionId: id, source: answer?.source ?? 'simulation', status: out.status === 'ready' && out.reponse ? 'ready' : 'abstain',
      reply: out.reponse, adjustment: out.ajustement, caution: out.vigilance, note: out.remarque,
    };
    return { status: 200, body: resp };
  }));
}

/**
 * proposeMessageReply · C : brouillon de réponse au dernier message écrit de l’élève, dans la conversation (rien n’est envoyé).
 * L’IA lit les derniers messages écrits du fil, sans nom ; ni vocal, ni retour de séance, ni activité. Décision 2026-12-08-messages-a-traiter.
 */
export async function proposeMessageReply(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(replyRequestSchema, body ?? {});
  if (!p.ok) throw invalid(p.fields);
  const wid = meta.workspaceId;
  const aid = meta.athleteId;
  await openScope(meta.actorId, wid); // coach de l’espace, sinon refus
  await commandAs(meta.actorId, (tx) => requireAssigned(tx, wid, aid));
  const t = await directThread(meta.actorId, wid, aid);
  if (!t) throw notVisible();
  const names = [t.athleteName, t.coachName];
  const facts = messageReplyFacts({ names, messages: t.messages.map((m) => ({ fromCoach: m.fromCoach, body: m.body, workoutTitle: m.workout?.title ?? null })) });
  const lastId = t.messages.at(-1)?.id ?? null;
  // Personne n’attend de réponse écrite : aucun appel (aucun coût).
  const empty: ReplyOutput = { status: 'abstain', reponse: '', ajustement: '', vigilance: '', remarque: 'Aucun message écrit de l’élève n’attend de réponse.' };
  const answer = messageReplyHasSubstance(facts)
    ? await askStructured<ReplyOutput>({
      actorId: meta.actorId, workspaceId: wid, manual: MANUAL_MESSAGE, effort: 'low', maxTokens: 1200,
      system: AI_MESSAGE_REPLY_SYSTEM_PROMPT, method: (await readCoachMethod(meta.actorId, wid)).method, user: messageReplyUserMessage(facts),
      jsonSchema: AI_REPLY_JSON_SCHEMA as unknown as Record<string, unknown>, schema: replyOutputSchema,
      simulate: () => simulateMessageReply(facts),
    })
    : null;
  const raw: ReplyOutput = answer ? answer.output ?? { ...empty, remarque: `${AI_COULD_NOT} ${MANUAL_MESSAGE}.` } : empty;
  const out = cleanReply(raw, names);
  const hash = evidenceHash({ facts, v: AI_MESSAGE_REPLY_PROMPT_VERSION });
  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.reply.message', key: meta.idempotencyKey, body: { aid, last: lastId } }, async () => {
    // Même module que la réponse à un retour : l’issue se note par la même route (`settleReplySuggestion`), sans migration.
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: aid, module: 'feedback', model: answer?.model ?? 'aucun', promptVersion: AI_MESSAGE_REPLY_PROMPT_VERSION, hash,
      output: { source: answer?.source ?? 'simulation', kind: 'message', lastMessageId: lastId, facts, output: out, usage: answer?.usage ?? null, declined: answer?.declined ?? null },
    });
    await audit(tx, wid, meta.actorId, 'ai.reply.message', id, meta.requestId);
    const resp: ReplyResponse = {
      suggestionId: id, source: answer?.source ?? 'simulation', status: out.status === 'ready' && out.reponse ? 'ready' : 'abstain',
      reply: out.reponse, adjustment: out.ajustement, caution: out.vigilance, note: out.remarque,
    };
    return { status: 200, body: resp };
  }));
}

export const OUTCOMES = ['sent', 'edited', 'dismissed'] as const;
const outcomeSchema = z.object({ outcome: z.enum(OUTCOMES) }).strict();
const STATE = { sent: 'accepted', edited: 'updated', dismissed: 'rejected' } as const;

/** settleReplySuggestion · C : l’issue d’une réponse proposée (envoyée telle quelle, corrigée, écartée), une seule fois. */
export async function settleReplySuggestion(meta: Meta & { suggestionId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(outcomeSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const { outcome } = p.value as { outcome: (typeof OUTCOMES)[number] };
  const wid = meta.workspaceId;
  await openScope(meta.actorId, wid);
  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.reply.outcome', key: meta.idempotencyKey, body: { id: meta.suggestionId, outcome } }, async () => {
    const r = await tx.query<{ id: string }>(
      `update public.ai_suggestions set state = $3, revision = revision + 1
       where workspace_id = $1 and id = $2 and coach_id = auth.uid() and module = 'feedback' and state = 'ready' returning id`,
      [wid, meta.suggestionId, STATE[outcome]],
    );
    if (!r.rows[0]) throw notVisible();
    await audit(tx, wid, meta.actorId, 'ai.reply.outcome', meta.suggestionId, meta.requestId);
    return { status: 200, body: { id: meta.suggestionId, outcome } };
  }));
}
