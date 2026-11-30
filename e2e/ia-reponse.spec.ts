import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * IA-6 (D-206) · Réponse proposée à un retour d’élève (IA simulée). Le coach (1440 px) ouvre le retour, touche
 * « Proposer une réponse (IA) », relit le brouillon, le corrige et l’envoie : le retour est traité, le message arrive
 * chez l’élève (390 px), et Paramètres › IA compte la réponse « corrigée puis envoyée ». Au téléphone (390 px), le
 * coach écarte une proposition. L’élève ne peut pas en demander.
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

/** Le coach crée et publie une séance ; Camille envoie son retour ; on rend l’adresse de la séance. */
async function withFeedback(coach: Page, camille: Page, title: string, comment: string): Promise<string> {
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('running');
  await coach.locator('#duration').fill('40');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/feedback`);
  await camille.locator('#state-completed').check();
  await camille.locator('#comment').fill(comment);
  await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
  await camille.waitForURL(/notice=sent/);
  return sid;
}

async function openReview(coach: Page, title: string) {
  await coach.goto(`/coach/${WS_A}/review`);
  await coach.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: title }).click();
}

test('réponse proposée par l’IA : relue, corrigée, envoyée ; écartée au téléphone ; mesurée', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const title = `Tempo IA ${tag}`;
  await withFeedback(coach, camille, title, 'Un peu mal au genou à la fin, sinon bonnes jambes.');

  // Le brouillon apparaît dans le champ, à relire ; le signal de douleur et la piste restent pour le coach.
  await openReview(coach, title);
  await coach.getByRole('button', { name: 'Proposer une réponse (IA)' }).click();
  const form = coach.getByRole('form', { name: 'Réponse proposée' });
  const field = form.getByLabel('Ta réponse à Camille');
  await expect(field).toHaveValue(/Merci pour ton retour/);
  await expect(field).not.toHaveValue(/Camille/);
  await expect(form.getByText('À relire')).toBeVisible();
  await expect(form.getByText(/À vérifier :.*douleur/)).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'ia-reponse-1440');

  // Le coach corrige puis envoie : message parti, retour traité.
  const mine = `${await field.inputValue()} On adapte jeudi.`;
  await field.fill(mine);
  await form.getByRole('button', { name: 'Envoyer' }).click();
  await expect(coach.getByText(/Réponse envoyée, (retour traité|retour précédent traité)/).first()).toBeVisible();

  // L’élève lit le message de son coach.
  // Le fil privé avec le coach (la liste des échanges ne montre que le dernier message de chaque fil).
  await camille.goto(`/athlete/${WS_A}/messages/coach`);
  await expect(camille.getByText(/On adapte jeudi\./).first()).toBeVisible();
  expect(await overflow(camille)).toBe(0);

  // Au téléphone, une autre proposition est écartée : rien ne part.
  const second = `Fartlek IA ${tag}`;
  await withFeedback(coach, camille, second, 'Séance coupée à 30 minutes, trop de vent.');
  await coach.setViewportSize({ width: 390, height: 844 });
  await openReview(coach, second);
  await coach.getByRole('button', { name: 'Proposer une réponse (IA)' }).click();
  await expect(form).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'ia-reponse-390');
  await form.getByRole('button', { name: 'Écarter' }).click();
  await expect(form).toHaveCount(0);
  await expect(coach.getByLabel('Ta réponse à Camille')).toHaveValue('');
  await expect(coach.getByRole('button', { name: 'Marquer comme traité' })).toBeVisible();

  // Paramètres › IA : l’aide mesurée (au moins cette réponse corrigée puis envoyée, et celle écartée).
  await coach.setViewportSize({ width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/settings?onglet=ia`);
  const line = coach.getByText(/Réponses proposées aux retours/);
  await expect(line).toBeVisible();
  await expect(line).toContainText(/corrigées puis envoyées [1-9]/);
  await expect(line).toContainText(/écartées [1-9]/);

  // L’élève : ni bouton, ni droit de demander une proposition.
  const sid = await camille.evaluate(() => location.pathname);
  expect(sid).toBeTruthy();
  const refused = await camille.evaluate(async ({ wid, aid }) => (await fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/workouts/00000000-0000-4000-8000-000000000000/feedback/ai-reply`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: '{}',
  })).status, { wid: WS_A, aid: CAMILLE });
  expect(refused).toBe(404);
  await camille.setViewportSize({ width: 1440, height: 900 });
  await camille.goto(`/athlete/${WS_A}/messages`);
  await expect(camille.getByRole('button', { name: /Proposer une réponse/ })).toHaveCount(0);
  expect(await overflow(camille)).toBe(0);
});
