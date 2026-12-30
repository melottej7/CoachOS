import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * 30 décembre 2026 · Paramètres. Au téléphone, un menu montre tous les réglages d’un coup d’œil ; sur ordinateur, les
 * onglets restent. Les longs formulaires sont des lignes « titre · valeur » à ouvrir ; une erreur rouvre sa ligne.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

async function as(browser: Browser, who: string, width: number) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await ctx.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('téléphone : le menu, une rubrique, et retour au menu', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', 390);
  await coach.goto(`/coach/${WS_A}/settings`);
  const menu = coach.getByRole('list', { name: 'Tous les réglages' });
  await expect(menu.getByRole('link')).toHaveCount(10);
  await expect(coach.locator('#name')).toBeHidden(); // le formulaire attend derrière « Mon espace »
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'parametres-menu-390');

  await menu.getByRole('link', { name: /^Relances/ }).click();
  await expect(coach.getByRole('heading', { level: 1, name: 'Relances' })).toBeVisible();
  const text = coach.getByLabel('Modèle « Reprendre contact »');
  await expect(text).toBeHidden();
  await coach.getByText('Reprendre contact', { exact: true }).click();
  await expect(text).toBeVisible();
  await expect(coach.getByText(/^Aperçu : /).filter({ visible: true })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await coach.getByRole('button', { name: 'Revenir en arrière' }).click();
  await expect(menu).toBeVisible();

  await menu.getByRole('link', { name: /^À faire/ }).click();
  await expect(coach.getByRole('checkbox').first()).toBeVisible();
  expect(await overflow(coach)).toBe(0);
});

test('ordinateur : « Mon espace » en lignes, une erreur rouvre la sienne, l’accroche s’enregistre', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', 1440);
  await coach.goto(`/coach/${WS_A}/settings`);
  await expect(coach.getByRole('list', { name: 'Tous les réglages' })).toBeHidden();
  await expect(coach.getByRole('link', { name: 'Relances' })).toBeVisible();

  const info = coach.getByRole('heading', { name: 'Infos pratiques' });
  await info.click();
  await coach.locator('#website').fill('pas une adresse');
  await info.click();
  await expect(coach.locator('#website')).toBeHidden();
  await coach.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(coach.locator('#website')).toBeVisible();
  await expect(coach.locator('#website')).toHaveAttribute('aria-invalid', 'true');
  await coach.locator('#website').fill('');

  await coach.getByRole('heading', { name: 'Présentation', exact: true }).click();
  const before = await coach.locator('#tagline').inputValue();
  await coach.locator('#tagline').fill('Du premier 10 km au marathon');
  await coach.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(coach.getByText('Présentation enregistrée')).toBeVisible();
  await coach.reload();
  await expect(coach.getByText('Du premier 10 km au marathon').first()).toBeVisible(); // la valeur se lit sans ouvrir
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'parametres-espace-1440');
  // Remise en l’état pour les autres parcours.
  await coach.getByRole('heading', { name: 'Présentation', exact: true }).click();
  await coach.locator('#tagline').fill(before);
  await coach.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(coach.getByText('Présentation enregistrée')).toBeVisible();
});

test('un élève n’ouvre pas les Paramètres du coach', async ({ browser }) => {
  const camille = await as(browser, 'Camille Laurent', 390);
  expect((await camille.goto(`/coach/${WS_A}/settings`))?.status()).toBe(404);
});
