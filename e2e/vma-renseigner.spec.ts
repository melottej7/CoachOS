import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-270 · « Renseigner la VMA » : la tâche n’offrait que « Plus tard ». Quatre façons, chacune en un ou deux gestes :
 * prévoir un test (brouillon puis « Publier »), une course récente (formule, avis de l’IA), ses entraînements (sorties
 * transmises) et à la main. Rien n’est enregistré sans le coach ; valider ferme la tâche et garde l’origine. Coach sur
 * ordinateur (dossier) puis sur téléphone (Accueil). Droits : ni l’élève, ni un coach d’un autre espace. Photos si SHOTS.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const TASK = 'Renseigner la VMA · Noah Dubois';
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const json = (p: Page, method: 'post' | 'put', url: string, data: object) => p.request[method](url, {
  headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN }, data,
});
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('renseigner la VMA : test, course récente avec l’IA, entraînements, à la main ; la tâche se ferme', async ({ browser }) => {
  // Deux tailles d’écran, trois comptes et quatre façons : plus long qu’un parcours ordinaire, surtout à la première compilation.
  test.setTimeout(240_000);
  // Noah court et a rempli son bilan ; il a fait une sortie de 10 km en 55 min, dite dans son retour.
  const noah = await as(browser, 'Noah Dubois', PHONE);
  const prof = await json(noah, 'put', `/api/v1/workspaces/${WS_A}/athlete-profile`,
    { sport: 'running', practiceStatus: 'resumed', breakLength: '6to12m', resumedSince: '1to3m', experience: '1to3', weeklySessions: '2to3', longestRecent: '45to60', level: 'intermediate', mainGoal: 'Courir un 10 km' });
  expect(prof.status(), await prof.text()).toBeLessThan(300);
  const coach = await as(browser, 'Marine Roy', DESKTOP);
  expect((await json(coach, 'put', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/references`, { vmaKmh: null })).status()).toBe(200);
  const w = await json(coach, 'post', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts`,
    { data: { localDate: inDays(-3), timeZone: 'Europe/Brussels', sport: 'running', title: 'Sortie VMA e2e', durationSeconds: 3300, instructions: null, intervals: [] } });
  expect(w.status(), await w.text()).toBe(201);
  const sid = ((await w.json()) as { id: string }).id;
  expect((await json(coach, 'post', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/publications`, { changes: [{ id: sid, revision: 1 }] })).status()).toBeLessThan(300);
  const fb = await json(noah, 'put', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts/${sid}/feedback`,
    { publishedRevision: 1, expectedRevision: null, state: 'completed', durationSeconds: 3300, distanceM: 10000 });
  expect(fb.status(), await fb.text()).toBeLessThan(300);

  // Droits : ni l’élève, ni le coach d’un autre espace.
  expect((await noah.request.get(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/vma-help`)).status()).toBe(404);
  expect((await json(noah, 'post', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/vma-advice`, { meters: 10000, seconds: 2700, doneOn: inDays(-1) })).status()).toBe(404);
  const hugo = await as(browser, 'Hugo Petit', DESKTOP);
  expect((await hugo.request.get(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/vma-help`)).status()).toBe(404);

  // Ordinateur : dossier de Noah, « À faire » › « Renseigner » (son nom n’y est pas répété).
  await coach.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  const todo = coach.locator('#todo');
  await expect(todo.getByText('Renseigner la VMA', { exact: true })).toBeVisible();
  await todo.getByRole('button', { name: 'Renseigner la VMA de Noah Dubois' }).click();
  const panel = coach.getByRole('region', { name: 'Renseigner la VMA de Noah' });
  await expect(panel.getByText('Comment trouver la VMA de Noah ?')).toBeVisible();

  // 1. Prévoir un test : brouillon au premier jour libre, puis publié.
  await panel.getByRole('radio', { name: /^Prévoir un test/ }).check();
  await expect(panel.getByLabel('Test de 6 minutes')).toBeChecked();
  await expect(panel.getByLabel('Jour')).toHaveValue(inDays(1));
  await panel.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(panel.getByText(/« Test 6 minutes » est prévu en brouillon pour le/)).toBeVisible();
  await panel.getByRole('button', { name: 'Publier le test' }).click();
  await expect(panel.getByText(/« Test 6 minutes » est publié pour le/)).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Ouvrir la séance' })).toHaveAttribute('href', /\/workouts\/[0-9a-f-]{36}$/);

  // 2. Ses entraînements : la sortie transmise, le calcul ; rien d’enregistré tant que le coach ne valide pas.
  await panel.getByRole('radio', { name: /^Ses entraînements/ }).check();
  await expect(panel.getByText('VMA déduite : 15,6 km/h')).toBeVisible();
  await expect(panel.getByText(/Sortie VMA e2e · 10 km en 55:00 · 5:30 \/km/)).toBeVisible();
  await expect(panel.getByText(/÷ 0,7 ≈ 15,6 km\/h/)).toBeVisible();

  // 3. Course récente : 10 km en 45:00, formule, puis l’avis de l’IA (simulation) ; on garde l’avis.
  await panel.getByRole('radio', { name: /^Course récente/ }).check();
  await panel.getByRole('radio', { name: '10 km', exact: true }).check();
  await panel.getByLabel('Temps').fill('45:00');
  await expect(panel.getByText('VMA estimée : 15,7 km/h')).toBeVisible();
  await expect(panel.getByText(/vers 85 % de la VMA : 13,3 ÷ 0,85 ≈ 15,7 km\/h/)).toBeVisible();
  await panel.getByText('Demander l’avis de l’IA (chaleur, parcours, forme…)').click();
  await panel.getByLabel('Précisions').fill('Il faisait chaud.');
  await panel.getByRole('button', { name: 'Demander à l’IA' }).click();
  await expect(panel.getByText('L’IA propose 15,7 km/h')).toBeVisible();
  await shot(coach, 'vma-renseigner-1440');
  expect(await overflow(coach)).toBe(0);
  await panel.getByRole('button', { name: 'Mettre la VMA à 15,7 km/h' }).first().click();
  await expect(coach.getByText(/VMA de Noah : 15,7 km\/h, estimée d’après une course récente/)).toBeVisible();
  // Valider ferme la tâche.
  await expect(todo.getByText('Renseigner la VMA', { exact: true })).toHaveCount(0);
  // L’origine et la justification sont gardées.
  await coach.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs`);
  await expect(coach.getByText(/VMA estimée d’après une course récente le .* \(10 km en 45:00 le /)).toBeVisible();

  // Téléphone : sans VMA, la tâche revient sur l’Accueil ; « À la main ».
  expect((await json(coach, 'put', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/references`, { vmaKmh: null })).status()).toBe(200);
  const phone = await as(browser, 'Marine Roy', PHONE);
  await phone.goto(`/coach/${WS_A}/planning`);
  await phone.getByText(/^Sans urgence/).click(); // jamais pressé : replié sous la liste
  await expect(phone.getByText(TASK)).toBeVisible();
  await phone.getByRole('button', { name: 'Renseigner la VMA de Noah Dubois' }).click();
  const small = phone.getByRole('region', { name: 'Renseigner la VMA de Noah' });
  await expect(small.getByText(/prévu le/)).toBeVisible(); // le test publié est rappelé
  await small.getByRole('radio', { name: /^À la main/ }).check();
  await small.getByLabel('VMA').fill('35');
  await expect(small.getByText('Un nombre entre 6 et 30 km/h')).toBeVisible();
  await small.getByLabel('VMA').fill('16,2');
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'vma-renseigner-390');
  await small.getByRole('button', { name: 'Enregistrer la VMA' }).click();
  await expect(phone.getByText(/VMA de Noah : 16,2 km\/h, fixée par toi/)).toBeVisible();
  await expect(phone.getByText(TASK)).toHaveCount(0);

  // D-279 : dans Repères d’entraînement, une VMA déjà là se met à jour par les mêmes façons (test, performances).
  await coach.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs-title`);
  await coach.reload(); // même adresse qu’avant, ancre en plus : sans rechargement, la page garderait la VMA d’avant
  const refsPanel = coach.getByRole('region', { name: 'Renseigner la VMA de Noah' });
  await expect(refsPanel).toBeHidden();
  await coach.getByText('Mettre à jour la VMA : planifier un test ou la déduire de ses performances').click();
  await expect(refsPanel.getByText('VMA déjà renseignée : 16,2 km/h. Une nouvelle valeur la remplace.')).toBeVisible();
  await expect(refsPanel.getByRole('radio', { name: /^Prévoir un test/ })).toBeVisible();
  await expect(refsPanel.getByRole('radio', { name: /^Course récente/ })).toBeVisible();
  await shot(coach, 'vma-mettre-a-jour-1440');

  // Remise à zéro pour les parcours suivants ; sans VMA, les façons sont ouvertes d’office (lien de l’éditeur de séance).
  expect((await json(coach, 'put', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/references`, { vmaKmh: null })).status()).toBe(200);
  await phone.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs-title`);
  const open = phone.getByRole('region', { name: 'Renseigner la VMA de Noah' });
  await expect(open.getByText('Comment trouver la VMA de Noah ?')).toBeVisible();
  await expect(open.getByRole('radio', { name: /^Ses entraînements/ })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'vma-sans-vma-390');
});

test('un marathon déclaré au bilan donne une VMA estimée : zones de l’élève, rappel chez le coach', async ({ browser }) => {
  // D-280 : demande du fondateur (« marathon en 3h26 dans le questionnaire et ma VMA n’a pas été déduite »).
  test.setTimeout(180_000);
  const noah = await as(browser, 'Noah Dubois', PHONE);
  const bilan = { sport: 'running', practiceStatus: 'regular', experience: '3to5', weeklySessions: '4to5', longestRecent: '90to120', level: 'advanced', mainGoal: 'Marathon',
    refRunDistance: 'marathon', refRunSeconds: 3 * 3600 + 26 * 60, refAge: 'lt3m' };
  const prof = await json(noah, 'put', `/api/v1/workspaces/${WS_A}/athlete-profile`, bilan);
  expect(prof.status(), await prof.text()).toBeLessThan(300);
  const coach = await as(browser, 'Marine Roy', DESKTOP);
  expect((await json(coach, 'put', `/api/v1/workspaces/${WS_A}/athletes/${NOAH}/references`, { vmaKmh: null })).status()).toBe(200);

  await noah.goto(`/athlete/${WS_A}/zones`);
  await expect(noah.getByRole('heading', { name: /^VMA estimée 15,1 km\/h/ })).toBeVisible();
  await expect(noah.getByText(/Estimée d’après ton bilan : Marathon en 3 h 26 \(moins de 3 mois\)\./)).toBeVisible();
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'vma-bilan-zones-390');

  await coach.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#refs`);
  await expect(coach.getByText('Pas encore de VMA (≈ 15,1 km/h d’après son bilan) : planifier un test ou la déduire de ses performances')).toBeVisible();

  // Remise en l’état : bilan sans repère.
  expect((await json(noah, 'put', `/api/v1/workspaces/${WS_A}/athlete-profile`, { ...bilan, refRunDistance: null, refRunSeconds: null, refAge: null })).status()).toBeLessThan(300);
});

