import { expect, test, type Browser, type Page } from '@playwright/test';
import { picker } from './exercices';

/**
 * D-197 · D-199 · Un seul sélecteur d’exercices dans la séance. Le coach (1440 px) ouvre « Exercice », crée un exercice
 * qui manque sans quitter la séance, choisit une machine dans la même liste (aperçu compris), les ajoute dans l’ordre,
 * retrouve ses récents, remplace l’exercice d’une carte ; à 390 px le panneau tient dans l’écran et un nom écrit à la
 * main se range encore depuis la carte. L’élève (390 px) lit la séance et ne peut rien créer dans la bibliothèque.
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

test('sélecteur d’exercices : créer, choisir une machine, récents, remplacer, sans quitter la séance', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const name = `Marché du fermier ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const newUrl = `/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`;
  await coach.goto(newUrl);
  await coach.locator('#title').fill(`Sélecteur e2e ${tag}`);
  await coach.locator('#sport').selectOption('strength');
  // Une seule porte : plus de bouton « Machines » à côté.
  await expect(coach.getByRole('button', { name: /^Machines/ })).toHaveCount(0);
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = picker(coach);
  const search = sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' });
  await expect(search).toBeFocused();
  await sheet.getByRole('radio', { name: 'Tous' }).click();

  // Un exercice qui manque : écrit, créé dans un groupe en un toucher, choisi en premier.
  await search.fill(name);
  await expect(sheet.getByText('n’est pas dans ta bibliothèque.')).toBeVisible();
  await sheet.getByRole('group', { name: `Créer « ${name} » dans quel groupe` }).getByRole('button', { name: 'Corps entier' }).click();
  await expect(sheet.getByRole('button', { name: `Retirer ${name}` })).toBeVisible();
  await expect(search).toHaveValue('');

  // Une machine dans la même recherche, sans accents ; son aperçu s’ouvre sans fermer le panneau.
  await search.fill('cuisses presse');
  const press = sheet.getByRole('button', { name: /^Presse à cuisses(\s|$)/ }).first();
  await expect(press).toBeVisible();
  await sheet.getByRole('button', { name: 'Aperçu : Presse à cuisses', exact: true }).first().click();
  await expect(sheet.getByText(/Réglages/).first()).toBeVisible();
  await shot(coach, 'selecteur-coach-1440');
  // Entrée choisit le premier résultat et n’enregistre jamais la séance.
  await search.press('Enter');
  await expect(search).toHaveValue('');
  await expect(coach).toHaveURL(new RegExp('/workouts/new'));
  await expect(sheet.getByRole('list', { name: 'Exercices choisis, dans l’ordre' }).getByRole('button')).toHaveText([new RegExp(`^1${name}`), /^2Presse à cuisses/]);
  await sheet.getByRole('button', { name: 'Ajouter 2 exercices' }).click();
  await expect(sheet).toBeHidden();

  // Deux cartes, dans l’ordre, reliées à la bibliothèque.
  await expect(coach.getByRole('group', { name: 'Bloc 1' }).getByLabel('Exercice')).toHaveValue(name);
  await expect(coach.getByRole('group', { name: 'Bloc 2' }).getByLabel('Exercice')).toHaveValue('Presse à cuisses');
  await expect(coach.getByText('Pas dans ta bibliothèque')).toHaveCount(0);
  expect(await overflow(coach)).toBe(0);

  // Rouvert : les récents en tête, « Déjà dans la séance » ; ajouter tel quel reste possible.
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const recents = sheet.getByRole('region', { name: 'Récents' });
  await expect(recents.getByRole('button', { name: new RegExp(`^${name}.*Déjà dans la séance`) })).toBeVisible();
  await expect(recents.getByRole('button', { name: /^Presse à cuisses.*Déjà dans la séance/ })).toBeVisible();
  await search.fill(`Libre ${tag}`);
  await sheet.getByRole('button', { name: 'Ajouter sans le créer' }).click();
  await sheet.getByRole('button', { name: 'Ajouter 1 exercice' }).click();
  const three = coach.getByRole('group', { name: 'Bloc 3' });
  await expect(three.getByLabel('Exercice')).toHaveValue(`Libre ${tag}`);
  await expect(three.getByText('Pas dans ta bibliothèque')).toBeVisible();

  // Remplacer l’exercice d’une carte : le même panneau, un toucher.
  await three.getByRole('button', { name: 'Choisir dans ma bibliothèque' }).click();
  const one = coach.getByRole('dialog', { name: 'Choisir un exercice' });
  await one.getByRole('searchbox').fill(`fermier ${tag}`);
  await one.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  await expect(one).toBeHidden();
  await expect(three.getByLabel('Exercice')).toHaveValue(name);
  await expect(three.getByText('Pas dans ta bibliothèque')).toHaveCount(0);

  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Au téléphone : le panneau prend l’écran, rien ne déborde ; un groupe filtre la liste.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(newUrl);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  await expect(sheet.getByRole('region', { name: 'Récents' })).toBeVisible();
  await sheet.getByRole('radio', { name: 'Corps entier' }).click();
  await expect(sheet.getByRole('region', { name: 'Mes exercices' }).getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'selecteur-coach-390');
  await sheet.getByRole('button', { name: 'Fermer' }).click();

  // D-197 : un nom écrit à la main dans la carte se range encore en deux touchers.
  await coach.getByRole('button', { name: 'Circuit', exact: true }).click();
  const field = coach.getByLabel('Exercice', { exact: true }).first();
  await field.fill(name.toUpperCase());
  await expect(coach.getByText('Pas dans ta bibliothèque')).toHaveCount(0);
  await field.fill(`Autre ${tag}`);
  // D-205 : au téléphone, la vignette et « Changer » partagent la ligne ; le nom garde plus de 200 px (169 avant D-197).
  expect((await field.boundingBox())!.width).toBeGreaterThanOrEqual(200);
  await coach.getByRole('button', { name: 'Ranger dans ma bibliothèque' }).click();
  await coach.getByRole('group', { name: `Ranger « Autre ${tag} » dans quel groupe` }).getByRole('button', { name: 'Gainage' }).click();
  await expect(coach.getByText('Rangé dans ta bibliothèque, groupe « Gainage ».')).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // Bibliothèque › Exercices : recherche sans accents, mots dans le désordre, groupe compris.
  await coach.goto(`/coach/${WS_A}/exercises`);
  const lib = coach.getByRole('searchbox', { name: 'Chercher un exercice' });
  await lib.fill(`fermier marche ${tag}`);
  // La ligne de l’exercice (son étoile, D-203, porte aussi son nom).
  await expect(coach.locator('button[aria-expanded]').filter({ hasText: name })).toBeVisible();
  await lib.fill(`corps entier ${tag}`);
  // La ligne de l’exercice (son étoile, D-203, porte aussi son nom).
  await expect(coach.locator('button[aria-expanded]').filter({ hasText: name })).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // L’élève lit les noms dans sa séance ; la bibliothèque du coach lui reste fermée.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByText(name).first()).toBeVisible();
  await expect(p.getByText('Presse à cuisses').first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'selecteur-eleve-390');
  // Depuis sa page (même origine) : la création est refusée par les droits, pas par l’origine de la requête.
  const refused = await p.evaluate(async ({ wid, tag }) => {
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) });
    return [(await post(`/api/v1/workspaces/${wid}/exercises`, { name: `Interdit ${tag}`, muscle: 'legs' })).status, (await post(`/api/v1/workspaces/${wid}/exercises/machines`, { keys: ['presse-a-cuisses'] })).status];
  }, { wid: WS_A, tag });
  expect(refused).toEqual([404, 404]);
  await p.setViewportSize({ width: 1440, height: 900 });
  await expect(p.getByText(name).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
});
