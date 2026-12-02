import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-234 · Un programme importé va droit chez un élève : depuis son calendrier (1440 px) puis au téléphone (390 px), aperçu
 * daté, brouillons, rien de visible pour l’élève avant « Publier » ; ensuite l’élève voit sa séance. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, width: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('importer un programme chez un élève, puis le publier', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', 1440);
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}`);
  await coach.getByRole('link', { name: 'Importer un programme' }).click();
  await expect(coach.getByRole('heading', { level: 1, name: 'Importer un programme pour Noah' })).toBeVisible();
  // Trois semaines plus tard : rien n’est déjà prévu ce jour-là.
  const start = coach.getByLabel('Sa première semaine commence');
  await start.selectOption({ index: 18 });
  await coach.locator('#pimp-text').fill("Transfert\nS1\nMar · Vélo transféré 30' Z2\nDim · Vélo long transféré 1h Z2");
  await expect(coach.getByRole('button', { name: 'Ajouter 2 brouillons chez Noah' })).toBeEnabled();
  // Changer d’élève garde le texte lu.
  await coach.getByLabel('Pour qui ?').selectOption('');
  await expect(coach.getByRole('heading', { level: 1, name: 'Importer un programme', exact: true })).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Enregistrer le programme type' })).toBeVisible();
  await coach.getByLabel('Pour qui ?').selectOption(NOAH);
  await start.selectOption({ index: 18 });
  await shot(coach, 'import-eleve-1440');
  expect(await overflow(coach)).toBe(0);
  await coach.getByRole('button', { name: 'Ajouter 2 brouillons chez Noah' }).click();
  await expect(coach.getByText('2 brouillons ajoutés chez Noah')).toBeVisible();
  await expect(coach.getByRole('button', { name: /Ajouter .* chez Noah/ })).toHaveCount(0); // pas de double import

  const monday = new URL((await coach.getByRole('link', { name: 'Voir la semaine de Noah' }).getAttribute('href'))!, 'http://x').searchParams.get('week')!;
  const noah = await as(browser, 'Noah Dubois', 390);
  await noah.goto(`/athlete/${WS_A}/schedule?week=${monday}`);
  await expect(noah.getByText('Vélo transféré')).toHaveCount(0);

  await coach.getByRole('button', { name: 'Publier les 2 séances' }).click();
  await coach.getByRole('button', { name: 'Oui, publier pour Noah' }).click();
  await expect(coach.getByText('2 séances publiées : Noah les voit maintenant')).toBeVisible();
  await noah.reload();
  await expect(noah.getByText('Vélo transféré').first()).toBeVisible();
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'import-eleve-vu-390');

  // Au téléphone, depuis la fiche : les jours passés de la semaine en cours sont décochés d’office, un jour occupé est signalé.
  const phone = await as(browser, 'Marine Roy', 390);
  await phone.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  await phone.getByRole('link', { name: 'Importer un programme' }).click();
  await phone.getByLabel('Sa première semaine commence').selectOption(monday);
  await phone.locator('#pimp-text').fill("S1\nMar · Footing en double 30' Z2");
  await expect(phone.getByText('Noah a déjà une séance ce jour-là')).toBeVisible();
  await expect(phone.getByText(/Rien n’est remplacé/)).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'import-eleve-390');
});
