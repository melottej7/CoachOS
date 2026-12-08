import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-plus-calendrier (audit d’interface, Nolio et Final Surge) : sur téléphone, « Nouvelle séance »
 * quitte l’en-tête du calendrier et devient un « + » rond, toujours visible au-dessus des onglets. Sur ordinateur,
 * rien ne change. Photos si SHOTS est défini.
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

test('à 390 px : le « + » reste sous le pouce et ouvre une nouvelle séance', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
  const fab = coach.getByTestId('calendar-fab');
  await expect(fab).toBeVisible();
  await expect(coach.getByRole('link', { name: 'Nouvelle séance' })).toHaveCount(1);
  // Toujours visible après défilement, au-dessus de la barre d’onglets.
  await coach.mouse.wheel(0, 1500);
  await expect(fab).toBeInViewport();
  const box = (await fab.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(844 - 60);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'plus-calendrier-390');
  await fab.click();
  await coach.waitForURL(/\/workouts\/new\?date=/);
});

test('à 1440 px : « Nouvelle séance » reste dans l’en-tête, pas de « + » flottant', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
  await expect(coach.getByTestId('calendar-fab')).toBeHidden();
  await expect(coach.getByRole('link', { name: 'Nouvelle séance' })).toBeVisible();
});
