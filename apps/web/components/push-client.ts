'use client';

import { mutate, newKey } from './api-client';

/**
 * Notifications de cet appareil (D-118, fiabilisées le 30 décembre 2026) : tout ce qui touche à l’abonnement du
 * navigateur au même endroit. Un abonnement peut se perdre (iPhone) ou dater d’une ancienne clé du serveur : on le
 * refait, et l’ancien est oublié du serveur pour ne pas recevoir deux fois.
 */

export type PushSupport = 'ok' | 'ios-install' | 'unsupported';
type Remembered = { endpoint: string; user: string };

const KEY = 'coachos:push';
const store = {
  get(): Remembered | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Remembered | null; } catch { return null; } },
  set(v: Remembered | null) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* commodité seulement */ } },
};
/** Ce que cet appareil a activé, et pour qui. */
export const rememberedPush = store.get;

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext) return 'ok';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone ? 'ios-install' : 'unsupported';
}

/** Le service de fond de l’app, installé au besoin ; null s’il n’est pas prêt après 10 secondes. */
export async function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000))]);
}

export function vapidBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** L’abonnement est-il lié à la clé actuelle du serveur ? Sinon chaque envoi est refusé. Inconnu : on le garde. */
export function sameKey(sub: Pick<PushSubscription, 'options'>, publicKey: string): boolean {
  const have = sub.options?.applicationServerKey;
  if (!have) return true;
  const a = new Uint8Array(have), b = vapidBytes(publicKey);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** L’abonnement en état de marche : l’actuel si sa clé est la bonne, sinon un neuf. `renew` : toujours un neuf. */
export async function ensureSubscription(reg: ServiceWorkerRegistration, publicKey: string, renew = false): Promise<PushSubscription> {
  const now = await reg.pushManager.getSubscription();
  if (now && !renew && sameKey(now, publicKey)) return now;
  if (now) await now.unsubscribe().catch(() => undefined);
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidBytes(publicKey) });
}

const api = (wid: string) => `/api/v1/workspaces/${wid}/push-subscriptions`;

/** Donne l’abonnement au serveur ; l’ancien de cet appareil est oublié ensuite. Nombre d’appareils, ou null si échec. */
export async function saveSubscription(wid: string, user: string, sub: PushSubscription): Promise<number | null> {
  const json = sub.toJSON();
  const r = await mutate<{ devices: number }>('POST', api(wid), { endpoint: json.endpoint, keys: json.keys }, newKey());
  if (!r.ok) return null;
  const before = store.get();
  store.set({ endpoint: sub.endpoint, user });
  if (before && before.user === user && before.endpoint !== sub.endpoint) {
    const d = await mutate<{ removed: boolean }>('DELETE', api(wid), { endpoint: before.endpoint }, newKey());
    if (d.ok && d.data.removed) return Math.max(1, r.data.devices - 1);
  }
  return r.data.devices;
}

/** Éteint les notifications de cet appareil : côté serveur, puis côté navigateur. Faux si le serveur n’a pas répondu. */
export async function dropSubscription(wid: string): Promise<boolean> {
  const reg = await pushRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const endpoint = sub?.endpoint ?? store.get()?.endpoint;
  if (endpoint) {
    const r = await mutate('DELETE', api(wid), { endpoint }, newKey());
    if (!r.ok) return false;
    await sub?.unsubscribe().catch(() => undefined);
  }
  store.set(null);
  return true;
}

/**
 * À chaque ouverture de l’app : si cette personne avait activé les notifications sur cet appareil, l’abonnement est
 * revérifié, refait s’il a disparu ou si la clé a changé, et redonné au serveur pour cet espace. Ne demande jamais rien.
 */
export async function keepSubscription(wid: string, user: string, publicKey: string): Promise<'kept' | 'none' | 'failed'> {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return 'none';
  const reg = await pushRegistration();
  if (!reg) return 'failed';
  const known = store.get();
  const sub = await reg.pushManager.getSubscription();
  // Rien d’activé ici, ou activé par quelqu’un d’autre : c’est à cette personne de le demander.
  if (known ? known.user !== user : !sub) return 'none';
  try {
    return (await saveSubscription(wid, user, await ensureSubscription(reg, publicKey))) === null ? 'failed' : 'kept';
  } catch { store.set(null); return 'failed'; }
}

/** `received` : arrivé et affiché ; `hidden` : arrivé, affichage bloqué par l’appareil ; `accepted` : le service du téléphone a pris l’essai, l’appareil ne l’a pas encore reçu. `refused` : code et raison donnés. */
export type PushTest = { result: 'received' | 'hidden' | 'accepted' | 'gone' | 'offline' | 'refused'; status?: number | null; reason?: string | null };

/** Envoie un essai et attend que l’appareil le reçoive vraiment : le service de fond le signale à la page ouverte. */
export async function testSubscription(wid: string, sub: PushSubscription, waitMs = 12_000): Promise<PushTest> {
  let stop = () => {};
  const arrival = new Promise<'received' | 'hidden'>((resolve) => {
    const on = (e: MessageEvent) => {
      const m = e.data as { type?: string; tag?: string; shown?: boolean } | null;
      if (m?.type === 'coachos-push' && m.tag === 'test') resolve(m.shown === false ? 'hidden' : 'received');
    };
    navigator.serviceWorker.addEventListener('message', on);
    stop = () => navigator.serviceWorker.removeEventListener('message', on);
  });
  try {
    const r = await mutate<{ ok: boolean; status: number | null; reason: string | null }>('POST', `${api(wid)}/test`, { endpoint: sub.endpoint }, newKey());
    if (!r.ok) return { result: r.kind === 'error' && r.status === 404 ? 'gone' : 'offline' };
    if (!r.data.ok) return r.data.status === 404 || r.data.status === 410 ? { result: 'gone' } : { result: 'refused', status: r.data.status, reason: r.data.reason };
    return { result: await Promise.race([arrival, new Promise<'accepted'>((resolve) => setTimeout(() => resolve('accepted'), waitMs))]) };
  } finally { stop(); }
}

/** Où autoriser l’affichage, selon l’appareil : c’est là que ça bloque quand l’essai arrive sans rien montrer. */
export function whereToAllow(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'Réglages › Notifications › CoachOS : allume « Autoriser les notifications », « Écran verrouillé » et « Bannières »';
  if (/Android/.test(ua)) return 'Paramètres › Applications › CoachOS (ou Chrome) › Notifications : tout allumer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Google Chrome' : 'Safari';
  if (/Macintosh/.test(ua)) return `Réglages Système du Mac › Notifications › ${browser} (ou CoachOS) : allume « Autoriser les notifications »`;
  return `Paramètres de l’ordinateur › Notifications › ${browser} : allume les notifications`;
}
