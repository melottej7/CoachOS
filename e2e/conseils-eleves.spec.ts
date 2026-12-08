import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-conseils · Le coach (1440 px) ajoute la fiche CoachOS « avant course » à ses fiches : brouillon,
 * invisible des élèves ; il la publie à tous, Camille et Noah (390 px) la trouvent dans l’onglet « Conseils », marquée
 * « Nouveau ». Une fiche écrite pour Noah seul n’apparaît pas chez Camille. Un PDF (IA simulée) donne deux fiches gardées
 * en brouillon. Droits : un élève ne peut pas écrire de fiche. Au téléphone, rien ne déborde. Photos si SHOTS est défini.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string, fullPage = false) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const AVANT = 'Ta fiche avant course, de J-7 au départ';

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('le coach publie des fiches conseils, ses élèves les lisent dans leur onglet', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });

  // L’onglet existe chez l’élève, vide au départ.
  await camille.goto(`/athlete/${WS_A}/today`);
  await camille.getByRole('navigation', { name: 'Espace élève' }).getByRole('link', { name: 'Conseils' }).click();
  await camille.waitForURL(/\/conseils$/);
  await expect(camille.getByText('Pas encore de conseil')).toBeVisible();

  // Le coach trouve « Conseils » dans la Bibliothèque et ajoute la fiche avant course : brouillon.
  await coach.goto(`/coach/${WS_A}/library`);
  await coach.getByRole('link', { name: 'Conseils', exact: true }).click();
  await coach.waitForURL(/\/conseils$/);
  const catalog = coach.getByTestId('advice-catalog').filter({ hasText: AVANT });
  await catalog.locator('summary').click();
  await catalog.getByRole('button', { name: 'Ajouter à mes fiches' }).click();
  await expect(catalog.getByText('Dans mes fiches')).toBeVisible();
  const mine = coach.getByTestId('advice-mine').filter({ hasText: AVANT });
  await expect(mine.getByText('Brouillon', { exact: true })).toBeVisible();
  await camille.reload();
  await expect(camille.getByText('Pas encore de conseil')).toBeVisible();

  // Publiée à tous : Camille et Noah la lisent, marquée « Nouveau ».
  await mine.locator('summary').click();
  await mine.getByRole('button', { name: 'Publier · Tous mes élèves' }).click();
  await expect(mine.getByText('Publiée', { exact: true })).toBeVisible();
  await shot(coach, 'conseils-coach-1440');
  await camille.reload();
  const card = camille.getByTestId('advice-card').filter({ hasText: AVANT });
  await expect(card.getByText('Nouveau', { exact: true })).toBeVisible();
  await card.locator('summary').click();
  await expect(card.getByText('Prépare tes affaires : dossard')).toBeVisible();
  await expect(camille.getByText('Conseils généraux, pas un avis médical.', { exact: false })).toBeVisible();
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'conseils-eleve-390', true);
  await noah.goto(`/athlete/${WS_A}/conseils`);
  await expect(noah.getByTestId('advice-card').filter({ hasText: AVANT })).toBeVisible();

  // Une fiche écrite pour Noah seul.
  await coach.getByRole('button', { name: 'Nouvelle fiche' }).click();
  await coach.getByLabel('Pour qui').selectOption('athlete');
  await coach.getByLabel('Élève', { exact: true }).selectOption({ label: 'Noah Dubois' });
  await coach.getByLabel('Titre').fill('Ton plan pour le 10 km');
  await coach.getByLabel('Conseil').fill('Pars prudemment.\n• Les deux premiers kilomètres à l’allure prévue.');
  await coach.getByRole('button', { name: 'Enregistrer' }).click();
  const forNoah = coach.getByTestId('advice-mine').filter({ hasText: 'Ton plan pour le 10 km' });
  await forNoah.locator('summary').click();
  await forNoah.getByRole('button', { name: 'Publier · Noah Dubois' }).click();
  await expect(forNoah.getByText('Publiée', { exact: true })).toBeVisible();
  await noah.reload();
  await expect(noah.getByTestId('advice-card').filter({ hasText: 'Ton plan pour le 10 km' })).toBeVisible();
  await camille.reload();
  await expect(camille.getByTestId('advice-card').filter({ hasText: 'Ton plan pour le 10 km' })).toHaveCount(0);

  // Un PDF devient des fiches proposées ; le coach les garde en brouillon.
  await coach.getByTestId('advice-pdf').setInputFiles({ name: 'nutrition.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%test\n') });
  await expect(coach.getByText('2 fiches proposées, à relire')).toBeVisible();
  await coach.getByRole('button', { name: 'Garder 2 fiches en brouillon' }).click();
  await expect(coach.getByTestId('advice-mine').filter({ hasText: 'Exemple : boire régulièrement' }).getByText('Brouillon', { exact: true })).toBeVisible();

  // Droits : l’élève ne peut pas écrire de fiche.
  const refused = await camille.evaluate(async (wid) => (await fetch(`/api/v1/workspaces/${wid}/advice`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ theme: 'nutrition', title: 'Pirate', body: 'Non' }),
  })).status, WS_A);
  expect(refused).toBe(404);

  // L’élève sur ordinateur : les cinq onglets tiennent en haut, rien ne déborde.
  const wide = await as(browser, 'Camille Laurent', { width: 1440, height: 900 });
  await wide.goto(`/athlete/${WS_A}/conseils`);
  await expect(wide.getByTestId('advice-card').filter({ hasText: AVANT })).toBeVisible();
  expect(await overflow(wide)).toBe(0);
  await shot(wide, 'conseils-eleve-1440');

  // Le coach au téléphone : rien ne déborde.
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/conseils`);
  await expect(phone.getByRole('heading', { name: 'Mes fiches' })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'conseils-coach-390');
});
