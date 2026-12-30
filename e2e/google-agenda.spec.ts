import { expect, test } from './contextes';
import type { Browser, Page } from '@playwright/test';

/**
 * décision 2026-12-12-google-agenda · Google Agenda dans les deux sens, avec le faux Google de la démonstration : le coach relie le sien depuis
 * Calendrier › « Le mien » et y voit ses heures occupées ; l’élève relie le sien depuis son Profil ; le coach voit alors
 * les heures occupées de l’élève en préparant sa semaine. 1440 et 390 px.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

async function link(p: Page) {
  const card = p.locator('#google');
  await card.getByRole('link', { name: /Relier Google Agenda|Relier à nouveau/ }).click();
  await p.getByRole('link', { name: 'Autoriser' }).click();
  await expect(p.getByText('Google Agenda est relié')).toBeVisible();
  await expect(card.getByText('Relié', { exact: true })).toHaveCount(1); // la ligne ouverte du Profil n’affiche plus sa valeur
}

test('coach à 1440 px : relier Google Agenda, heures occupées dans « Le mien », synchroniser', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await p.goto(`/coach/${WS_A}/calendar/moi`);
  await link(p);
  await expect(p).toHaveURL(/\/calendar\/moi\?google=ok/);
  await expect(p.getByRole('list', { name: 'Ma semaine' }).getByText(/^Occupé /).first()).toBeVisible();
  // Le bouton répond une fois la page prête (hydratée) : on réessaie le geste jusque-là.
  await expect(async () => {
    await p.locator('#google').getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(p.locator('#google').getByText(/^À jour/)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  expect(await overflow(p)).toBe(0);
  await p.locator('#google').scrollIntoViewIfNeeded();
  await shot(p, 'google-coach-1440');
});

test('élève à 390 px : relier depuis son Profil ; le coach voit ses heures occupées ; délier', async ({ browser }) => {
  const a = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await a.goto(`/athlete/${WS_A}/setup#google`);
  await link(a);
  await expect(a).toHaveURL(/\/setup\?google=ok/);
  expect(await overflow(a)).toBe(0);
  await a.locator('#google').scrollIntoViewIfNeeded();
  await shot(a, 'google-eleve-390');

  const c = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await c.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
  await expect(c.getByText('Occupé selon son Google Agenda')).toBeVisible();
  expect(await overflow(c)).toBe(0);

  await a.locator('#google').getByRole('button', { name: 'Délier' }).click();
  await a.locator('#google').getByRole('button', { name: 'Délier Google Agenda' }).click();
  await expect(a.locator('#google').getByRole('link', { name: 'Relier Google Agenda' })).toBeVisible();
  await c.reload();
  await expect(c.getByText('Occupé selon son Google Agenda')).toHaveCount(0);
});
