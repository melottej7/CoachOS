import { expect, test, type Browser, type Page } from '@playwright/test';
import { picker } from './exercices';

/**
 * D-209 · Conseils de position et catalogue gainage et poids du corps. Le coach (1440 px) trouve « hollow » et
 * « gainage lateral » sans accents dans le sélecteur, voit les conseils dans l’aperçu, ajoute deux exercices du
 * catalogue, publie ; dans sa bibliothèque il réécrit les conseils de l’un et efface ceux de l’autre, ses consignes
 * restent. L’élève (390 px) lit les conseils du coach sur sa fiche et, d’un coup d’œil, pendant « Suivre la séance ».
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('conseils de position : catalogue trouvé sans accents, conseils modifiés ou effacés par le coach, lus par l’élève', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(`Gainage e2e ${Date.now().toString(36)}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = picker(coach);
  await sheet.getByRole('radio', { name: 'Tous' }).click();
  const search = sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' });
  const catalog = sheet.getByRole('region', { name: 'Catalogue CoachOS' });

  // Sans accents ni majuscules : « GAINAGE LATERAL » trouve les planches latérales du catalogue.
  await search.fill('GAINAGE LATERAL');
  await expect(catalog.getByRole('button', { name: /^\+?\s*Planche latérale genou au sol/ })).toBeVisible();
  await search.fill('hollow');
  await expect(catalog.getByText('Abdominaux (grand droit, transverse) · Intermédiaire')).toBeVisible();
  await catalog.getByRole('button', { name: 'Aperçu : Hollow (position creuse)' }).click();
  await expect(catalog.getByText('Bas du dos plaqué au sol')).toBeVisible();
  await shot(coach, 'conseils-selecteur-1440');
  await catalog.getByRole('button', { name: /Hollow \(position creuse\)/ }).first().click();
  await search.fill('chaise');
  await catalog.getByRole('button', { name: /^\S*\s*Chaise/ }).first().click();
  await sheet.getByRole('button', { name: 'Ajouter 2 exercices' }).click();
  await expect(sheet).toBeHidden();
  await expect(coach.getByRole('group', { name: 'Bloc 1' }).getByLabel('Exercice')).toHaveValue('Hollow (position creuse)');
  await expect(coach.getByRole('group', { name: 'Bloc 2' }).getByLabel('Exercice')).toHaveValue('Chaise');
  await expect(coach.getByText('Pas dans ta bibliothèque')).toHaveCount(0);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Bibliothèque : les conseils de CoachOS sont dans le champ ; le coach les réécrit, ses consignes restent.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await coach.locator('#ex-q').fill('hollow');
  await coach.getByRole('button', { name: /Hollow \(position creuse\)/ }).first().click();
  const tips = coach.getByLabel('Conseils de position');
  await expect(tips).toHaveValue('Bas du dos plaqué au sol\nRegard vers les pieds\nRespire calmement, sans bloquer');
  const notes = coach.getByLabel('Consignes', { exact: true });
  const before = await notes.inputValue();
  await tips.fill('Reins collés au sol\nRegarde tes pieds');
  await expect(coach.getByRole('button', { name: 'Reprendre les conseils CoachOS' })).toBeVisible();
  await shot(coach, 'conseils-bibliotheque-1440');
  await coach.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(coach.getByText('Enregistré.')).toBeVisible();
  await expect(notes).toHaveValue(before);
  expect(await overflow(coach)).toBe(0);
  // « Chaise » : conseils effacés.
  await coach.locator('#ex-q').fill('chaise');
  await coach.getByRole('button', { name: /^Chaise/ }).first().click();
  await coach.getByLabel('Conseils de position').fill('');
  await coach.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(coach.getByText('Enregistré.')).toBeVisible();

  // L’élève, au téléphone : sa fiche, puis « Suivre la séance ».
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await p.getByText('Comment faire · Hollow (position creuse)').click();
  await expect(p.getByText('Reins collés au sol')).toBeVisible();
  await expect(p.getByText('Bas du dos plaqué au sol')).toHaveCount(0);
  expect(await overflow(p)).toBe(0);
  await p.goto(`/athlete/${WS_A}/workouts/${sid}/suivre`);
  await expect(p.locator('#fw-gate').filter({ hasText: 'Hollow (position creuse)' })).toBeVisible();
  // Visibles sans rien ouvrir.
  await expect(p.getByText('Regarde tes pieds')).toBeVisible();
  await shot(p, 'conseils-suivre-390');
  expect(await overflow(p)).toBe(0);
});
