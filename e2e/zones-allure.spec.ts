import { expect, test, type Browser, type Page } from './contextes';

/**
 * 2026-12-08 · Zones d’allure course recalées sur les allures du fondateur (VMA 12,2 km/h) et arrondies à 5 s. Coach sur
 * ordinateur : le tableau des cibles par zone. Sur téléphone : une fiche par zone, sans texte coupé ni défilement de côté.
 * Droits : un coach d’un autre espace ne change pas les repères. Photos si SHOTS.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const putRefs = (p: Page, data: object) => p.request.put(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/references`, {
  headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN }, data,
});
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('zones d’allure : VMA 12,2 donne les allures du fondateur, lisibles à 1440 et 390 px', async ({ browser }) => {
  test.setTimeout(180_000);
  const coach = await as(browser, 'Marine Roy', DESKTOP);
  const hugo = await as(browser, 'Hugo Petit', DESKTOP);
  expect((await putRefs(hugo, { vmaKmh: 12.2 })).status()).toBe(404);
  const r = await putRefs(coach, { vmaKmh: 12.2, ftpW: null, cssSecPer100: null });
  expect(r.status(), await r.text()).toBe(200);

  await coach.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs`);
  const table = coach.getByRole('table', { name: /Cibles par zone pour Noah/ });
  await expect(table).toBeVisible({ timeout: 60_000 });
  for (const pace of ['7:30 à 6:45 /km', '6:45 à 6:15 /km', '6:15 à 5:45 /km', '5:45 à 5:20 /km', '5:20 à 5:00 /km', '5:00 à 4:40 /km', '4:40 à 4:20 /km']) {
    await expect(table.getByRole('cell', { name: pace })).toBeVisible();
  }
  await table.scrollIntoViewIfNeeded();
  await shot(coach, 'zones-allure-1440');

  const phone = await as(browser, 'Marine Roy', PHONE);
  await phone.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs`);
  const list = phone.getByRole('list', { name: /Cibles par zone pour Noah/ });
  await expect(list).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByRole('table', { name: /Cibles par zone/ })).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(7);
  const z4 = list.getByRole('listitem').nth(3);
  await expect(z4).toContainText('5:45 à 5:20 /km');
  await phone.getByText('Sensations et usages').click();
  await expect(phone.getByText(/^soutenu mais tenable, quelques mots/).filter({ visible: true })).toBeVisible();
  // Aucun texte coupé : chaque fiche tient dans la largeur de la liste.
  const clipped = await list.evaluate((ul) => [...ul.querySelectorAll('li *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').length);
  expect(clipped).toBe(0);
  expect(await overflow(phone)).toBeLessThanOrEqual(0);
  await list.scrollIntoViewIfNeeded();
  await shot(phone, 'zones-allure-390');

  // Remise à zéro pour les autres parcours.
  expect((await putRefs(coach, { vmaKmh: null })).status()).toBe(200);
});
