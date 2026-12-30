import { expect, test } from './contextes';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * Notifications de cet appareil (30 décembre 2026) : invitation en un geste sur Aujourd’hui, essai reçu pour de vrai par
 * le service de fond, abonnement perdu par le téléphone refait tout seul à l’ouverture suivante. Le service push
 * d’Apple ou de Google est simulé : le navigateur des parcours n’en a pas.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';

/** Abonnement simulé, gardé entre les pages ; « perdu » quand la clé « essai-abonnement » disparaît. */
const fakePush = (c: BrowserContext) => c.addInitScript(() => {
  // « 0 » : jamais remise à plus tard. L’ordre avec la consigne de contextes.ts n’est pas garanti, les deux s’accordent.
  if (!sessionStorage.getItem('essai-range')) localStorage.setItem('coachos:push-plus-tard', '0');
  // Le navigateur sans fenêtre répond toujours « bloquées » à la page, même autorisé.
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
  Notification.requestPermission = async () => 'granted';
  const make = (id: string) => ({
    endpoint: `https://push.example.test/${id}`, options: {},
    toJSON: () => ({ endpoint: `https://push.example.test/${id}`, keys: { p256dh: 'cle-essai', auth: 'auth-essai' } }),
    unsubscribe: async () => { localStorage.removeItem('essai-abonnement'); return true; },
  });
  const read = () => { const id = localStorage.getItem('essai-abonnement'); return id ? make(id) : null; };
  PushManager.prototype.getSubscription = async () => read() as unknown as PushSubscription;
  PushManager.prototype.subscribe = async () => { localStorage.setItem('essai-abonnement', crypto.randomUUID()); return read() as unknown as PushSubscription; };
});

/** Livre une vraie notification push au service de fond, comme le ferait le téléphone. */
async function deliver(c: BrowserContext, p: Page, data: object, blocked = false) {
  // Sans fenêtre, le navigateur refuse tout affichage : on le simule accepté, sauf pour l’essai « bloqué ».
  if (!blocked) await c.serviceWorkers()[0]!.evaluate(() => { (self as unknown as { registration: { showNotification: () => Promise<void> } }).registration.showNotification = async () => {}; });
  const cdp = await c.newCDPSession(p);
  const id = new Promise<string>((resolve) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) resolve(r.registrationId); }));
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(p.url()).origin, registrationId: await id, data: JSON.stringify(data) });
}

test('élève au téléphone : activer depuis Aujourd’hui, essai reçu, abonnement perdu puis refait', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels', permissions: ['notifications'] });
  await fakePush(c);
  const p = await c.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Camille Laurent/ }).click();
  await p.waitForURL(/\/today/);
  const invite = p.getByTestId('push-invite');
  await expect(invite).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notif-invitation-390.png` });

  // Le service du téléphone accepte l’essai ; l’appareil le reçoit aussitôt.
  await c.route('**/push-subscriptions/test', async (r) => {
    await r.fulfill({ json: { ok: true, status: null, reason: null } });
    await deliver(c, p, { title: 'CoachOS', body: 'Les notifications marchent sur cet appareil.', url: '/', tag: 'test' });
  });
  await invite.getByRole('button', { name: 'Activer' }).click();
  await expect(invite.getByText('Notifications activées')).toBeVisible();
  await expect(invite.getByRole('status')).toContainText('Essai reçu par cet appareil');
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notif-activee-390.png` });

  // Le téléphone perd l’abonnement : à l’ouverture suivante, il est refait, et l’ancien oublié du serveur.
  const old = await p.evaluate(() => { const id = localStorage.getItem('essai-abonnement'); localStorage.removeItem('essai-abonnement'); return id; });
  await p.close();
  const q = await c.newPage();
  const forgotten = q.waitForRequest((r) => r.method() === 'DELETE' && r.url().endsWith('/push-subscriptions'));
  await q.goto(`/athlete/${WS_A}/today`);
  expect((await forgotten).postDataJSON()).toEqual({ endpoint: `https://push.example.test/${old}` });
  await expect(q.getByTestId('push-invite')).toHaveCount(0);
  await q.goto(`/athlete/${WS_A}/notifications`);
  await expect(q.getByText('Notifications activées', { exact: true })).toBeVisible();

  // Éteindre depuis Notifications.
  await q.getByRole('button', { name: 'Désactiver' }).click();
  await expect(q.getByText('Notifications désactivées')).toBeVisible();
});

test('coach à 1440 px : essai refusé dit pourquoi ; « Plus tard » range l’invitation', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels', permissions: ['notifications'] });
  await fakePush(c);
  const p = await c.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Marine Roy/ }).click();
  await p.waitForURL(/\/planning/);
  const invite = p.getByTestId('push-invite');
  await expect(invite).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notif-invitation-1440.png` });
  await p.evaluate(() => sessionStorage.setItem('essai-range', '1'));
  await invite.getByRole('button', { name: 'Plus tard' }).click();
  await expect(invite).toHaveCount(0);
  await p.reload();
  await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(invite).toHaveCount(0);

  // L’appareil reçoit l’essai mais bloque l’affichage (réglages du système) : l’écran dit où l’autoriser.
  let blocked = true;
  await c.route('**/push-subscriptions/test', async (r) => {
    if (!blocked) return r.fulfill({ json: { ok: false, status: 403, reason: 'BadJwtToken' } });
    await r.fulfill({ json: { ok: true, status: null, reason: null } });
    await deliver(c, p, { title: 'CoachOS', body: 'Essai', url: '/', tag: 'test' }, true);
  });
  await p.goto(`/coach/${WS_A}/notifications`);
  await p.getByRole('button', { name: 'Activer' }).click();
  await expect(p.getByRole('alert').filter({ hasText: 'bloque l’affichage' })).toBeVisible();
  // Le service push refuse l’envoi : code et raison en clair, et de quoi refaire l’abonnement.
  blocked = false;
  await p.getByRole('button', { name: 'Tester' }).click();
  await expect(p.getByRole('alert').filter({ hasText: 'code 403, BadJwtToken' })).toBeVisible();
  await expect(p.getByRole('button', { name: 'Refaire l’abonnement' })).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notif-refus-1440.png` });
  await p.getByRole('button', { name: 'Désactiver' }).click();
  await expect(p.getByText('Notifications désactivées')).toBeVisible();
});
