import {
  detectAudioType, editMessageSchema, formatVoiceDuration, parseWith, reactionSchema, receiptSchema, replyParamSchema, sendMessageSchema, VOICE_MAX_BYTES, VOICE_MAX_SECONDS,
} from '@coachos/domain';
import { commandAs, type Tx } from '../db/client';
import { AppError, invalid, notVisible } from '../errors';
import { notify, notifyTeam, readDirectNotifications, readTeamNotifications } from './notifications';
import { audit, idempotent, type StoredResponse } from './idempotency';

// Messagerie coach élève (CE-H-07, CE-E-02, CE-H-09, D-033).
// Fil privé : coach affecté ou élève lui-même. Fil de groupe : coach de l’espace ou élève membre.
// Tout envoi est explicite ; aucune donnée Strava ni message automatique.

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

export interface MessageItem { id: string; createdAt: string; body: string; mine: boolean; voiceId?: string | null; voiceDurationS?: number | null; senderName?: string }

/** D-249 : cible d’une réponse, déjà contrôlée (même fil). */
interface Reply { replyToId: string | null; replyToFeedbackId: string | null }
const NO_REPLY: Reply = { replyToId: null, replyToFeedbackId: null };

type SendBody = { body: string; workoutId: string | null; replyToId: string | null; replyToFeedbackId: string | null };

const parse = <T>(schema: Parameters<typeof parseWith>[0], body: unknown): T => {
  const p = parseWith(schema, body);
  if (!p.ok) throw invalid(p.fields);
  return p.value as T;
};

// ---------- Contrôles d’accès ----------

async function requireThreadAccess(tx: Tx, wid: string, aid: string) {
  const r = await tx.query<{ ok: boolean; state: string | null }>(
    `select (private.assigned($1, $2) or private.own_athlete($1, $2)) as ok,
            (select state from public.athletes where workspace_id = $1 and id = $2) as state`,
    [wid, aid],
  );
  if (!r.rows[0]?.ok || r.rows[0].state === 'archived') throw notVisible();
}

async function conversationAthlete(tx: Tx, wid: string, cid: string): Promise<string> {
  const r = await tx.query<{ athlete_id: string }>('select athlete_id from public.conversations where workspace_id = $1 and id = $2', [wid, cid]);
  const aid = r.rows[0]?.athlete_id;
  if (!aid) throw notVisible();
  await requireThreadAccess(tx, wid, aid);
  return aid;
}

/** Fil de groupe : coach de l’espace (rôle « coach ») ou élève membre (rôle « athlete »). Groupe archivé : lecture seule. */
async function teamAccess(tx: Tx, wid: string, tid: string): Promise<{ role: 'coach' | 'athlete'; name: string }> {
  const r = await tx.query<{ coach: boolean; member: boolean; archived: boolean | null; coach_name: string | null; athlete_name: string | null }>(
    `select private.current_coach($1) as coach, private.team_member($1, $2) as member,
            (select archived_at is not null from public.teams where workspace_id = $1 and id = $2) as archived,
            (select display_name from public.users where id = auth.uid()) as coach_name,
            (select a.display_name from public.athletes a where a.workspace_id = $1 and a.user_id = auth.uid()) as athlete_name`,
    [wid, tid],
  );
  const x = r.rows[0];
  if (!x || x.archived === null || x.archived || (!x.coach && !x.member)) throw notVisible();
  return x.coach ? { role: 'coach', name: x.coach_name ?? 'Coach' } : { role: 'athlete', name: x.athlete_name ?? 'Élève' };
}

// ---------- Fil privé ----------

/** openConversation · CA : le fil unique de l’élève dans l’espace (créé au besoin). */
export async function openConversation(meta: Meta & { athleteId: string }): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireThreadAccess(tx, wid, meta.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'conversation.open', key: meta.idempotencyKey, body: { athleteId: meta.athleteId } }, async () => {
      await tx.query(
        `insert into public.conversations(workspace_id, athlete_id) values ($1, $2) on conflict (workspace_id, athlete_id) do nothing`,
        [wid, meta.athleteId],
      );
      const r = await tx.query<{ id: string }>('select id from public.conversations where workspace_id = $1 and athlete_id = $2', [wid, meta.athleteId]);
      return { status: 200, body: { id: r.rows[0]!.id } };
    });
  });
}

/** D-249 : le message cité est du même fil ; le retour cité est du même élève. Sinon, refus sans rien révéler. */
async function directReply(tx: Tx, wid: string, aid: string, cid: string, v: { replyToId: string | null; replyToFeedbackId: string | null }): Promise<Reply> {
  if (v.replyToId) {
    const m = await tx.query('select 1 from public.messages where workspace_id = $1 and conversation_id = $2 and id = $3', [wid, cid, v.replyToId]);
    if (!m.rows[0]) throw invalid([{ path: 'replyToId', rule: 'Message introuvable' }]);
  }
  if (v.replyToFeedbackId) {
    const f = await tx.query('select 1 from public.feedbacks where workspace_id = $1 and athlete_id = $2 and id = $3', [wid, aid, v.replyToFeedbackId]);
    if (!f.rows[0]) throw invalid([{ path: 'replyToFeedbackId', rule: 'Retour introuvable' }]);
  }
  return { replyToId: v.replyToId, replyToFeedbackId: v.replyToFeedbackId };
}

async function insertDirect(tx: Tx, wid: string, aid: string, cid: string, body: string, voice: { id: string; s: number } | null, appointmentId: string | null = null, workoutId: string | null = null, reply: Reply = NO_REPLY): Promise<MessageItem> {
  const r = await tx.query<{ id: string; created_at: Date }>(
    `insert into public.messages(workspace_id, athlete_id, conversation_id, sender_id, body, voice_id, voice_duration_s, appointment_id, workout_id, reply_to_id, reply_to_feedback_id)
     values ($1, $2, $3, auth.uid(), $4, $5, $6, $7, $8, $9, $10) returning id, created_at`,
    [wid, aid, cid, body, voice?.id ?? null, voice?.s ?? null, appointmentId, workoutId, reply.replyToId, reply.replyToFeedbackId],
  );
  const m = r.rows[0]!;
  await tx.query('update public.conversations set last_activity_at = (select created_at from public.messages where workspace_id = $1 and id = $3) where workspace_id = $1 and id = $2', [wid, cid, m.id]);
  // L’expéditeur a lu son propre message.
  await tx.query(
    `insert into public.read_receipts(workspace_id, athlete_id, conversation_id, user_id, read_through_at, read_through_id)
     select $1, $2, $3, auth.uid(), m.created_at, m.id from public.messages m where m.workspace_id = $1 and m.id = $4
     on conflict (workspace_id, conversation_id, user_id) do update set read_through_at = excluded.read_through_at, read_through_id = excluded.read_through_id`,
    [wid, aid, cid, m.id],
  );
  await readDirectNotifications(tx, wid, aid, cid); // D-253 : répondre, c’est avoir lu
  await notify(tx, { wid, aid, kind: 'message', entityId: m.id, to: 'other' }); // D-067 : sans contenu
  return { id: m.id, createdAt: new Date(m.created_at).toISOString(), body, mine: true, voiceId: voice?.id ?? null, voiceDurationS: voice?.s ?? null };
}

/**
 * Annonce d’un rendez-vous dans la conversation de l’élève (D-034), dans la transaction de la commande
 * qui l’a demandée explicitement (case « Prévenir » cochée). Le fil est créé au besoin.
 */
export async function announceAppointment(tx: Tx, wid: string, aid: string, body: string, appointmentId: string): Promise<string> {
  await tx.query(`insert into public.conversations(workspace_id, athlete_id) values ($1, $2) on conflict (workspace_id, athlete_id) do nothing`, [wid, aid]);
  const c = await tx.query<{ id: string }>('select id from public.conversations where workspace_id = $1 and athlete_id = $2', [wid, aid]);
  return (await insertDirect(tx, wid, aid, c.rows[0]!.id, body, null, appointmentId)).id;
}

/** sendMessage · CA : message texte dans le fil privé. */
export async function sendMessage(meta: Meta & { conversationId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<SendBody>(sendMessageSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const aid = await conversationAthlete(tx, wid, meta.conversationId);
    const reply = await directReply(tx, wid, aid, meta.conversationId, v);
    if (v.workoutId) {
      // Séance du même élève ; l’élève (non coach affecté) ne peut citer qu’une séance publiée.
      const w = await tx.query<{ ok: boolean }>(
        `select (private.assigned($1, $2) or w.published_revision is not null) as ok from public.workouts w where w.workspace_id = $1 and w.athlete_id = $2 and w.id = $3`,
        [wid, aid, v.workoutId],
      );
      if (!w.rows[0]?.ok) throw invalid([{ path: 'workoutId', rule: 'Séance introuvable' }]);
    }
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'message.send', key: meta.idempotencyKey, body: { cid: meta.conversationId, ...v } }, async () => {
      const item = await insertDirect(tx, wid, aid, meta.conversationId, v.body, null, null, v.workoutId, reply);
      await audit(tx, wid, meta.actorId, 'message.send', item.id, meta.requestId);
      return { status: 200, body: { item } };
    });
  });
}

/** saveReceipt · CA : lu jusqu’à ce message (n’avance que vers l’avant). */
export async function saveReceipt(meta: Meta & { conversationId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ messageId: string }>(receiptSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const aid = await conversationAthlete(tx, wid, meta.conversationId);
    const m = await tx.query('select 1 from public.messages where workspace_id = $1 and conversation_id = $2 and id = $3', [wid, meta.conversationId, v.messageId]);
    if (!m.rows[0]) throw notVisible();
    // Instant lu par la base elle-même (précision à la microseconde, pas d’arrondi côté serveur).
    await tx.query(
      `insert into public.read_receipts(workspace_id, athlete_id, conversation_id, user_id, read_through_at, read_through_id)
       select $1, $2, $3, auth.uid(), m.created_at, m.id from public.messages m where m.workspace_id = $1 and m.id = $4
       on conflict (workspace_id, conversation_id, user_id) do update set read_through_at = excluded.read_through_at, read_through_id = excluded.read_through_id
       where public.read_receipts.read_through_at < excluded.read_through_at`,
      [wid, aid, meta.conversationId, v.messageId],
    );
    await readDirectNotifications(tx, wid, aid, meta.conversationId); // D-253
    const r = await tx.query<{ read_through_id: string }>(
      'select read_through_id from public.read_receipts where workspace_id = $1 and conversation_id = $2 and user_id = auth.uid()',
      [wid, meta.conversationId],
    );
    return { status: 200, body: { readThroughId: r.rows[0]!.read_through_id } };
  });
}

// ---------- Fil de groupe ----------

/** D-249 : le message cité appartient au même groupe. */
async function teamReply(tx: Tx, wid: string, tid: string, replyToId: string | null): Promise<string | null> {
  if (!replyToId) return null;
  const m = await tx.query('select 1 from public.team_messages where workspace_id = $1 and team_id = $2 and id = $3', [wid, tid, replyToId]);
  if (!m.rows[0]) throw invalid([{ path: 'replyToId', rule: 'Message introuvable' }]);
  return replyToId;
}

async function insertTeam(tx: Tx, wid: string, tid: string, who: { role: 'coach' | 'athlete'; name: string }, body: string, voice: { id: string; s: number } | null, replyToId: string | null = null): Promise<MessageItem> {
  const r = await tx.query<{ id: string; created_at: Date }>(
    `insert into public.team_messages(workspace_id, team_id, sender_id, sender_name, sender_role, body, voice_id, voice_duration_s, reply_to_id)
     values ($1, $2, auth.uid(), $3, $4, $5, $6, $7, $8) returning id, created_at`,
    [wid, tid, who.name, who.role, body, voice?.id ?? null, voice?.s ?? null, replyToId],
  );
  const m = r.rows[0]!;
  await tx.query(
    `insert into public.team_reads(workspace_id, team_id, user_id, read_through_at)
     select $1, $2, auth.uid(), created_at from public.team_messages where workspace_id = $1 and id = $3
     on conflict (workspace_id, team_id, user_id) do update set read_through_at = excluded.read_through_at`,
    [wid, tid, m.id],
  );
  await readTeamNotifications(tx, wid, tid); // D-253
  await notifyTeam(tx, wid, tid, m.id); // D-076 : sans contenu, dans l’application seulement
  return { id: m.id, createdAt: new Date(m.created_at).toISOString(), body, mine: true, voiceId: voice?.id ?? null, voiceDurationS: voice?.s ?? null, senderName: who.name };
}

/** Annonce d’une séance de groupe (D-049), dans la transaction de la publication. */
export async function announceToTeam(tx: Tx, wid: string, tid: string, body: string): Promise<string> {
  const who = await teamAccess(tx, wid, tid);
  if (who.role !== 'coach') throw notVisible();
  return (await insertTeam(tx, wid, tid, who, body, null)).id;
}

/** sendTeamMessage · CA : message au groupe, lu par le coach et les élèves membres. */
export async function sendTeamMessage(meta: Meta & { teamId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<SendBody>(sendMessageSchema, body);
  if (v.replyToFeedbackId) throw invalid([{ path: 'replyToFeedbackId', rule: 'Retour introuvable' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const who = await teamAccess(tx, wid, meta.teamId);
    const replyToId = await teamReply(tx, wid, meta.teamId, v.replyToId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'team.message', key: meta.idempotencyKey, body: { tid: meta.teamId, ...v } }, async () => {
      const item = await insertTeam(tx, wid, meta.teamId, who, v.body, null, replyToId);
      await audit(tx, wid, meta.actorId, 'team.message', item.id, meta.requestId);
      return { status: 200, body: { item } };
    });
  });
}

/** saveTeamReceipt · CA : lu jusqu’à ce message du groupe. */
export async function saveTeamReceipt(meta: Meta & { teamId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ messageId: string }>(receiptSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await teamAccess(tx, wid, meta.teamId);
    const m = await tx.query('select 1 from public.team_messages where workspace_id = $1 and team_id = $2 and id = $3', [wid, meta.teamId, v.messageId]);
    if (!m.rows[0]) throw notVisible();
    await tx.query(
      `insert into public.team_reads(workspace_id, team_id, user_id, read_through_at)
       select $1, $2, auth.uid(), created_at from public.team_messages where workspace_id = $1 and id = $3
       on conflict (workspace_id, team_id, user_id) do update set read_through_at = excluded.read_through_at
       where public.team_reads.read_through_at < excluded.read_through_at`,
      [wid, meta.teamId, v.messageId],
    );
    await readTeamNotifications(tx, wid, meta.teamId); // D-253
    return { status: 200, body: { readThroughId: v.messageId } };
  });
}

// ---------- Vocaux ----------

function checkVoice(bytes: Uint8Array, seconds: number) {
  if (!bytes.length) throw invalid([{ path: 'voice', rule: 'Enregistrement vide' }]);
  if (bytes.length > VOICE_MAX_BYTES) throw invalid([{ path: 'voice', rule: 'Vocal trop lourd (3 Mio au plus)' }]);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > VOICE_MAX_SECONDS) throw invalid([{ path: 'voice', rule: 'Vocal de 3 minutes au plus' }]);
  const type = detectAudioType(bytes);
  if (!type) throw invalid([{ path: 'voice', rule: 'Format audio non reconnu' }]);
  return type;
}

async function storeVoice(tx: Tx, wid: string, type: string, bytes: Uint8Array, seconds: number): Promise<{ id: string; s: number }> {
  const r = await tx.query<{ id: string }>(
    'insert into public.voice_clips(workspace_id, sender_id, content_type, bytes, duration_s) values ($1, auth.uid(), $2, $3, $4) returning id',
    [wid, type, Buffer.from(bytes), seconds],
  );
  return { id: r.rows[0]!.id, s: seconds };
}

/** sendVoice · CA : vocal dans le fil privé (3 minutes au plus). */
export async function sendVoice(meta: { actorId: string; requestId: string; workspaceId: string; conversationId: string; seconds: number; replyToId?: string | null; replyToFeedbackId?: string | null }, bytes: Uint8Array): Promise<StoredResponse> {
  const type = checkVoice(bytes, meta.seconds);
  const replyToId = parseReplyParam(meta.replyToId);
  const replyToFeedbackId = parseReplyParam(meta.replyToFeedbackId, 'replyToFeedbackId');
  if (replyToId && replyToFeedbackId) throw invalid([{ path: 'replyToId', rule: 'Une seule réponse à la fois' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const aid = await conversationAthlete(tx, wid, meta.conversationId);
    const reply = await directReply(tx, wid, aid, meta.conversationId, { replyToId, replyToFeedbackId });
    const voice = await storeVoice(tx, wid, type, bytes, meta.seconds);
    const item = await insertDirect(tx, wid, aid, meta.conversationId, `🎤 Message vocal (${formatVoiceDuration(meta.seconds)})`, voice, null, null, reply);
    await audit(tx, wid, meta.actorId, 'message.voice', item.id, meta.requestId);
    return { status: 200, body: { item } };
  });
}

/** sendTeamVoice · CA : vocal dans le fil d’un groupe. */
export async function sendTeamVoice(meta: { actorId: string; requestId: string; workspaceId: string; teamId: string; seconds: number; replyToId?: string | null }, bytes: Uint8Array): Promise<StoredResponse> {
  const type = checkVoice(bytes, meta.seconds);
  const replyParam = parseReplyParam(meta.replyToId);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const who = await teamAccess(tx, wid, meta.teamId);
    const replyToId = await teamReply(tx, wid, meta.teamId, replyParam);
    const voice = await storeVoice(tx, wid, type, bytes, meta.seconds);
    const item = await insertTeam(tx, wid, meta.teamId, who, `🎤 Message vocal (${formatVoiceDuration(meta.seconds)})`, voice, replyToId);
    await audit(tx, wid, meta.actorId, 'team.voice', item.id, meta.requestId);
    return { status: 200, body: { item } };
  });
}

function parseReplyParam(v: string | null | undefined, path = 'replyToId'): string | null {
  const p = replyParamSchema.safeParse(v || null);
  if (!p.success) throw invalid([{ path, rule: path === 'replyToId' ? 'Message introuvable' : 'Retour introuvable' }]);
  return p.data;
}

// ---------- Modifier un message envoyé (décision 2026-12-30-modifier-un-message) ----------

/**
 * Seul l’auteur corrige son message, et seulement un texte : ni vocal, ni annonce de rendez-vous. Pas de nouvelle
 * notification ; le fil dit « Modifié » aux deux personnes. L’ancien texte n’est pas gardé.
 */
async function editBody(tx: Tx, table: 'messages' | 'team_messages', where: { wid: string; thread: string; mid: string }, body: string): Promise<{ id: string; body: string; editedAt: string | null }> {
  const [thread, plain] = table === 'messages' ? ['conversation_id', 'voice_id is null and appointment_id is null'] : ['team_id', 'voice_id is null'];
  const m = (await tx.query<{ mine: boolean; plain: boolean; same: boolean; edited_at: Date | null }>(
    `select (sender_id = auth.uid()) is true as mine, (${plain}) as plain, body = $4 as same, edited_at from public.${table} where workspace_id = $1 and ${thread} = $2 and id = $3 for update`,
    [where.wid, where.thread, where.mid, body],
  )).rows[0];
  if (!m) throw notVisible();
  if (!m.mine || !m.plain) throw new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', m.mine ? 'Seul un message écrit se modifie.' : 'Seule la personne qui a écrit ce message peut le modifier.');
  if (m.same) return { id: where.mid, body, editedAt: m.edited_at ? new Date(m.edited_at).toISOString() : null };
  const r = await tx.query<{ edited_at: Date }>(`update public.${table} set body = $3, edited_at = now() where workspace_id = $1 and id = $2 returning edited_at`, [where.wid, where.mid, body]);
  return { id: where.mid, body, editedAt: new Date(r.rows[0]!.edited_at).toISOString() };
}

/** editMessage · CA : corriger un de ses messages du fil privé. */
export async function editMessage(meta: Meta & { conversationId: string; messageId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ body: string }>(editMessageSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await conversationAthlete(tx, wid, meta.conversationId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'message.edit', key: meta.idempotencyKey, body: { mid: meta.messageId, ...v } }, async () => {
      const item = await editBody(tx, 'messages', { wid, thread: meta.conversationId, mid: meta.messageId }, v.body);
      await audit(tx, wid, meta.actorId, 'message.edit', item.id, meta.requestId);
      return { status: 200, body: item };
    });
  });
}

/** editTeamMessage · CA : corriger un de ses messages au groupe. */
export async function editTeamMessage(meta: Meta & { teamId: string; messageId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ body: string }>(editMessageSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await teamAccess(tx, wid, meta.teamId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'team.message_edit', key: meta.idempotencyKey, body: { mid: meta.messageId, ...v } }, async () => {
      const item = await editBody(tx, 'team_messages', { wid, thread: meta.teamId, mid: meta.messageId }, v.body);
      await audit(tx, wid, meta.actorId, 'team.message_edit', item.id, meta.requestId);
      return { status: 200, body: item };
    });
  });
}

// ---------- Réactions (D-249) ----------

/** reactMessage · CA : réagir d’un emoji à un message du fil privé, le remplacer ou le retirer (emoji null). */
export async function reactMessage(meta: Meta & { conversationId: string; messageId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ emoji: string | null }>(reactionSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const aid = await conversationAthlete(tx, wid, meta.conversationId);
    const m = await tx.query('select 1 from public.messages where workspace_id = $1 and conversation_id = $2 and id = $3', [wid, meta.conversationId, meta.messageId]);
    if (!m.rows[0]) throw notVisible();
    if (v.emoji) {
      await tx.query(
        `insert into public.message_reactions(workspace_id, athlete_id, message_id, user_id, emoji) values ($1, $2, $3, auth.uid(), $4)
         on conflict (workspace_id, message_id, user_id) do update set emoji = excluded.emoji, created_at = now()`,
        [wid, aid, meta.messageId, v.emoji],
      );
    } else {
      await tx.query('delete from public.message_reactions where workspace_id = $1 and message_id = $2 and user_id = auth.uid()', [wid, meta.messageId]);
    }
    return { status: 200, body: { emoji: v.emoji } };
  });
}

/** reactTeamMessage · CA : réagir d’un emoji à un message du groupe, le remplacer ou le retirer (emoji null). */
export async function reactTeamMessage(meta: Meta & { teamId: string; messageId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ emoji: string | null }>(reactionSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await teamAccess(tx, wid, meta.teamId);
    const m = await tx.query('select 1 from public.team_messages where workspace_id = $1 and team_id = $2 and id = $3', [wid, meta.teamId, meta.messageId]);
    if (!m.rows[0]) throw notVisible();
    if (v.emoji) {
      await tx.query(
        `insert into public.team_message_reactions(workspace_id, team_id, message_id, user_id, emoji) values ($1, $2, $3, auth.uid(), $4)
         on conflict (workspace_id, message_id, user_id) do update set emoji = excluded.emoji, created_at = now()`,
        [wid, meta.teamId, meta.messageId, v.emoji],
      );
    } else {
      await tx.query('delete from public.team_message_reactions where workspace_id = $1 and message_id = $2 and user_id = auth.uid()', [wid, meta.messageId]);
    }
    return { status: 200, body: { emoji: v.emoji } };
  });
}
