import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-260 · Strava relié par l’élève (faux Strava de démonstration) : l’élève relie son compte au téléphone (390 px),
 * annule puis autorise, choisit sa sortie dans son retour ; le coach (1440 px) lit « Choisie dans son compte Strava ».
 * Le coach ne lit jamais le compte Strava de l’élève ; l’élève délie. La séance du test est créée et publiée par le coach,
 * au jour de la sortie « Footing du matin » du faux Strava : rien ne dépend des autres parcours. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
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

/** Le coach crée et publie une course de 45 min pour Camille, le jour (UTC) de « Footing du matin » du faux Strava. */
async function plannedRun(coach: Page, title: string): Promise<string> {
  const headers = { 'content-type': 'application/json', origin: ORIGIN };
  const r = await coach.request.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/workouts`, {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
    data: { data: { localDate: new Date().toISOString().slice(0, 10), timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title, instructions: null, durationSeconds: 2700, distanceM: null, intervals: [] } },
  });
  expect(r.status(), await r.text()).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  const pub = await coach.request.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/publications`, {
    headers: { ...headers, 'idempotency-key': crypto.randomUUID() }, data: { changes: [{ id, revision: 1 }] },
  });
  expect(pub.status(), await pub.text()).toBeLessThan(300);
  return id;
}

test('relier Strava, choisir sa sortie dans son retour, le coach la lit, puis délier', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', 1440);
  const title = `Footing Strava ${Date.now().toString(36)}`;
  const sid = await plannedRun(coach, title);
  const camille = await as(browser, 'Camille Laurent', 390);
  await camille.goto(`/athlete/${WS_A}/setup#strava`);
  const card = camille.locator('#strava');
  await expect(card.getByText('Strava', { exact: true })).toBeVisible();
  await expect(card.getByText(/Rien ne part à une IA/)).toBeVisible();

  // Annuler sur Strava : rien n’est relié, un message le dit.
  await card.getByRole('link', { name: 'Relier mon compte Strava' }).click();
  await expect(camille.getByRole('heading', { name: 'Strava · simulation' })).toBeVisible();
  await camille.getByRole('link', { name: 'Annuler' }).click();
  await camille.waitForURL(/strava=refuse/);
  await expect(camille.getByText('Strava n’a pas été relié')).toBeVisible();

  // Autoriser : relié.
  await camille.locator('#strava').getByRole('link', { name: 'Relier mon compte Strava' }).click();
  await camille.getByRole('link', { name: 'Autoriser' }).click();
  await camille.waitForURL(/strava=ok/);
  await expect(camille.getByText('Strava est relié')).toBeVisible();
  await expect(camille.locator('#strava').getByText('Relié', { exact: true })).toHaveCount(1);
  await shot(camille, 'strava-profil-390');
  expect(await overflow(camille)).toBe(0);

  // Le retour : « Depuis Strava », la sortie du jour proposée, durée et distance remplies.
  // D-276 : depuis la séance, « Séance faite ? » › « Depuis Strava » : « Faite » est choisi et la liste s’ouvre seule.
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(camille.getByText('Séance faite ?')).toBeVisible();
  await expect(camille.getByRole('link', { name: 'J’ai fait ma séance' })).toBeVisible();
  await shot(camille, 'strava-seance-390');
  await camille.getByRole('link', { name: 'Depuis Strava' }).click();
  await camille.waitForURL(/\/feedback\?strava=1$/);
  await expect(camille.locator('#state-completed')).toBeChecked();
  const list = camille.locator('#strava-list');
  await expect(list.getByText('Tes activités Strava')).toBeVisible();
  const morning = list.getByRole('listitem').filter({ hasText: 'Footing du matin' });
  await expect(morning.getByText('Ta séance ?')).toBeVisible();
  await expect(list.getByText('Sortie longue')).toHaveCount(0); // il y a cinq jours : hors des jours proposés
  await shot(camille, 'strava-liste-390');
  expect(await overflow(camille)).toBe(0);
  await morning.getByRole('button', { name: 'Ajouter Footing du matin à mon retour' }).click();
  await expect(camille.getByText(/Strava · Course à pied · 45 min · 8,12 km · D\+ 64 m/)).toBeVisible();
  await expect(camille.locator('#duration')).toHaveValue('45');
  await expect(camille.locator('#distance')).toHaveValue('8,12');
  await camille.setViewportSize({ width: 1440, height: 900 });
  await expect(camille.getByText(/Strava · Course à pied · 45 min/)).toBeVisible();
  expect(await overflow(camille)).toBe(0);
  await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
  await camille.waitForURL(/notice=sent/);
  await camille.setViewportSize({ width: 390, height: 900 });

  // Le coach lit l’activité choisie, et rien d’autre de Strava.
  await coach.goto(`/coach/${WS_A}/review`);
  await coach.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: title }).click();
  await expect(coach.getByText('Choisie dans son compte Strava')).toBeVisible();
  await expect(coach.getByText(/Strava · Course à pied · 45 min .*8,1.*km · D\+ 64 m/)).toBeVisible();
  await expect(coach.getByText('Sortie vélo')).toHaveCount(0);
  await shot(coach, 'strava-coach-1440');
  expect(await overflow(coach)).toBe(0);
  await coach.setViewportSize({ width: 390, height: 900 });
  await expect(coach.getByText('Choisie dans son compte Strava')).toBeVisible();
  await shot(coach, 'strava-coach-390');
  expect(await overflow(coach)).toBe(0);
  await coach.setViewportSize({ width: 1440, height: 900 });

  // Droits : le compte Strava de l’élève ne se lit que par lui.
  const q = 'from=2026-01-01&to=2026-01-05';
  expect((await coach.request.get(`/api/v1/workspaces/${WS_A}/strava/activities?${q}`)).status()).toBe(404);
  expect((await camille.request.get(`/api/v1/workspaces/${WS_A}/strava/activities?${q}`)).status()).toBe(200);
  const noah = await as(browser, 'Noah Dubois', 390);
  expect((await noah.request.get(`/api/v1/workspaces/${WS_A}/strava/activities?${q}`)).status()).toBe(409);
  await coach.goto(`/athlete/${WS_A}/setup`);
  await expect(coach.locator('#strava')).toHaveCount(0);

  // Délier : l’élève confirme, la carte revient à « Relier ».
  await camille.goto(`/athlete/${WS_A}/setup#strava`);
  await camille.locator('#strava').getByRole('button', { name: 'Délier Strava' }).click();
  await expect(camille.getByText('Tes retours déjà envoyés restent tels quels.')).toBeVisible();
  await camille.locator('#strava').getByRole('button', { name: 'Délier Strava' }).click();
  await expect(camille.locator('#strava').getByRole('link', { name: 'Relier mon compte Strava' })).toBeVisible();
  await camille.setViewportSize({ width: 1440, height: 900 });
  await expect(camille.locator('#strava').getByText(/Rien ne part à une IA/)).toBeVisible();
  expect(await overflow(camille)).toBe(0);

  // Retour de Strava dans un navigateur sans la session (iPhone : app installée et Safari séparés) : page simple.
  const outside = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await outside.goto(`/strava/relie?r=ok&w=${WS_A}`);
  await expect(outside.getByText('Strava est relié')).toBeVisible();
  await expect(outside.getByRole('link', { name: 'Revenir à CoachOS' })).toHaveAttribute('href', `/athlete/${WS_A}/setup#strava`);
  expect(await overflow(outside)).toBe(0);
  await outside.close();
});

/** Décision 2026-12-10-seance-libre-strava : une séance hors programme se remplit depuis Strava ; le coach voit d’où viennent les chiffres. */
test('séance hors programme depuis Strava : formulaire rempli, provenance chez le coach', async ({ browser }) => {
  const camille = await as(browser, 'Camille Laurent', 390);
  await camille.goto(`/athlete/${WS_A}/setup#strava`);
  await camille.locator('#strava').getByRole('link', { name: 'Relier mon compte Strava' }).click();
  await camille.getByRole('link', { name: 'Autoriser' }).click();
  await camille.waitForURL(/strava=ok/);

  await camille.goto(`/athlete/${WS_A}/workouts/new?autre=1`);
  await expect(camille.getByText('Déjà sur Strava ?')).toBeVisible();
  await camille.getByRole('button', { name: 'Depuis Strava' }).click();
  const list = camille.locator('#strava-list');
  await expect(list.getByText(/du .* au /)).toBeVisible(); // 14 jours en arrière, rien de « prévu » à suggérer
  await expect(list.getByText('Ta séance ?')).toHaveCount(0);
  // « Footing du matin » est déjà rattachée par le parcours précédent : on prend le fractionné d’avant-hier, avec ses tours.
  await list.getByRole('listitem').filter({ hasText: 'Fractionné 3 × 1000' }).getByRole('button', { name: /^Ajouter Fractionné/ }).click();
  await expect(camille.getByText(/7 tours/)).toBeVisible();
  await expect(camille.getByLabel('Durée (minutes)')).toHaveValue('41');
  await expect(camille.getByRole('radio', { name: 'Course à pied', exact: true })).toBeChecked();
  await expect(camille.getByRole('radio', { name: 'Autre jour', exact: true })).toBeChecked();
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'seance-libre-strava-390');
  await camille.getByRole('button', { name: 'Ajouter la séance' }).click();
  await camille.waitForURL(/ajoutee=1/);

  const coach = await as(browser, 'Marine Roy', 1440);
  await coach.goto(`/coach/${WS_A}/review`);
  await coach.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: 'Camille' }).filter({ hasText: 'Fractionné 3 × 1000' }).first().click();
  await expect(coach.getByText('Séance non prévue, ajoutée par Camille')).toBeVisible();
  await expect(coach.getByText('Choisie dans son compte Strava')).toBeVisible();
  // Décision 2026-12-10-blocs-de-seance : les blocs tirés des tours, sans IA.
  const blocs = coach.getByTestId('lap-blocks');
  await expect(blocs.getByText('3 blocs rapides')).toBeVisible();
  await expect(blocs.getByText(/3:51 \/km en moyenne/)).toBeVisible();
  await blocs.getByText('Voir les 7 tours').click();
  await expect(blocs.getByRole('listitem').filter({ hasText: 'bloc rapide' })).toHaveCount(3);
  await shot(coach, 'seance-libre-strava-coach-1440');
  await coach.setViewportSize({ width: 390, height: 900 });
  expect(await overflow(coach)).toBe(0);
  await blocs.scrollIntoViewIfNeeded();
  await shot(coach, 'blocs-coach-390');

  await camille.goto(`/athlete/${WS_A}/setup#strava`);
  await camille.locator('#strava').getByRole('button', { name: 'Délier Strava' }).click();
  await camille.locator('#strava').getByRole('button', { name: 'Délier Strava' }).click();
  await expect(camille.locator('#strava').getByRole('link', { name: 'Relier mon compte Strava' })).toBeVisible();
});
