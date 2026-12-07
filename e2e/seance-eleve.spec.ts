import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-255 · L’élève ajoute une séance faite hors programme (téléphone) ; son coach la voit dans son calendrier,
 * marquée « Ajoutée par l’élève », avec son retour.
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
  await noah.getByRole('link', { name: 'Ajouter une séance faite' }).first().click();
  await expect(noah.getByRole('heading', { name: 'Ajouter une séance' })).toBeVisible();
  await noah.getByLabel('Sport').selectOption('cycling');
  await noah.getByLabel('Durée (minutes)').fill('75');
  await noah.getByLabel('Distance (km)').fill('32,5');
  await noah.getByLabel('Nom').fill('Sortie vélo du club');
  await noah.getByLabel('Un mot pour ton coach').fill('Belle sortie, un peu de vent');
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'seance-eleve-390');
  await noah.getByRole('button', { name: 'Ajouter la séance' }).click();
  await noah.waitForURL(/\/schedule\?week=/);
  await expect(noah.getByText('Sortie vélo du club').first()).toBeVisible();

  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}`);
  const card = coach.getByRole('link', { name: /Sortie vélo du club/ });
  await expect(card).toBeVisible();
  await expect(card.getByText('Ajoutée par l’élève')).toBeVisible();
  await shot(coach, 'seance-eleve-coach-1440');
});
