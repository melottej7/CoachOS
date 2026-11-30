import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-205 · Finition de la bibliothèque. Une petite image pour chaque exercice (dessin de la machine, sinon pictogramme
 * du groupe) dans le sélecteur, la carte de la séance et la bibliothèque ; « Changer » à côté du nom ; machines
 * repliées tant qu’on ne cherche rien ; sommaire de la page Séances types. Coach à 1440 et 390 px ; élève à 390 et 1440 px.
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
/** Vignette d’une ligne : un dessin (svg) dans un cadre décoratif. */
const thumb = (row: ReturnType<Page['locator']>) => row.locator('[aria-hidden="true"] svg').first();

test('vignettes d’exercices, « Changer » d’un geste, machines repliées, sommaire', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const mine = `Planche dynamique ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.evaluate(async ({ wid, mine }) => {
    const r = await fetch(`/api/v1/workspaces/${wid}/exercises`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ name: mine, muscle: 'core' }) });
    if (r.status !== 201) throw new Error(`exercice : ${r.status}`);
  }, { wid: WS_A, mine });

  // Le sélecteur : chaque ligne a sa vignette, machine comme exercice à moi.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(`Vignettes e2e ${tag}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = coach.getByRole('dialog', { name: 'Ajouter des exercices' });
  await sheet.getByRole('radio', { name: 'Tous' }).click();
  const search = sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' });
  await search.fill(`planche ${tag}`);
  const mineRow = sheet.getByRole('button', { name: new RegExp(`^${mine}`) });
  await expect(thumb(mineRow)).toBeVisible();
  await mineRow.click();
  await search.fill('presse cuisses');
  const pressRow = sheet.getByRole('button', { name: /^Presse à cuisses(\s|$)/ }).first();
  await expect(thumb(pressRow)).toBeVisible();
  // Toutes les lignes visibles ont une vignette ; leurs noms restent lisibles par un lecteur d’écran.
  // Les lignes elles-mêmes (l’étoile, à côté, est aussi un bouton à bascule).
  const rows = sheet.locator('li > button[aria-pressed]');
  const n = await rows.count();
  expect(n).toBeGreaterThan(1);
  for (let k = 0; k < n; k++) await expect(thumb(rows.nth(k))).toBeAttached();
  await shot(coach, 'vignettes-selecteur-1440');
  await pressRow.click();
  await sheet.getByRole('button', { name: 'Ajouter 2 exercices' }).click();

  // La carte : vignette et « Changer » à côté du nom ; « Changer » rouvre le même panneau.
  const one = coach.getByRole('group', { name: 'Bloc 1' });
  await expect(one.getByLabel('Exercice')).toHaveValue(mine);
  await expect(thumb(one)).toBeVisible();
  const change = one.getByRole('button', { name: 'Choisir dans ma bibliothèque' });
  await expect(change).toContainText('Changer');
  const field = await one.getByLabel('Exercice').boundingBox();
  const button = await change.boundingBox();
  expect(Math.abs(field!.y - button!.y)).toBeLessThan(field!.height);
  await change.click();
  const pick = coach.getByRole('dialog', { name: 'Choisir un exercice' });
  await pick.getByRole('searchbox').fill('presse cuisses pieds hauts');
  await pick.getByRole('button', { name: /^Presse à cuisses pieds hauts/ }).first().click();
  await expect(one.getByLabel('Exercice')).toHaveValue('Presse à cuisses pieds hauts');
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'vignettes-carte-1440');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);

  // Bibliothèque › Exercices : vignettes ; machines repliées tant qu’on ne cherche rien.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await expect(thumb(coach.locator('button[aria-expanded]').filter({ hasText: mine }))).toBeVisible();
  await expect(coach.getByRole('heading', { name: 'Machines de salle' })).toBeVisible();
  await expect(coach.locator('#mc-presse-a-cuisses')).toHaveCount(0);
  await coach.getByRole('button', { name: /^Voir les \d+ exercices sur machine$/ }).click();
  const machines = coach.getByRole('region', { name: 'Machines de salle' });
  await machines.getByText('Presse à cuisses', { exact: true }).first().click();
  // La presse, ajoutée depuis la séance, est reconnue ; ses voisines gardent leur case et leur vignette.
  await expect(machines.getByText('déjà dans ta bibliothèque').first()).toBeVisible();
  await expect(machines.locator('[id^="mc-presse"]').first()).toBeVisible();
  await expect(thumb(machines.locator('li li').first())).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // Séances types : un sommaire mène aux semaines types et aux blocs.
  await coach.goto(`/coach/${WS_A}/library`);
  const nav = coach.getByRole('navigation', { name: 'Sur cette page' });
  await expect(nav.getByRole('link', { name: /^Séances types · \d+$/ })).toBeVisible();
  await nav.getByRole('link', { name: /^Mes blocs · \d+$/ }).click();
  await expect(coach).toHaveURL(/#blocs$/);

  // Au téléphone : sélecteur, carte et liste tiennent dans l’écran.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Tous' }).click();
  await search.fill('presse');
  await expect(thumb(sheet.getByRole('button', { name: /^Presse à cuisses(\s|$)/ }).first())).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'vignettes-selecteur-390');
  await sheet.getByRole('button', { name: /^Presse à cuisses(\s|$)/ }).first().click();
  await sheet.getByRole('button', { name: 'Ajouter 1 exercice' }).click();
  await expect(coach.getByRole('group', { name: 'Bloc 1' }).getByRole('button', { name: 'Choisir dans ma bibliothèque' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'vignettes-carte-390');
  await coach.goto(`/coach/${WS_A}/exercises`);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'vignettes-exercices-390');

  // L’élève : la bibliothèque du coach lui reste fermée.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/coach/${WS_A}/exercises`);
  await expect(p.getByRole('heading', { name: 'Page indisponible' }).first()).toBeVisible();
  await expect(p.getByText(mine)).toHaveCount(0);
  expect(await overflow(p)).toBe(0);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.reload();
  await expect(p.getByRole('heading', { name: 'Page indisponible' }).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
});
