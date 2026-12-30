import { randomUUID } from 'node:crypto';
import webpush from 'web-push';
import { todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb, type Db } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { AppError } from './errors';
import { openConversation, sendMessage } from './commands/messages';
import { markAllNotificationsRead } from './commands/notifications';
import { cleanVapidKey, cleanVapidSubject, countMyPushDevices, deletePushSubscription, flushPushNotifications, publicVapidKey, pushConfigured, savePushSubscription, setPushSender, testPushSubscription, vapidState, type PushTarget } from './commands/push';
import { createWorkout, publishWorkouts } from './commands/workouts';

// D-118 · Rappels push : abonnement par appareil, rappel à la création d’une notification, appareil disparu oublié.

let db: Db;
const sent: { endpoint: string; payload: { title: string; body: string; url: string; tag: string } }[] = [];
const ORIGIN = 'https://coachos.test';
const OK = 'https://push.example.test/ok';
const EXPIRED = 'https://push.example.test/expired';
const REFUSED = 'https://push.example.test/refused';
const OLD_KEY = 'https://push.example.test/ancienne-cle';
const meta = (actorId: string, extra: { athleteId?: string } = {}) => ({ actorId, workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille, idempotencyKey: randomUUID(), requestId: randomUUID(), ...extra });
const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: 'p256dh-test', auth: 'auth-test' } });

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
}
const pushState = async (userId: string, kind: string) =>
  (await db.query<{ push_state: string }>('select push_state from public.notifications where workspace_id = $1 and user_id = $2 and kind = $3 order by created_at desc limit 1', [WORKSPACE_A, userId, kind])).rows[0]?.push_state ?? null;

const sender = async (target: PushTarget, payload: string) => {
  sent.push({ endpoint: target.endpoint, payload: JSON.parse(payload) });
  if (target.endpoint === EXPIRED) throw Object.assign(new Error('gone'), { statusCode: 410 });
  if (target.endpoint === OLD_KEY) throw Object.assign(new Error('refused'), { statusCode: 403, body: '{"reason":"VapidPkHashMismatch"}' });
  if (target.endpoint === REFUSED) throw Object.assign(new Error('refused'), { statusCode: 403, body: '{"reason":"BadJwtToken"}' });
};

beforeAll(async () => {
  db = await openDatabase();
  setDb(db);
  setPushSender(sender);
});

describe('abonnement (savePushSubscription, deletePushSubscription)', () => {
  it('enregistre deux appareils pour l’élève, sans doublon au rafraîchissement', async () => {
    const a = await savePushSubscription(meta(USERS.camille), sub(OK));
    expect(a.body).toMatchObject({ devices: 1 });
    const b = await savePushSubscription(meta(USERS.camille), sub(EXPIRED));
    expect(b.body).toMatchObject({ devices: 2 });
    const again = await savePushSubscription(meta(USERS.camille), { ...sub(OK), keys: { p256dh: 'p256dh-neuf', auth: 'auth-neuf' } });
    expect(again.body).toMatchObject({ devices: 2 });
    expect(await countMyPushDevices(USERS.camille, WORKSPACE_A)).toBe(2);
    expect(await countMyPushDevices(USERS.marine, WORKSPACE_A)).toBe(0);
  });

  it('refuse une personne étrangère à l’espace et une adresse non sécurisée', async () => {
    expect(await codeOf(savePushSubscription(meta(USERS.hugo), sub(OK)))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(savePushSubscription(meta(USERS.camille), sub('http://push.example.test/clair')))).toBe('INVALID_FIELDS');
    expect(await codeOf(savePushSubscription(meta(USERS.camille), { endpoint: OK }))).toBe('INVALID_FIELDS');
  });
});

describe('réglages du serveur mal collés', () => {
  it('remet en forme les clés et l’adresse de contact, exigées sans défaut par Apple', () => {
    expect(cleanVapidKey(' "BA+c/d==" \n')).toBe('BA-c_d');
    expect(cleanVapidKey(undefined)).toBe('');
    for (const v of ['mailto:coach@exemple.be', 'mailto: <coach@exemple.be>', '"coach@exemple.be"', 'MAILTO:coach@exemple.be ']) expect(cleanVapidSubject(v)).toBe('mailto:coach@exemple.be');
    expect(cleanVapidSubject('https://coachos.example')).toBe('https://coachos.example');
    expect(cleanVapidSubject('', 'app.example')).toBe('https://app.example');
    expect(cleanVapidSubject('n’importe quoi', 'app.example')).toBe('https://app.example');
  });
});

describe('clés du serveur (panne du 30 décembre 2026)', () => {
  const pair = webpush.generateVAPIDKeys(), other = webpush.generateVAPIDKeys();
  it('dit si la paire permet d’envoyer, sans jamais rendre une clé', () => {
    expect(vapidState(pair.publicKey, pair.privateKey)).toBe('ok');
    expect(vapidState(` "${pair.publicKey}=" `, `${pair.privateKey}\n`)).toBe('ok'); // remise en forme
    expect(vapidState(pair.publicKey, '')).toBe('missing');
    expect(vapidState(pair.publicKey, pair.privateKey.slice(0, 30))).toBe('private_invalid');
    expect(vapidState(pair.publicKey, pair.publicKey)).toBe('private_invalid'); // deux fois la même clé
    expect(vapidState(pair.privateKey, pair.privateKey)).toBe('public_invalid');
    expect(vapidState(pair.publicKey, `VAPID_PRIVATE_KEY=${pair.privateKey}`)).toBe('private_invalid');
    expect(vapidState(pair.publicKey, other.privateKey)).toBe('mismatch');
  });
  it('clé privée illisible : rien n’est proposé au téléphone, et l’essai dit que le serveur est en cause', async () => {
    const before = [process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY];
    setPushSender(undefined);
    process.env.VAPID_PUBLIC_KEY = pair.publicKey; process.env.VAPID_PRIVATE_KEY = 'trop-courte';
    try {
      expect(publicVapidKey()).toBeNull();
      expect(pushConfigured()).toBe(false);
      await savePushSubscription(meta(USERS.camille), sub('https://push.example.test/cle-serveur'));
      const r = await testPushSubscription({ ...meta(USERS.camille), origin: ORIGIN }, { endpoint: 'https://push.example.test/cle-serveur' });
      expect(r.body).toEqual({ ok: false, status: null, reason: 'NotConfigured' });
      process.env.VAPID_PRIVATE_KEY = pair.privateKey;
      expect(publicVapidKey()).toBe(pair.publicKey);
      expect(pushConfigured()).toBe(true);
    } finally {
      for (const [i, k] of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].entries()) { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; }
      setPushSender(sender);
      await deletePushSubscription(meta(USERS.camille), { endpoint: 'https://push.example.test/cle-serveur' });
    }
  });
});

describe('un appareil, une personne', () => {
  it('le téléphone prévient la dernière personne qui l’a demandé, plus la précédente', async () => {
    const phone = 'https://push.example.test/telephone-prete';
    await savePushSubscription(meta(USERS.marine), sub(phone));
    const before = await countMyPushDevices(USERS.marine, WORKSPACE_A);
    await savePushSubscription(meta(USERS.camille), sub(phone));
    expect(await countMyPushDevices(USERS.marine, WORKSPACE_A)).toBe(before - 1);
    // Marine ne peut pas éteindre l’appareil de Camille, seulement le reprendre en l’activant elle-même.
    expect((await deletePushSubscription(meta(USERS.marine), { endpoint: phone })).body).toEqual({ removed: false });
    expect((await deletePushSubscription(meta(USERS.camille), { endpoint: phone })).body).toEqual({ removed: true });
  });
});

describe('essai (testPushSubscription)', () => {
  const t = (actorId: string, endpoint: string) => testPushSubscription({ ...meta(actorId), origin: ORIGIN }, { endpoint });
  it('envoie à cet appareil seulement et rapporte la réponse du service du téléphone', async () => {
    await savePushSubscription(meta(USERS.marine), sub('https://push.example.test/essai'));
    sent.length = 0;
    expect((await t(USERS.marine, 'https://push.example.test/essai')).body).toEqual({ ok: true, status: null, reason: null });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.payload.tag).toBe('test');

    await savePushSubscription(meta(USERS.marine), sub(REFUSED));
    expect((await t(USERS.marine, REFUSED)).body).toEqual({ ok: false, status: 403, reason: 'BadJwtToken' });
    await deletePushSubscription(meta(USERS.marine), { endpoint: REFUSED });
    // Abonnement fait avec une ancienne clé du serveur : oublié, et l’appareil apprend qu’il doit le refaire.
    await savePushSubscription(meta(USERS.marine), sub(OLD_KEY));
    expect((await t(USERS.marine, OLD_KEY)).body).toEqual({ ok: false, status: 410, reason: 'VapidPkHashMismatch' });
    expect((await deletePushSubscription(meta(USERS.marine), { endpoint: OLD_KEY })).body).toEqual({ removed: false });
    await deletePushSubscription(meta(USERS.marine), { endpoint: 'https://push.example.test/essai' });
  });

  it('refuse l’appareil d’un autre et une personne étrangère à l’espace', async () => {
    await savePushSubscription(meta(USERS.camille), sub('https://push.example.test/camille'));
    expect(await codeOf(t(USERS.marine, 'https://push.example.test/camille'))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(t(USERS.hugo, 'https://push.example.test/camille'))).toBe('RESOURCE_NOT_VISIBLE');
    await deletePushSubscription(meta(USERS.camille), { endpoint: 'https://push.example.test/camille' });
  });
});

describe('rappels (flushPushNotifications)', () => {
  it('une publication déclenche un rappel sans contenu ; l’appareil disparu est oublié', async () => {
    const today = todayIn(TIME_ZONE);
    const w = await createWorkout(meta(USERS.marine), { data: { localDate: today, timeZone: TIME_ZONE, sport: 'running', title: 'Fartlek 30 min', durationSeconds: 1800, instructions: 'Jouer avec le terrain.' } });
    const id = (w.body as { id: string }).id;
    await publishWorkouts(meta(USERS.marine), { changes: [{ id, revision: 1 }] });
    expect(await pushState(USERS.camille, 'workouts_published')).toBe('pending');

    sent.length = 0;
    expect(await flushPushNotifications(ORIGIN)).toBe(1);
    expect(sent.map((s) => s.endpoint).sort()).toEqual([EXPIRED, OK]);
    const payload = sent.find((s) => s.endpoint === OK)!.payload;
    expect(payload.title).toBe('CoachOS');
    expect(payload.body).toBe('Ton coach a publié une séance');
    expect(payload.url).toMatch(new RegExp(`^${ORIGIN}/n/${WORKSPACE_A}/[0-9a-f-]{36}$`));
    expect(JSON.stringify(payload)).not.toContain('Fartlek');
    expect(await pushState(USERS.camille, 'workouts_published')).toBe('sent');
    expect(await countMyPushDevices(USERS.camille, WORKSPACE_A)).toBe(1);
    // Rien à renvoyer ensuite.
    expect(await flushPushNotifications(ORIGIN)).toBe(0);
  });

  it('sans appareil abonné, aucun rappel ; avec, le coach reçoit la phrase sans le texte du message', async () => {
    const conv = await openConversation({ ...meta(USERS.marine), athleteId: ATHLETES.camille });
    const cid = (conv.body as { id: string }).id;
    await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Genou un peu raide ce matin' });
    expect(await pushState(USERS.marine, 'message')).toBe('none');

    await markAllNotificationsRead(meta(USERS.marine));
    await savePushSubscription(meta(USERS.marine), sub('https://push.example.test/coach'));
    await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Finalement ça va mieux' });
    expect(await pushState(USERS.marine, 'message')).toBe('pending');
    sent.length = 0;
    expect(await flushPushNotifications(ORIGIN)).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.payload.body).toBe('Nouveau message de Camille Laurent');
    expect(JSON.stringify(sent[0]!.payload)).not.toContain('Genou');
    expect(JSON.stringify(sent[0]!.payload)).not.toContain('mieux');

    // Notification encore non lue : le message suivant est regroupé, et le téléphone est quand même prévenu.
    await sendMessage({ ...meta(USERS.camille), conversationId: cid }, { body: 'Je pars courir' });
    expect(await pushState(USERS.marine, 'message')).toBe('pending');
    sent.length = 0;
    expect(await flushPushNotifications(ORIGIN)).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.payload.tag).toBe('message');
  });

  it('désabonnement : l’appareil est oublié, un inconnu ne change rien', async () => {
    expect((await deletePushSubscription(meta(USERS.camille), { endpoint: OK })).body).toEqual({ removed: true });
    expect((await deletePushSubscription(meta(USERS.camille), { endpoint: 'https://push.example.test/inconnu' })).body).toEqual({ removed: false });
    expect(await countMyPushDevices(USERS.camille, WORKSPACE_A)).toBe(0);
    expect(await codeOf(deletePushSubscription(meta(USERS.hugo), { endpoint: OK }))).toBe('RESOURCE_NOT_VISIBLE');
  });
});
