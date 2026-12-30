import { randomUUID } from 'node:crypto';
import { todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { SEED_WORKOUTS } from './db/seed';
import { AppError } from './errors';
import { editMessage, editTeamMessage, openConversation, reactMessage, reactTeamMessage, saveReceipt, saveTeamReceipt, sendMessage, sendTeamMessage, sendTeamVoice, sendVoice } from './commands/messages';
import { toUi } from './repo/message-format';
import { createTeam, setTeamMember } from './commands/portfolio';
import { createAppointment, updateAppointment } from './commands/tasks';
import { athleteInbox, coachInbox, directThread, readVoice, teamThread } from './repo/messages';
import { openReviews, pendingReviewsByAthlete } from './repo/coach';
import { home } from './repo/portfolio';

// Messagerie (D-033) : droits, non-lus, suivi « répondre », fils de groupe et vocaux.

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
async function codeOf(p: Promise<unknown>) {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
}
const body = (r: { body: unknown }) => r.body as { id?: string; item: { id: string; voiceId?: string | null } };
const webm = () => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...Array.from({ length: 60 }, (_, i) => i)]);
const today = todayIn(TIME_ZONE);

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('fil privé coach élève', () => {
  let cid = '';

  it('un seul fil par élève, ouvert par le coach ou par l’élève ; personne d’autre', async () => {
    cid = body(await openConversation({ ...meta(USERS.marine), athleteId: ATHLETES.camille })).id!;
    expect(body(await openConversation({ ...meta(USERS.camille), athleteId: ATHLETES.camille })).id).toBe(cid);
    expect(await codeOf(openConversation({ ...meta(USERS.noah), athleteId: ATHLETES.camille }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(openConversation({ ...meta(USERS.hugo), athleteId: ATHLETES.camille }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('message de l’élève : non lu chez le coach, suivi « répondre » ouvert puis fermé par la réponse', async () => {
    const m = await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: '  Ma séance de demain peut-elle passer au soir ?  ' });
    expect(body(m).item).toMatchObject({ body: 'Ma séance de demain peut-elle passer au soir ?', mine: true });
    expect((await coachInbox(USERS.marine, WORKSPACE_A)).find((e) => e.id === ATHLETES.camille)?.unread).toBe(1);
    let h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.filter((t) => t.rule === 'message_reply' && t.athlete?.id === ATHLETES.camille)).toHaveLength(1);
    await saveReceipt({ ...meta(USERS.marine), conversationId: cid }, { messageId: body(m).item.id });
    expect((await coachInbox(USERS.marine, WORKSPACE_A)).find((e) => e.id === ATHLETES.camille)?.unread).toBe(0);
    await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'Oui, sans problème.' });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.rule === 'message_reply' && t.athlete?.id === ATHLETES.camille)).toBe(false);
    const thread = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(thread?.messages.map((x) => [x.mine, x.fromCoach])).toEqual([[true, false], [false, true]]);
    expect((await athleteInbox(USERS.camille, WORKSPACE_A, ATHLETES.camille))[0]?.unread).toBe(1);
  });

  it('lecture exacte à la microseconde : le dernier message lu ne reste pas « non lu »', async () => {
    const m = body(await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'Horodatage fin' }));
    const db = await getDb();
    await db.query(`update public.messages set created_at = date_trunc('second', now()) + interval '1 hour 0.123456 second' where id = $1`, [m.item.id]);
    await saveReceipt({ ...meta(USERS.camille), conversationId: cid }, { messageId: m.item.id });
    expect((await athleteInbox(USERS.camille, WORKSPACE_A, ATHLETES.camille))[0]?.unread).toBe(0);
  });

  it('un tiers ne lit ni n’écrit dans le fil ; message vide refusé', async () => {
    expect(await codeOf(sendMessage({ ...meta(USERS.noah), conversationId: cid }, { body: 'coucou' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: '   ' }))).toBe('INVALID_FIELDS');
    expect((await directThread(USERS.noah, WORKSPACE_A, ATHLETES.camille))).toBeNull();
  });

  it('vocal : format reconnu, 3 minutes au plus, écoute réservée au fil', async () => {
    const v = body(await sendVoice({ ...meta(USERS.marine), conversationId: cid, seconds: 42 }, webm())).item;
    expect(v.voiceId).toBeTruthy();
    expect((await readVoice(USERS.camille, WORKSPACE_A, v.voiceId!))?.type).toBe('audio/webm');
    expect(await readVoice(USERS.noah, WORKSPACE_A, v.voiceId!)).toBeNull();
    expect(await readVoice(USERS.hugo, WORKSPACE_A, v.voiceId!)).toBeNull();
    expect(await codeOf(sendVoice({ ...meta(USERS.marine), conversationId: cid, seconds: 200 }, webm()))).toBe('INVALID_FIELDS');
    expect(await codeOf(sendVoice({ ...meta(USERS.marine), conversationId: cid, seconds: 10 }, new Uint8Array(40).fill(7)))).toBe('INVALID_FIELDS');
  });
});

describe('fil de groupe', () => {
  let tid = '';

  it('le coach et les élèves membres échangent ; noms signés ; un non-membre n’y a pas accès', async () => {
    tid = body(await createTeam(meta(USERS.marine), { name: 'Sortie du dimanche' })).id!;
    await setTeamMember({ ...meta(USERS.marine), teamId: tid, athleteId: ATHLETES.camille }, true);
    await sendTeamMessage({ ...meta(USERS.marine), teamId: tid }, { body: 'Rendez-vous dimanche 9 h au parc.' });
    expect(await codeOf(sendTeamMessage({ ...meta(USERS.noah), teamId: tid }, { body: 'Je viens !' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await teamThread(USERS.noah, WORKSPACE_A, tid)).toBeNull();
    await setTeamMember({ ...meta(USERS.marine), teamId: tid, athleteId: ATHLETES.noah }, true);
    const n = body(await sendTeamMessage({ ...meta(USERS.noah), teamId: tid }, { body: 'Je viens !' }));
    const seen = await teamThread(USERS.camille, WORKSPACE_A, tid);
    expect(seen?.messages.map((m) => m.senderName)).toEqual(['Marine Roy', 'Noah Dubois']);
    expect(seen?.members).toBeNull();
    expect((await athleteInbox(USERS.camille, WORKSPACE_A, ATHLETES.camille)).find((e) => e.id === tid)?.unread).toBe(2);
    await saveTeamReceipt({ ...meta(USERS.camille), teamId: tid }, { messageId: n.item.id });
    expect((await athleteInbox(USERS.camille, WORKSPACE_A, ATHLETES.camille)).find((e) => e.id === tid)?.unread).toBe(0);
    expect(await codeOf(sendTeamMessage({ ...meta(USERS.lea), teamId: tid }, { body: 'x' }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('message d’un élève au groupe → « Répondre au groupe » dans le Planning ; vocal de groupe', async () => {
    let h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.rule === 'message_reply' && t.team?.id === tid)).toBe(true);
    const v = body(await sendTeamVoice({ ...meta(USERS.marine), teamId: tid, seconds: 15 }, webm())).item;
    expect((await readVoice(USERS.noah, WORKSPACE_A, v.voiceId!))?.type).toBe('audio/webm');
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.rule === 'message_reply' && t.team?.id === tid)).toBe(false);
    // Retiré du groupe : plus d’accès au fil ni aux vocaux.
    await setTeamMember({ ...meta(USERS.marine), teamId: tid, athleteId: ATHLETES.noah }, false);
    expect(await teamThread(USERS.noah, WORKSPACE_A, tid)).toBeNull();
    expect(await readVoice(USERS.noah, WORKSPACE_A, v.voiceId!)).toBeNull();
  });
});

describe('rendez-vous annoncé dans la conversation (D-034)', () => {
  it('sans case cochée : rien dans le fil ; cochée : carte visible par l’élève, sans la préparation ; annulation annoncée', async () => {
    const base = { athleteId: ATHLETES.noah, title: 'Bilan du mois', kind: 'video', startsLocal: '2026-12-03T18:30', timeZone: TIME_ZONE, durationMin: 30,
      videoUrl: 'https://meet.jit.si/CoachOS-abc', prepNotes: 'Parler du seuil' };
    const silent = await createAppointment(meta(USERS.marine), base);
    expect((silent.body as { messageId: string | null }).messageId).toBeNull();
    expect((await directThread(USERS.noah, WORKSPACE_A, ATHLETES.noah))?.messages.some((m) => m.appointment)).toBe(false);

    const loud = await createAppointment(meta(USERS.marine), { ...base, notify: true });
    const item = (loud.body as { item: { id: string } }).item;
    const seen = await directThread(USERS.noah, WORKSPACE_A, ATHLETES.noah);
    const card = seen?.messages.find((m) => m.appointment)?.appointment;
    expect(card).toMatchObject({ id: item.id, title: 'Bilan du mois', kind: 'video', videoUrl: 'https://meet.jit.si/CoachOS-abc', status: 'planned', durationMin: 30 });
    expect(JSON.stringify(seen)).not.toContain('Parler du seuil');
    expect(seen?.messages.at(-1)?.body).toContain('📅 Appel vidéo prévu');
    // Un tiers ne voit ni le fil ni la carte.
    expect(await directThread(USERS.camille, WORKSPACE_A, ATHLETES.noah)).toBeNull();

    await updateAppointment({ ...meta(USERS.marine), appointmentId: item.id }, { expectedRevision: 1, status: 'canceled', notify: true });
    const after = await directThread(USERS.noah, WORKSPACE_A, ATHLETES.noah);
    expect(after?.messages.at(-1)?.body).toContain('❌ Appel vidéo annulé');
    expect(after?.messages.filter((m) => m.appointment?.id === item.id).every((m) => m.appointment?.status === 'canceled')).toBe(true);
  });
});

describe('compte à la fois coach et élève (cas de recette du fondateur)', () => {
  it('son message de coach ne crée pas « Répondre au message » et reste affiché comme venant du coach', async () => {
    const db = await getDb();
    const r = await db.query<{ id: string }>(
      `insert into public.athletes(workspace_id, display_name, time_zone, state, user_id) values ($1, 'Moi-même', $2, 'active', $3) returning id`,
      [WORKSPACE_A, TIME_ZONE, USERS.marine],
    );
    const self = r.rows[0]!.id;
    await db.query('insert into public.coach_assignments(workspace_id, athlete_id, coach_id) values ($1, $2, $3)', [WORKSPACE_A, self, USERS.marine]);
    const cid = body(await openConversation({ ...meta(USERS.marine), athleteId: self })).id!;
    await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'salut' });
    const h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.rule === 'message_reply' && t.athlete?.id === self)).toBe(false);
    expect((await directThread(USERS.marine, WORKSPACE_A, self))?.messages.at(-1)?.fromCoach).toBe(true);
  });
});

describe('message à propos d’une séance et retours dans la conversation (D-036)', () => {
  it('le message cite la séance ; le fil montre aussi les retours ; un brouillon ne peut pas être cité par l’élève', async () => {
    const cid = body(await openConversation({ ...meta(USERS.camille), athleteId: ATHLETES.camille })).id!;
    await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'On en parle ?', workoutId: SEED_WORKOUTS.camilleYesterday });
    const t = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(t?.messages.find((m) => m.body === 'On en parle ?')?.workout).toMatchObject({ id: SEED_WORKOUTS.camilleYesterday, title: 'Endurance fondamentale' });
    expect(Array.isArray(t?.feedbacks)).toBe(true);
    expect(await codeOf(sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Et celle-ci ?', workoutId: SEED_WORKOUTS.camilleDraft }))).toBe('INVALID_FIELDS');
    expect(await codeOf(sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Et celle de Noah ?', workoutId: SEED_WORKOUTS.noahToday }))).toBe('INVALID_FIELDS');
  });
});

describe('messages et retours dans la même boîte (D-272)', () => {
  it('le coach lit dans le fil de quoi traiter le retour ; l’élève n’a ni le cas de revue ni ceux des autres ; un coach d’ailleurs ne voit rien', async () => {
    const coach = await directThread(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    const fb = coach!.feedbacks.find((f) => f.workout.id === SEED_WORKOUTS.camilleYesterday)!;
    expect(typeof fb.revision).toBe('number');
    // La boîte : les retours à traiter par élève, les mêmes que la file.
    const pending = await pendingReviewsByAthlete(USERS.marine, WORKSPACE_A);
    const queue = await openReviews(USERS.marine, WORKSPACE_A);
    expect(pending.total).toBe(queue.length);
    expect([...pending.byAthlete.values()].reduce((n, x) => n + x.count, 0)).toBe(queue.length);
    for (const r of queue.filter((x) => x.athleteId === ATHLETES.camille)) expect(coach!.feedbacks.some((f) => f.reviewId === r.id && !f.reviewed)).toBe(true);
    // L’élève lit son fil sans le cas de revue de son coach.
    const mine = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(mine!.feedbacks.every((f) => f.reviewId == null)).toBe(true);
    // Un coach d’un autre espace : ni fil, ni file.
    expect(await directThread(USERS.hugo, WORKSPACE_A, ATHLETES.camille)).toBeNull();
    expect((await pendingReviewsByAthlete(USERS.hugo, WORKSPACE_A)).total).toBe(0);
  });
});

describe('répondre à un message, réagir, « Vu » (D-249)', () => {
  it('fil privé : réponse au message ou au retour du même élève ; un autre fil ou un autre élève est refusé', async () => {
    const cid = body(await openConversation({ ...meta(USERS.camille), athleteId: ATHLETES.camille })).id!;
    const q = body(await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Je fais la corrida de Gerpinnes le 19/12.' })).item;
    const r = body(await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'C’est noté !', replyToId: q.id })).item;
    let t = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    const fb = t!.feedbacks[0]!;
    await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'Bravo pour ce retour', replyToFeedbackId: fb.id });
    t = await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(t!.messages.find((m) => m.id === r.id)?.replyToId).toBe(q.id);
    // Citations résolues pour l’affichage : nom, extrait, séance du retour cité.
    const ui = toUi(t!.messages, TIME_ZONE, { feedbacks: t!.feedbacks, feedbackAuthor: { name: 'Camille', mine: true }, coachName: 'Marine', seenThroughAt: t!.seenThroughAt ?? null });
    expect(ui.find((m) => m.id === r.id)?.replyTo).toMatchObject({ anchor: q.id, name: 'Toi', mine: true, excerpt: 'Je fais la corrida de Gerpinnes le 19/12.' });
    const toFb = ui.find((m) => m.body === 'Bravo pour ce retour');
    expect(toFb?.replyTo).toMatchObject({ anchor: `fb-${fb.id}`, mine: true, label: expect.stringContaining('Endurance fondamentale'), excerpt: 'Jambes un peu lourdes au départ.' });
    expect(ui.find((m) => m.event)?.mine).toBe(true);
    // Deux cibles à la fois, ou une cible d’un autre fil : refus.
    expect(await codeOf(sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'x', replyToId: q.id, replyToFeedbackId: fb.id }))).toBe('INVALID_FIELDS');
    const other = body(await openConversation({ ...meta(USERS.noah), athleteId: ATHLETES.noah })).id!;
    const n = body(await sendMessage({ ...meta(USERS.noah), conversationId: other }, { body: 'Salut' })).item;
    expect(await codeOf(sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'x', replyToId: n.id }))).toBe('INVALID_FIELDS');
    expect(await codeOf(sendMessage({ ...meta(USERS.noah), conversationId: other }, { body: 'x', replyToFeedbackId: fb.id }))).toBe('INVALID_FIELDS');
    // Vocal en réponse.
    const v = body(await sendVoice({ ...meta(USERS.camille), conversationId: cid, seconds: 4, replyToId: r.id }, webm())).item;
    expect((await directThread(USERS.marine, WORKSPACE_A, ATHLETES.camille))!.messages.find((m) => m.id === v.id)?.replyToId).toBe(r.id);
    expect(await codeOf(sendVoice({ ...meta(USERS.camille), conversationId: cid, seconds: 4, replyToId: 'pas-un-id' }, webm()))).toBe('INVALID_FIELDS');
  });

  it('réactions : une par personne, remplacée ou retirée ; réservée au fil ; emoji inconnu refusé', async () => {
    const cid = body(await openConversation({ ...meta(USERS.camille), athleteId: ATHLETES.camille })).id!;
    const q = body(await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Premier 10 km !' })).item;
    await reactMessage({ ...meta(USERS.marine), conversationId: cid, messageId: q.id }, { emoji: '❤️' });
    await reactMessage({ ...meta(USERS.camille), conversationId: cid, messageId: q.id }, { emoji: '❤️' });
    let m = (await directThread(USERS.marine, WORKSPACE_A, ATHLETES.camille))!.messages.find((x) => x.id === q.id)!;
    expect(m.reactions).toEqual([{ emoji: '❤️', count: 2, mine: true }]);
    await reactMessage({ ...meta(USERS.marine), conversationId: cid, messageId: q.id }, { emoji: '🔥' });
    m = (await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille))!.messages.find((x) => x.id === q.id)!;
    expect(m.reactions).toEqual([{ emoji: '❤️', count: 1, mine: true }, { emoji: '🔥', count: 1, mine: false }]);
    await reactMessage({ ...meta(USERS.camille), conversationId: cid, messageId: q.id }, { emoji: null });
    m = (await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille))!.messages.find((x) => x.id === q.id)!;
    expect(m.reactions).toEqual([{ emoji: '🔥', count: 1, mine: false }]);
    expect(await codeOf(reactMessage({ ...meta(USERS.noah), conversationId: cid, messageId: q.id }, { emoji: '👍' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(reactMessage({ ...meta(USERS.hugo), conversationId: cid, messageId: q.id }, { emoji: '👍' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(reactMessage({ ...meta(USERS.marine), conversationId: cid, messageId: q.id }, { emoji: '💩' }))).toBe('INVALID_FIELDS');
    const other = body(await openConversation({ ...meta(USERS.noah), athleteId: ATHLETES.noah })).id!;
    expect(await codeOf(reactMessage({ ...meta(USERS.noah), conversationId: other, messageId: q.id }, { emoji: '👍' }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('« Vu » : le dernier message envoyé passe de « Envoyé » à « Vu » quand l’autre l’a lu', async () => {
    // Fil de Noah : celui de Camille porte un message daté dans le futur (test d’horodatage plus haut).
    const cid = body(await openConversation({ ...meta(USERS.noah), athleteId: ATHLETES.noah })).id!;
    const q = body(await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'Bien reçu ?' })).item;
    const seen = async () => {
      const t = (await directThread(USERS.marine, WORKSPACE_A, ATHLETES.noah))!;
      return toUi(t.messages, TIME_ZONE, { feedbacks: t.feedbacks, seenThroughAt: t.seenThroughAt ?? null }).find((m) => m.id === q.id)?.seen;
    };
    expect(await seen()).toBe(false);
    await saveReceipt({ ...meta(USERS.noah), conversationId: cid }, { messageId: q.id });
    expect(await seen()).toBe(true);
  });

  it('groupe : réponse et réaction entre membres ; un non-membre ne réagit pas', async () => {
    const tid = body(await createTeam(meta(USERS.marine), { name: 'Corrida de Noël' })).id!;
    await setTeamMember({ ...meta(USERS.marine), teamId: tid, athleteId: ATHLETES.camille }, true);
    const a = body(await sendTeamMessage({ ...meta(USERS.marine), teamId: tid }, { body: 'Qui vient samedi ?' })).item;
    const b = body(await sendTeamMessage({ ...meta(USERS.camille), teamId: tid }, { body: 'Moi !', replyToId: a.id })).item;
    await reactTeamMessage({ ...meta(USERS.marine), teamId: tid, messageId: b.id }, { emoji: '👍' });
    const t = (await teamThread(USERS.camille, WORKSPACE_A, tid))!;
    expect(t.messages.find((m) => m.id === b.id)).toMatchObject({ replyToId: a.id, reactions: [{ emoji: '👍', count: 1, mine: false }] });
    const ui = toUi(t.messages, TIME_ZONE);
    expect(ui.find((m) => m.id === b.id)?.replyTo).toMatchObject({ anchor: a.id, name: 'Marine Roy', excerpt: 'Qui vient samedi ?' });
    expect(await codeOf(reactTeamMessage({ ...meta(USERS.noah), teamId: tid, messageId: b.id }, { emoji: '👍' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(sendTeamMessage({ ...meta(USERS.camille), teamId: tid }, { body: 'x', replyToFeedbackId: randomUUID() }))).toBe('INVALID_FIELDS');
    const other = body(await createTeam(meta(USERS.marine), { name: 'Autre groupe' })).id!;
    expect(await codeOf(sendTeamMessage({ ...meta(USERS.marine), teamId: other }, { body: 'x', replyToId: a.id }))).toBe('INVALID_FIELDS');
  });

  it('modifier un message envoyé : l’auteur seul, un texte seulement, « Modifié » pour les deux, sans nouvelle alerte', async () => {
    const cid = body(await openConversation({ ...meta(USERS.camille), athleteId: ATHLETES.camille })).id!;
    const q = body(await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'Rendez-vous à 18h' })).item;
    const alerts = async () => (await (await getDb()).query<{ n: number; c: number }>(`select count(*)::int as n, coalesce(sum(item_count), 0)::int as c from public.notifications where workspace_id = $1 and user_id = $2 and kind = 'message'`, [WORKSPACE_A, USERS.camille])).rows[0];
    const before = await alerts();
    const edit = (user: string, mid: string, text: string, conversationId = cid) => editMessage({ ...meta(user), conversationId, messageId: mid }, { body: text });
    const r = (await edit(USERS.marine, q.id, '  Rendez-vous à 19h  ')).body as { body: string; editedAt: string | null };
    expect(r).toMatchObject({ body: 'Rendez-vous à 19h' });
    expect(r.editedAt).not.toBeNull();
    expect(await alerts()).toEqual(before);
    for (const user of [USERS.camille, USERS.marine]) {
      const t = (await directThread(user, WORKSPACE_A, ATHLETES.camille))!;
      expect(t.messages.find((m) => m.id === q.id)).toMatchObject({ body: 'Rendez-vous à 19h', edited: true });
      expect(toUi(t.messages, TIME_ZONE).find((m) => m.id === q.id)?.edited).toBe(true);
    }
    // Même texte : rien ne change, pas de « Modifié » pour rien.
    const same = body(await sendMessage({ ...meta(USERS.marine), conversationId: cid }, { body: 'À samedi' })).item;
    expect((await edit(USERS.marine, same.id, 'À samedi')).body).toMatchObject({ editedAt: null });
    // Jamais le message d’un autre, ni depuis un autre fil, ni un vocal, ni un texte vide.
    expect(await codeOf(edit(USERS.camille, q.id, 'x'))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    expect(await codeOf(edit(USERS.noah, q.id, 'x'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(edit(USERS.hugo, q.id, 'x'))).toBe('RESOURCE_NOT_VISIBLE');
    const other = body(await openConversation({ ...meta(USERS.noah), athleteId: ATHLETES.noah })).id!;
    expect(await codeOf(edit(USERS.marine, q.id, 'x', other))).toBe('RESOURCE_NOT_VISIBLE');
    const v = body(await sendVoice({ ...meta(USERS.marine), conversationId: cid, seconds: 4 }, webm())).item;
    expect(await codeOf(edit(USERS.marine, v.id, 'x'))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    expect(await codeOf(edit(USERS.marine, q.id, '   '))).toBe('INVALID_FIELDS');
    expect((await directThread(USERS.camille, WORKSPACE_A, ATHLETES.camille))!.messages.find((m) => m.id === q.id)?.body).toBe('Rendez-vous à 19h');
  });

  it('modifier un message au groupe : l’auteur membre seul ; un autre membre ou un non-membre, non', async () => {
    const tid = body(await createTeam(meta(USERS.marine), { name: 'Groupe des corrections' })).id!;
    await setTeamMember({ ...meta(USERS.marine), teamId: tid, athleteId: ATHLETES.camille }, true);
    const a = body(await sendTeamMessage({ ...meta(USERS.camille), teamId: tid }, { body: 'Je viens samdi' })).item;
    const edit = (user: string) => editTeamMessage({ ...meta(user), teamId: tid, messageId: a.id }, { body: 'Je viens samedi' });
    expect(await codeOf(edit(USERS.marine))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    expect(await codeOf(edit(USERS.noah))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(edit(USERS.camille))).toBe('OK');
    expect((await teamThread(USERS.marine, WORKSPACE_A, tid))!.messages.find((m) => m.id === a.id)).toMatchObject({ body: 'Je viens samedi', edited: true });
  });
});
