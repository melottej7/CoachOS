import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-203 · Favoris de la bibliothèque. Le coach (1440 px) pose une étoile sur un exercice et sur une séance type : ils
 * passent en tête de la bibliothèque, du sélecteur d’exercices et de « Partir d’une de mes séances » ; l’étoile se
 * retire depuis le sélecteur. Au téléphone (390 px), rien ne déborde. L’élève ne peut pas y toucher.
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

test('favoris : l’étoile met un exercice et une séance type en tête, partout', async ({ browser }) => {
  const tag = Date.now().toString(36);
  // Des noms en « Z » : derniers par ordre alphabétique, donc premiers seulement grâce à l’étoile.
  const exo = `Zèbre exercice ${tag}`;
  const seance = `Zèbre séance ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const ids = await coach.evaluate(async ({ wid, exo, seance }) => {
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) });
    const e = await post(`/api/v1/workspaces/${wid}/exercises`, { name: exo, muscle: 'legs' });
    const t = await post(`/api/v1/workspaces/${wid}/templates`, { category: 'endurance', workout: { sport: 'running', title: seance, instructions: null, durationSeconds: 2700, distanceM: null, intervals: [] } });
    if (e.status !== 201 || t.status !== 201) throw new Error(`création : ${e.status} ${t.status}`);
    return { exercise: ((await e.json()) as { id: string }).id, template: ((await t.json()) as { id: string }).id };
  }, { wid: WS_A, exo, seance });

  // Bibliothèque › Exercices : l’étoile, puis l’exercice en tête de liste.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await coach.getByRole('button', { name: `Mettre « ${exo} » en favori` }).click();
  await expect(coach.getByRole('button', { name: `Retirer « ${exo} » des favoris` })).toHaveAttribute('aria-pressed', 'true');
  await expect(coach.locator('button[aria-expanded]').first()).toContainText(exo);
  await expect(coach.getByText(/en favori\. Tes élèves/)).toBeVisible();
  await shot(coach, 'favoris-exercices-1440');

  // Séances types : l’étoile sur la carte, puis la carte en tête.
  await coach.goto(`/coach/${WS_A}/library`);
  // L’affichage change aussitôt ; on attend la réponse du serveur avant de recharger (la première compilation est lente en développement).
  const saved = coach.waitForResponse((r) => r.url().includes(`/templates/${ids.template}/favorite`) && r.status() === 200);
  await coach.getByRole('button', { name: `Mettre « ${seance} » en favori` }).click();
  await expect(coach.getByRole('button', { name: `Retirer « ${seance} » des favoris` })).toBeVisible();
  await saved;
  await expect(coach.getByRole('heading', { level: 3 }).first()).toHaveText(seance);
  // Après rechargement, l’étoile est toujours là (enregistrée, pas seulement affichée).
  await coach.reload();
  await expect(coach.getByRole('button', { name: `Retirer « ${seance} » des favoris` })).toHaveAttribute('aria-pressed', 'true');
  expect(await overflow(coach)).toBe(0);

  // Dans une nouvelle séance : « Favorites » en tête de « Partir d’une de mes séances ».
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.getByRole('button', { name: 'Partir d’une de mes séances' }).click();
  const types = coach.getByRole('dialog', { name: 'Partir d’une de mes séances' });
  // La séance type est en course à pied, le sport proposé d’office pour Camille.
  await expect(types.getByRole('region', { name: 'Favorites' }).getByRole('button', { name: new RegExp(`^${seance}`) })).toBeVisible();
  await shot(coach, 'favoris-seances-1440');
  await types.getByRole('button', { name: 'Fermer' }).click();

  // « Favoris » en tête du sélecteur d’exercices ; l’étoile s’y retire, la section disparaît.
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = coach.getByRole('dialog', { name: 'Ajouter des exercices' });
  await sheet.getByRole('radio', { name: 'Tous' }).click();
  const favs = sheet.getByRole('region', { name: 'Favoris' });
  await expect(favs.getByRole('button', { name: new RegExp(`^${exo}`) })).toBeVisible();
  // Dans « Mes exercices » aussi, il passe devant.
  await expect(sheet.getByRole('region', { name: 'Mes exercices' }).getByRole('listitem').first()).toContainText(exo);
  await favs.getByRole('button', { name: `Retirer « ${exo} » des favoris` }).click();
  await expect(sheet.getByRole('region', { name: 'Favoris' }).getByRole('button', { name: new RegExp(`^${exo}`) })).toHaveCount(0);
  // Remise, pour la suite : depuis « Mes exercices », sans quitter la séance.
  await sheet.getByRole('button', { name: `Mettre « ${exo} » en favori` }).first().click();
  await expect(sheet.getByRole('region', { name: 'Favoris' }).getByRole('button', { name: new RegExp(`^${exo}`) })).toBeVisible();
  // La séance en cours d’écriture n’a pas bougé : toujours la page de création, sport gardé.
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await expect(coach.locator('#sport')).toHaveValue('strength');

  // Au téléphone : l’étoile tient dans la ligne, rien ne déborde.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/exercises`);
  await expect(coach.getByRole('button', { name: `Retirer « ${exo} » des favoris` })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'favoris-exercices-390');
  await coach.goto(`/coach/${WS_A}/library`);
  await expect(coach.getByRole('button', { name: `Retirer « ${seance} » des favoris` })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  await expect(sheet.getByRole('region', { name: 'Favoris' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'favoris-selecteur-390');

  // L’élève : aucune étoile à poser, et l’enregistrement lui est refusé par les droits.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const refused = await p.evaluate(async ({ wid, ids }) => {
    const put = (url: string) => fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ favorite: false }) });
    return [(await put(`/api/v1/workspaces/${wid}/exercises/${ids.exercise}/favorite`)).status, (await put(`/api/v1/workspaces/${wid}/templates/${ids.template}/favorite`)).status];
  }, { wid: WS_A, ids });
  expect(refused).toEqual([404, 404]);
  await expect(p.getByRole('button', { name: /en favori|des favoris/ })).toHaveCount(0);
  expect(await overflow(p)).toBe(0);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.reload();
  await expect(p.getByRole('button', { name: /en favori|des favoris/ })).toHaveCount(0);
  expect(await overflow(p)).toBe(0);
  // Les étoiles du coach sont intactes.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await expect(coach.getByRole('button', { name: `Retirer « ${exo} » des favoris` })).toBeVisible();
});
