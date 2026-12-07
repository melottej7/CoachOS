import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-273 · Lire un vocal sur iPhone : Safari commence par demander deux octets (« Range: bytes=0-1 ») et attend une
 * réponse 206 ; sans elle, il ne lit pas. Le coach envoie un vocal ; la route répond aux plages d’octets ; un vocal
 * illisible le dit sous le lecteur. Droits : sans session 401, un autre élève 404.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
async function as(browser: Browser, who: RegExp, viewport = { width: 390, height: 844 }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: who }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('un vocal se sert par plages d’octets (206) ; illisible, le lecteur le dit ; les droits tiennent', async ({ browser }) => {
  const coach = await as(browser, /Marine Roy/);
  await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  // Le coach envoie un vocal (en-tête WebM suivi d’octets quelconques : assez pour la route, illisible pour un lecteur).
  const voiceId = await coach.evaluate(async ({ wid, aid }) => {
    const json = { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() };
    const c = await (await fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/conversations`, { method: 'POST', headers: json, body: '{}' })).json();
    const bytes = new Uint8Array(4000);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
    const r = await fetch(`/api/v1/workspaces/${wid}/conversations/${c.id}/voice?seconds=5`, { method: 'POST', body: new Blob([bytes], { type: 'audio/webm' }), headers: { 'content-type': 'audio/webm', 'idempotency-key': crypto.randomUUID() } });
    return ((await r.json()) as { item: { voiceId: string } }).item.voiceId;
  }, { wid: WS_A, aid: CAMILLE });
  const url = `/media/workspaces/${WS_A}/voice/${voiceId}`;

  // La sonde de Safari : deux octets, 206, et la taille du fichier.
  const probe = await coach.request.get(url, { headers: { range: 'bytes=0-1' } });
  expect(probe.status()).toBe(206);
  expect(probe.headers()['content-range']).toBe('bytes 0-1/4000');
  expect(probe.headers()['accept-ranges']).toBe('bytes');
  expect((await probe.body()).length).toBe(2);
  const tail = await coach.request.get(url, { headers: { range: 'bytes=3000-' } });
  expect(tail.status()).toBe(206);
  expect(tail.headers()['content-range']).toBe('bytes 3000-3999/4000');
  expect((await coach.request.get(url, { headers: { range: 'bytes=9000-' } })).status()).toBe(416);
  const whole = await coach.request.get(url);
  expect(whole.status()).toBe(200);
  expect((await whole.body()).length).toBe(4000);

  // Ce faux vocal est illisible : le lecteur le dit au lieu de rester sur « pause ».
  await coach.reload();
  await coach.getByRole('button', { name: /^Écouter : message vocal/ }).last().click();
  await expect(coach.getByText('Lecture impossible sur cet appareil.', { exact: false }).last()).toBeVisible();
  await expect(coach.getByRole('button', { name: /^Mettre en pause/ })).toHaveCount(0);

  // Droits : sans session, 401 ; Noah (un autre élève) ne peut pas le lire ; Camille, oui.
  const anonymous = await (await browser.newContext()).request.get(url, { failOnStatusCode: false });
  expect(anonymous.status()).toBe(401);
  const noah = await as(browser, /Noah Dubois/);
  expect((await noah.request.get(url, { headers: { range: 'bytes=0-1' } })).status()).toBe(404);
  const camille = await as(browser, /Camille Laurent/);
  expect((await camille.request.get(url, { headers: { range: 'bytes=0-1' } })).status()).toBe(206);
});
