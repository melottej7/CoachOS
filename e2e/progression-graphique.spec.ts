import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-220 · Graphique de progression par sport : l’élève (390 px) voit « Ton activité », change de période et
 * parcourt les semaines au clavier ; le coach (1440 px) retrouve le même graphique dans l’onglet Progression.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
async function as(browser: Browser, name: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('graphique de progression : élève à 390 px, coach à 1440 px', async ({ browser }) => {
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.goto(`/athlete/${WS_A}/progress`);
  const card = camille.getByRole('region', { name: 'Ton activité' });
  await expect(card).toBeVisible();
  const slider = card.getByRole('slider');
  await expect(slider).toHaveAttribute('aria-valuetext', /^Cette semaine/);
  await expect(slider).toHaveAttribute('aria-valuemax', '4');

  // Période : 1 an = 52 semaines, sans débordement horizontal.
  await card.getByRole('button', { name: '1 an' }).click();
  await expect(card.getByRole('button', { name: '1 an' })).toHaveAttribute('aria-pressed', 'true');
  await expect(slider).toHaveAttribute('aria-valuemax', '52');
  expect(await overflow(camille)).toBe(0);

  // Au clavier (comme au doigt) : la semaine d’avant s’affiche sous le graphique.
  await slider.focus();
  await camille.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', /^Semaine dernière/);
  await expect(card.getByText(/^Semaine dernière/)).toBeVisible();
  await camille.close();

  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression`);
  const section = coach.locator('section#activite');
  await expect(section.getByRole('slider')).toBeVisible();
  await expect(section.getByRole('button', { name: '3 mois' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await coach.close();
});
