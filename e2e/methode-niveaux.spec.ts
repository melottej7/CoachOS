import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-275 · Ma méthode, du général au particulier : la méthode générale et ses principes d’abord, puis les quatre niveaux,
 * puis les sports. « Partir d’un exemple » remplit les cases vides ; le coach corrige, ajoute un sport, enregistre, et
 * retrouve tout après rechargement. Coach à 390 et 1440 px. Droits : un élève n’a pas la page. Photos si SHOTS est défini.
 */

const WS_B = '10000000-0000-4000-8000-00000000000b';
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string, full = false) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: full }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: RegExp, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: who }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('méthode générale, puis quatre niveaux, puis sports : exemple, correction, enregistrement', async ({ browser }) => {
  const coach = await as(browser, /Hugo Petit/, { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_B}/methode`);

  // L’ordre de la page : du général au particulier, avant les réglages.
  const titles = await coach.getByRole('heading', { level: 2 }).allTextContents();
  expect(titles.slice(0, 3)).toEqual(['1 · Ma méthode générale', '2 · Selon le niveau', '3 · Selon le sport']);
  for (const level of ['Débutant', 'Intermédiaire', 'Confirmé', 'Compétiteur']) await expect(coach.getByLabel(level, { exact: true })).toBeVisible();

  // « Partir d’un exemple » remplit les cases vides ; rien n’est enregistré.
  await coach.getByRole('button', { name: 'Partir d’un exemple' }).click();
  await expect(coach.getByLabel('Principe 1', { exact: true })).not.toHaveValue('');
  await expect(coach.getByLabel('Débutant', { exact: true })).toHaveValue(/2 à 3 séances/);
  const tag = Date.now().toString(36);
  await coach.getByLabel('En une phrase').fill(`Progresser en se faisant plaisir ${tag}`);
  await coach.getByLabel('Principe 1', { exact: true }).fill(`Polarisé : surtout facile, un peu de très dur ${tag}`);
  await coach.getByLabel('Compétiteur', { exact: true }).fill(`6 séances, 7 zones ${tag}`);
  await coach.getByRole('group', { name: 'Ajouter un sport' }).getByRole('button', { name: 'Trail' }).click();
  await coach.getByLabel('Trail', { exact: true }).fill(`Dénivelé progressif ${tag}`);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'methode-niveaux-390', true);
  await coach.getByRole('button', { name: 'Enregistrer', exact: true }).first().click();
  await expect(coach.getByText('Enregistré.').first()).toBeVisible();

  // Tout est gardé ; le sport ajouté reste ouvert.
  await coach.reload();
  await expect(coach.getByLabel('En une phrase')).toHaveValue(`Progresser en se faisant plaisir ${tag}`);
  await expect(coach.getByLabel('Principe 1', { exact: true })).toHaveValue(`Polarisé : surtout facile, un peu de très dur ${tag}`);
  await expect(coach.getByLabel('Compétiteur', { exact: true })).toHaveValue(`6 séances, 7 zones ${tag}`);
  await expect(coach.getByLabel('Trail', { exact: true })).toHaveValue(`Dénivelé progressif ${tag}`);

  const desk = await as(browser, /Hugo Petit/, { width: 1440, height: 900 });
  await desk.goto(`/coach/${WS_B}/methode`);
  await expect(desk.getByLabel('Compétiteur', { exact: true })).toHaveValue(`6 séances, 7 zones ${tag}`);
  expect(await overflow(desk)).toBe(0);
  await shot(desk, 'methode-niveaux-1440');

  // Droits : la méthode de Hugo n’est pas celle d’un autre coach, et un élève n’a pas la page.
  const marine = await as(browser, /Marine Roy/, { width: 1440, height: 900 });
  await marine.goto(`/coach/${WS_A}/methode`);
  await expect(marine.getByLabel('En une phrase')).not.toHaveValue(`Progresser en se faisant plaisir ${tag}`);
  const camille = await as(browser, /Camille Laurent/, { width: 390, height: 844 });
  const res = await camille.goto(`/coach/${WS_A}/methode`);
  expect(res?.status() === 404 || !camille.url().includes('/methode') || (await camille.getByLabel('En une phrase').count()) === 0).toBe(true);
});
