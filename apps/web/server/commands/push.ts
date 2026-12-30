import { createECDH } from 'node:crypto';
import webpush from 'web-push';
import { parseWith, pushPayload, pushSubscriptionSchema, pushUnsubscribeSchema, type NotificationKind, type NotificationRole } from '@coachos/domain';
import { commandAs, readAs, systemTx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';

/**
 * D-118 · Rappels push. Clés VAPID du serveur (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT) ; sans elles,
 * la fonction est simplement absente de l’écran. Les envois partent après la validation de la commande, hors
 * transaction, comme les e-mails ; un appareil disparu (404, 410) est oublié ; rien n’est journalisé du contenu.
 */

type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string };

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type PushSender = (target: PushTarget, payload: string) => Promise<void>;

const globalForPush = globalThis as unknown as { __coachosPushSender?: PushSender };

/** Tests : remplace l’envoi réel. */
export function setPushSender(sender: PushSender | undefined): void {
  globalForPush.__coachosPushSender = sender;
}

/** Réglage collé dans Vercel avec un guillemet, un espace ou un « = » de trop : la bibliothèque refuserait tout envoi. */
export const cleanVapidKey = (v: string | undefined): string => (v ?? '').replace(/["'\s=]/g, '').replace(/\+/g, '-').replace(/\//g, '_');

/**
 * Adresse de contact exigée par Apple : « mailto: » suivi d’une vraie adresse, ou une adresse https. Une valeur mal
 * écrite (« mailto: <moi@…> », adresse seule) est remise en forme ; à défaut, l’adresse du site.
 */
export function cleanVapidSubject(v: string | undefined, site = process.env.VERCEL_PROJECT_PRODUCTION_URL): string {
  const s = (v ?? '').replace(/["'<>\s]/g, '');
  if (/^https:\/\/[^/]+\.[^/]+/.test(s)) return s;
  const mail = s.replace(/^mailto:/i, '');
  if (/^[^@]+@[^@]+\.[^@.]+$/.test(mail)) return `mailto:${mail}`;
  return site ? `https://${site}` : 'mailto:contact@coachos.test';
}

export type VapidState = 'ok' | 'missing' | 'public_invalid' | 'private_invalid' | 'mismatch';

/**
 * Les deux clés sont-elles là, entières, et de la même paire ? Une clé privée mal collée laisse les téléphones s’abonner
 * puis fait échouer chaque envoi avant même de joindre Apple ou Google (panne du 30 décembre 2026). Jamais une clé en sortie.
 */
export function vapidState(pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY): VapidState {
  const a = cleanVapidKey(pub), b = cleanVapidKey(priv);
  if (!a || !b) return 'missing';
  const bytes = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? Buffer.from(k, 'base64url') : Buffer.alloc(0));
  const publicKey = bytes(a), privateKey = bytes(b);
  if (publicKey.length !== 65 || publicKey[0] !== 4) return 'public_invalid';
  if (privateKey.length !== 32) return 'private_invalid';
  try {
    const pair = createECDH('prime256v1');
    pair.setPrivateKey(privateKey);
    return pair.getPublicKey().equals(publicKey) ? 'ok' : 'mismatch';
  } catch { return 'private_invalid'; }
}

export function pushConfigured(): boolean {
  return vapidState() === 'ok' || Boolean(globalForPush.__coachosPushSender);
}

/** Clé publique à donner au navigateur ; null si les clés du serveur ne permettent aucun envoi. */
export function publicVapidKey(): string | null {
  return ['public_invalid', 'private_invalid', 'mismatch'].includes(vapidState()) ? null : cleanVapidKey(process.env.VAPID_PUBLIC_KEY) || null;
}

/** L’abonnement a été fait avec une autre clé du serveur : il ne marchera plus jamais (Apple, puis Google). */
const wrongKey = (e: { statusCode?: number; body?: string }) => e.statusCode === 403 && /VapidPkHashMismatch|do not correspond to the credentials/i.test(e.body ?? '');
const dead = (e: { statusCode?: number; body?: string }) => e.statusCode === 404 || e.statusCode === 410 || wrongKey(e);
function reasonOf(e: { statusCode?: number; body?: string; code?: string; message?: string }): string | null {
  // Aucune réponse du service : le code réseau (« ENOTFOUND »), sinon une panne chez nous ; jamais le message entier.
  if (e.statusCode === undefined) return e.code ?? (/timeout/i.test(e.message ?? '') ? 'Timeout' : 'ServerError');
  try { return (JSON.parse(e.body ?? '') as { reason?: string }).reason ?? null; } catch { return (e.body ?? '').slice(0, 80) || null; }
}

async function send(target: PushTarget, payload: string): Promise<void> {
  const custom = globalForPush.__coachosPushSender;
  if (custom) return custom(target, payload);
  webpush.setVapidDetails(cleanVapidSubject(process.env.VAPID_SUBJECT), cleanVapidKey(process.env.VAPID_PUBLIC_KEY), cleanVapidKey(process.env.VAPID_PRIVATE_KEY));
  // « high » : un téléphone Android en veille reçoit tout de suite ; « normal » attend qu’on le rallume.
  await webpush.sendNotification(target, payload, { TTL: 24 * 3600, urgency: 'high', timeout: 8000 });
}

async function requireMember(tx: Parameters<Parameters<typeof commandAs>[1]>[0], wid: string) {
  const m = await tx.query<{ ok: boolean }>('select (private.current_coach($1) or private.current_athlete($1)) as ok', [wid]);
  if (!m.rows[0]?.ok) throw notVisible();
}

/** savePushSubscription · CA : enregistre (ou rafraîchit) l’abonnement de cet appareil dans l’espace. */
export async function savePushSubscription(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(pushSubscriptionSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { endpoint: string; keys: { p256dh: string; auth: string } };
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireMember(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'push.subscribe', key: meta.idempotencyKey, body }, async () => {
      const r = await tx.query<{ id: string }>(
        `insert into public.push_subscriptions(workspace_id, user_id, endpoint, p256dh, auth) values ($1, auth.uid(), $2, $3, $4)
         on conflict (workspace_id, user_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth returning id`,
        [wid, v.endpoint, v.keys.p256dh, v.keys.auth],
      );
      // Un appareil prévient une seule personne : la dernière qui l’a demandé (téléphone prêté, deux comptes).
      await tx.query('delete from public.push_subscriptions where endpoint = $1 and user_id <> auth.uid()', [v.endpoint]);
      const n = await tx.query<{ n: number }>('select count(*)::int as n from public.push_subscriptions where workspace_id = $1 and user_id = auth.uid()', [wid]);
      await audit(tx, wid, meta.actorId, 'push.subscribe', r.rows[0]!.id, meta.requestId);
      return { status: 200, body: { id: r.rows[0]!.id, devices: n.rows[0]?.n ?? 1 } };
    });
  });
}

/** deletePushSubscription · CA : oublie cet appareil. Sans effet s’il n’était pas connu. */
export async function deletePushSubscription(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(pushUnsubscribeSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { endpoint: string };
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireMember(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'push.unsubscribe', key: meta.idempotencyKey, body }, async () => {
      const r = await tx.query('delete from public.push_subscriptions where workspace_id = $1 and user_id = auth.uid() and endpoint = $2 returning id', [wid, v.endpoint]);
      if (r.rows.length) await audit(tx, wid, meta.actorId, 'push.unsubscribe', meta.actorId, meta.requestId);
      return { status: 200, body: { removed: r.rows.length > 0 } };
    });
  });
}

export interface PushTestResult {
  ok: boolean;
  /** Code HTTP du service push du téléphone (Apple, Google, Mozilla) en cas d’échec. */
  status: number | null;
  /** Raison donnée par ce service (ex. « BadJwtToken »), sans contenu personnel. */
  reason: string | null;
}

/**
 * testPushSubscription · CA : envoie tout de suite une notification d’essai à cet appareil seulement, et dit si le
 * service push du téléphone l’a acceptée. Sert à activer en une fois et à comprendre un échec sans deviner.
 */
export async function testPushSubscription(meta: Meta & { origin: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(pushUnsubscribeSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { endpoint: string };
  const wid = meta.workspaceId;
  const target = await commandAs(meta.actorId, async (tx) => {
    await requireMember(tx, wid);
    const r = await tx.query<{ endpoint: string; p256dh: string; auth: string }>(
      'select endpoint, p256dh, auth from public.push_subscriptions where workspace_id = $1 and user_id = auth.uid() and endpoint = $2', [wid, v.endpoint],
    );
    return r.rows[0] ?? null;
  });
  if (!target) throw notVisible();
  if (!pushConfigured()) return { status: 200, body: { ok: false, status: null, reason: 'NotConfigured' } satisfies PushTestResult };
  const payload = JSON.stringify({ title: 'CoachOS', body: 'Les notifications marchent sur cet appareil.', url: `${meta.origin}/choose-workspace`, tag: 'test' });
  try {
    await send({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, payload);
    return { status: 200, body: { ok: true, status: null, reason: null } satisfies PushTestResult };
  } catch (error) {
    const e = error as { statusCode?: number; body?: string };
    const reason = reasonOf(e);
    console.warn(JSON.stringify({ module: 'push', code: 'test_failed', status: e.statusCode ?? null, reason }));
    if (dead(e)) await systemTx((tx) => tx.query('delete from public.push_subscriptions where workspace_id = $1 and endpoint = $2', [wid, target.endpoint]));
    // Clé périmée : même remède qu’un abonnement disparu, l’appareil le refait.
    return { status: 200, body: { ok: false, status: wrongKey(e) ? 410 : e.statusCode ?? null, reason } satisfies PushTestResult };
  }
}

/** Nombre d’appareils abonnés de la personne dans l’espace (RLS : les siens seulement). */
export async function countMyPushDevices(userId: string, wid: string): Promise<number> {
  return readAs(userId, async (tx) => (await tx.query<{ n: number }>('select count(*)::int as n from public.push_subscriptions where workspace_id = $1', [wid])).rows[0]?.n ?? 0);
}

interface PendingRow {
  id: string;
  workspace_id: string;
  user_id: string;
  kind: NotificationKind;
  item_count: number;
  athlete_name: string | null;
  team_name: string | null;
  is_athlete: boolean;
}

/**
 * Envoie les rappels en attente (après validation de la commande). Lien vers le résolveur, qui revérifie les droits.
 * Un appareil disparu est retiré ; si aucun appareil ne reçoit, la notification reste « failed » et ne bloque rien.
 */
export async function flushPushNotifications(origin: string): Promise<number> {
  if (!pushConfigured()) return 0;
  const pending = await systemTx((tx) => tx.query<PendingRow>(
    `update public.notifications n set push_state = 'sent'
     where n.push_state = 'pending'
     returning n.id, n.workspace_id, n.user_id, n.kind, n.item_count,
       (select display_name from public.athletes a where a.workspace_id = n.workspace_id and a.id = n.athlete_id) as athlete_name,
       (select name from public.teams t where t.workspace_id = n.workspace_id and t.id = n.team_id) as team_name,
       exists (select 1 from public.athletes a where a.workspace_id = n.workspace_id and a.id = n.athlete_id and a.user_id = n.user_id) as is_athlete`,
  ));
  const sent = await Promise.all(pending.rows.map(async (p) => {
    const role: NotificationRole = p.is_athlete ? 'athlete' : 'coach';
    const payload = JSON.stringify(pushPayload(p.kind, role, { athleteName: p.athlete_name, count: p.item_count, teamName: p.team_name, url: `${origin}/n/${p.workspace_id}/${p.id}` }));
    const targets = await systemTx((tx) => tx.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      'select id, endpoint, p256dh, auth from public.push_subscriptions where workspace_id = $1 and user_id = $2', [p.workspace_id, p.user_id],
    ));
    // Tous les appareils en même temps : un téléphone lent ne retarde plus les autres.
    const ok = await Promise.all(targets.rows.map(async (t) => {
      try {
        await send({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload);
        await systemTx((tx) => tx.query('update public.push_subscriptions set last_used_at = now() where workspace_id = $1 and id = $2', [p.workspace_id, t.id]));
        return true;
      } catch (error) {
        const e = error as { statusCode?: number; body?: string };
        if (dead(e)) await systemTx((tx) => tx.query('delete from public.push_subscriptions where workspace_id = $1 and id = $2', [p.workspace_id, t.id]));
        else console.warn(JSON.stringify({ module: 'push', code: 'send_failed', status: e.statusCode ?? null, reason: reasonOf(e) }));
        return false;
      }
    }));
    if (ok.includes(true)) return true;
    await systemTx((tx) => tx.query(`update public.notifications set push_state = 'failed' where workspace_id = $1 and id = $2`, [p.workspace_id, p.id]));
    return false;
  }));
  return sent.filter(Boolean).length;
}
