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
  await coach.getByTestId('week-tools').getByText('Outils', { exact: true }).click();
  await coach.getByRole('link', { name: 'Importer un programme' }).click();
  await expect(coach.getByRole('heading', { level: 1, name: 'Importer un programme pour Noah' })).toBeVisible();
  const start = coach.getByLabel('Sa première semaine commence');
  await coach.locator('#pimp-text').fill("Transfert\nS1\nMar · Vélo transféré 30' Z2\nDim · Vélo long transféré 1h Z2");
  // Plusieurs semaines plus tard : rien n’est déjà prévu ce jour-là.
  await start.selectOption({ index: 18 });
  await expect(coach.getByRole('button', { name: 'Ajouter 2 brouillons chez Noah' })).toBeEnabled();
  // Changer de destination garde le texte lu et les séances décochées.
  await coach.getByRole('checkbox', { name: /Importer « .*long/ }).uncheck();
  await coach.locator('label').filter({ hasText: 'Pour le donner plus tard' }).click();
  await expect(coach.getByRole('heading', { level: 1, name: 'Importer un programme', exact: true })).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Enregistrer le programme type' })).toBeVisible();
  await coach.locator('label').filter({ hasText: 'Dans son calendrier' }).click();
  await coach.getByLabel('Quel élève ?').selectOption(NOAH);
  await start.selectOption({ index: 18 });
  await expect(coach.getByRole('button', { name: 'Ajouter 1 brouillon chez Noah' })).toBeEnabled();
  await coach.getByRole('checkbox', { name: /Importer « .*long/ }).check();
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
  // D-247 : depuis la fiche, « Créer son programme » mène aux trois façons ; l’import est sous « Depuis ta bibliothèque ».
  await phone.getByRole('link', { name: 'Créer son programme' }).click();
  await phone.getByRole('link', { name: 'ou importer un fichier (Excel, Word, photo)' }).click();
  await phone.locator('#pimp-text').fill("S1\nMar · Footing en double 30' Z2");
  await phone.getByLabel('Sa première semaine commence').selectOption(monday);
  await expect(phone.getByText('Noah a déjà une séance ce jour-là')).toBeVisible();
  await expect(phone.getByText(/Rien n’est remplacé/)).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'import-eleve-390');
});

/** D-237 · Sans partir d’un élève : le choix est en bas de l’aperçu, puis un programme rangé se donne depuis la bibliothèque. */
test('choisir l’élève au bout de l’import, ou plus tard depuis la bibliothèque', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', 390);
  await coach.goto(`/coach/${WS_A}/library/import?mode=programme`);
  await coach.locator('#pimp-text').fill("Programme à donner\nS1\nMar · Vélo à donner 30' Z2\nJeu · Vélo doux à donner 40' Z1");
  await expect(coach.getByRole('heading', { name: 'Où va ce programme ?' })).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Ajouter 2 brouillons' })).toBeDisabled();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'destination-390');

  // Bibliothèque d’abord, puis l’élève dans la foulée, sans relire les photos.
  await coach.locator('label').filter({ hasText: 'Pour le donner plus tard' }).click();
  await coach.getByRole('button', { name: 'Enregistrer le programme type' }).click();
  await expect(coach.getByText(/Programme type enregistré/)).toBeVisible();
  await coach.getByRole('button', { name: 'Donner à un élève' }).click();
  await coach.getByLabel('Quel élève ?').selectOption(NOAH);
  await coach.getByLabel('Sa première semaine commence').selectOption({ index: 20 });
  await expect(coach.getByRole('checkbox', { name: /Garder aussi/ })).toHaveCount(0); // déjà rangé
  await coach.getByRole('button', { name: 'Ajouter 2 brouillons chez Noah' }).click();
  await expect(coach.getByText('2 brouillons ajoutés chez Noah')).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Donner aussi à un autre élève' })).toBeVisible();

  // Depuis la bibliothèque, sur grand écran.
  const desk = await as(browser, 'Marine Roy', 1440);
  await desk.goto(`/coach/${WS_A}/library`);
  const row = desk.locator('#semaines li').filter({ has: desk.getByRole('heading', { name: 'Programme à donner' }) });
  await expect(row).toHaveCount(1); // rangé une seule fois
  await row.getByRole('button', { name: 'Donner à un élève' }).click();
  await expect(row.getByRole('button', { name: 'Ajouter 2 brouillons' })).toBeDisabled();
  await row.getByLabel('Quel élève ?').selectOption(NOAH);
  await row.getByLabel('Sa première semaine commence').selectOption({ index: 22 });
  expect(await overflow(desk)).toBe(0);
  if (process.env.SHOTS) await row.screenshot({ path: `${process.env.SHOTS}/donner-1440.png` });
  await coach.goto(`/coach/${WS_A}/library`);
  const small = coach.locator('#semaines li').filter({ has: coach.getByRole('heading', { name: 'Programme à donner' }) });
  await small.getByRole('button', { name: 'Donner à un élève' }).click();
  await small.getByLabel('Quel élève ?').selectOption(NOAH);
  expect(await overflow(coach)).toBe(0);
  if (process.env.SHOTS) await small.screenshot({ path: `${process.env.SHOTS}/donner-390.png` });
  await row.getByRole('button', { name: 'Ajouter 2 brouillons chez Noah' }).click();
  await expect(row.getByText('2 brouillons ajoutés chez Noah')).toBeVisible();
  const monday = new URL((await row.getByRole('link', { name: 'Voir la semaine de Noah' }).getAttribute('href'))!, 'http://x').searchParams.get('week')!;
  const noah = await as(browser, 'Noah Dubois', 390);
  await noah.goto(`/athlete/${WS_A}/schedule?week=${monday}`);
  await expect(noah.getByText('Vélo à donner')).toHaveCount(0);
  await row.getByRole('button', { name: 'Publier les 2 séances' }).click();
  await row.getByRole('button', { name: 'Oui, publier pour Noah' }).click();
  await expect(row.getByText('2 séances publiées : Noah les voit maintenant')).toBeVisible();
  await noah.reload();
  await expect(noah.getByText('Vélo à donner').first()).toBeVisible();
  await shot(noah, 'donne-vu-390');
});
