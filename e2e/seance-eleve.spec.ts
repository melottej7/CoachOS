import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-255 · L’élève ajoute une séance faite hors programme (téléphone) ; son coach la voit dans son calendrier,
 * marquée « Hors programme », avec son retour. Décision 2026-12-10-seance-libre-rapide : quatre touchers (sport, jour,
 * durée, ressenti), détails repliés ; « + » rond et « Ajouter » sur un jour de repos passé.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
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

test('élève : ajouter une séance faite ; le coach la voit marquée', async ({ browser }) => {
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  await noah.goto(`/athlete/${WS_A}/schedule`);
  await noah.getByTestId('schedule-fab').click();
  await noah.waitForURL(/\/workouts\/new/);
  // Des séances du programme attendent un retour : on choisit « Une autre séance ».
  await expect(noah.getByRole('heading', { name: /J’ai fait une séance|Ajouter une séance/ })).toBeVisible();
  const other = noah.getByRole('link', { name: /Une autre séance/ });
  if (await other.count()) await other.click();
  await expect(noah.getByRole('heading', { name: 'Ajouter une séance' })).toBeVisible();
  await noah.getByRole('radio', { name: 'Cyclisme', exact: true }).check();
  await noah.getByRole('radio', { name: 'Hier', exact: true }).check();
  await noah.getByRole('button', { name: '1 h', exact: true }).click();
  await expect(noah.getByLabel('Durée (minutes)')).toHaveValue('60');
  await noah.getByLabel('Durée (minutes)').fill('75');
  await noah.getByRole('radio', { name: 'Moyen', exact: true }).check();
  await noah.getByText('Ajouter des détails').click();
  await noah.getByLabel('Distance (km)').fill('32,5');
  await noah.getByLabel('Nom').fill('Sortie vélo du club');
  await noah.getByLabel('Un mot pour ton coach').fill('Belle sortie, un peu de vent');
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'seance-eleve-390');
  await noah.getByRole('button', { name: 'Ajouter la séance' }).click();
  await noah.waitForURL(/\/schedule\?week=/);
  await expect(noah.getByText('Séance ajoutée')).toBeVisible();
  await expect(noah.getByText('Sortie vélo du club').first()).toBeVisible();
  await shot(noah, 'seance-eleve-programme-390');

  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}`);
  const card = coach.getByRole('link', { name: /Sortie vélo du club/ });
  await expect(card).toBeVisible();
  await expect(card.getByText('Hors programme')).toBeVisible();
  await shot(coach, 'seance-eleve-coach-1440');
  // Dans la conversation et le retour : non prévue, sans « Prévu » à comparer.
  await coach.goto(`/coach/${WS_A}/messages/${NOAH}`);
  await expect(coach.getByText('Séance hors programme, ajoutée par l’élève').first()).toBeVisible();
  await coach.getByRole('link', { name: 'Détail' }).first().click();
  await coach.waitForURL(/\/review\//);
  await expect(coach.getByText('Séance non prévue, ajoutée par Noah')).toBeVisible();
  await expect(coach.getByRole('heading', { name: 'Prévu' })).toHaveCount(0);
  await shot(coach, 'seance-eleve-retour-1440');
});

test('élève : « Ajouter » sur un jour de repos passé ouvre le formulaire à ce jour', async ({ browser }) => {
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  await noah.goto(`/athlete/${WS_A}/schedule`);
  const add = noah.getByRole('link', { name: /^Ajouter une séance faite, / }).first();
  if (!(await add.count())) test.skip(true, 'aucun jour de repos passé cette semaine');
  const href = await add.getAttribute('href');
  await add.click();
  await expect(noah.getByRole('heading', { name: 'Ajouter une séance' })).toBeVisible();
  expect(href).toMatch(/date=\d{4}-\d{2}-\d{2}/);
});

test('élève : « J’ai fait une séance » sur Aujourd’hui demande d’abord si c’était une séance du programme', async ({ browser }) => {
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  await noah.goto(`/athlete/${WS_A}/today`);
  const did = noah.getByRole('link', { name: 'J’ai fait une séance' }).first();
  await did.click();
  await noah.waitForURL(/\/workouts\/new/);
  const planned = noah.getByRole('heading', { name: 'Une séance de ton programme ?' });
  if (!(await planned.count())) test.skip(true, 'aucune séance du programme sans retour');
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'jai-fait-choix-390');
  await noah.getByRole('list', { name: 'Séances du programme sans retour' }).getByRole('link').first().click();
  await noah.waitForURL(/\/workouts\/[^/]+\/feedback/);
});
