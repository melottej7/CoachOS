import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-264 · Mon temps. Marine (1440 px) écrit une séance puis traite un retour : chaque geste envoie son temps actif.
 * Paramètres › Mon temps les montre ; avec son temps « sans CoachOS », le temps gagné apparaît, sans nom d’élève.
 * Hugo (autre espace, 390 px) voit ses propres chiffres, vides ; Camille (élève, 390 px) n’ouvre pas la page et ne
 * peut rien envoyer.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const WS_B = '10000000-0000-4000-8000-00000000000b';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const todayBrussels = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function as(browser: Browser, name: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}

/** Attend l’envoi du temps d’un geste et rend ce qui est parti (geste, façon, secondes). */
const timing = (p: Page) => p.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/coach-time')).then((r) => r.postDataJSON() as { gesture: string; method: string; seconds: number });

test('mon temps : chaque geste mesuré, le temps gagné avec la référence du coach, pour lui seul', async ({ browser }) => {
  const title = `Temps e2e ${Date.now().toString(36)}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });

  // 1. Écrire une séance à la main : le temps part à l’enregistrement.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${todayBrussels()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('running');
  await coach.locator('#duration').fill('30');
  await coach.waitForTimeout(3_500); // le coach relit : moins de 3 s ne serait pas envoyé
  const sent = timing(coach);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  expect(await sent).toMatchObject({ gesture: 'session', method: 'hand' });
  expect((await sent).seconds).toBeGreaterThanOrEqual(3);
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // 2. Camille répond ; Marine traite le retour depuis sa page.
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/feedback`);
  await camille.locator('#state-completed').check();
  await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
  await camille.waitForURL(/notice=sent/);
  await coach.goto(`/coach/${WS_A}/review`);
  await coach.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: title }).click();
  await expect(coach.getByRole('button', { name: 'Marquer comme traité' })).toBeVisible();
  await coach.waitForTimeout(3_500);
  const reviewed = timing(coach);
  await coach.getByRole('button', { name: 'Marquer comme traité' }).click();
  expect(await reviewed).toMatchObject({ gesture: 'review', method: 'hand' });

  // 3. Mon temps : les deux gestes sont là ; avec la référence, le temps gagné apparaît.
  await coach.goto(`/coach/${WS_A}/settings?onglet=temps`);
  await expect(coach.getByRole('heading', { name: 'Mon temps' })).toBeVisible();
  const session = coach.getByRole('region', { name: 'Écrire une séance' });
  const review = coach.getByRole('region', { name: 'Traiter un retour' });
  await expect(session.getByText(/^[1-9]\d* fois$/)).toBeVisible();
  await expect(review.getByText(/^[1-9]\d* fois$/)).toBeVisible();
  const field = session.getByLabel(/Sans CoachOS \(minutes par séance\)/);
  if (await field.inputValue()) { // parcours rejoué sur la même base : on repart sans référence
    await field.fill('');
    await session.getByRole('button', { name: 'Enregistrer' }).click();
  }
  await expect(session.getByText('Temps gagné : donne ton temps sans CoachOS.')).toBeVisible();
  await session.getByLabel(/Sans CoachOS \(minutes par séance\)/).fill('15');
  await session.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(session.getByText(/^≈ .+ gagnées ce mois$/)).toBeVisible();
  await expect(coach.getByText('Temps gagné ce mois', { exact: true })).toBeVisible();
  await expect(coach.locator('main').getByText(/^≈ \d/).first()).toBeVisible();
  await coach.reload();
  await expect(coach.getByRole('region', { name: 'Écrire une séance' }).getByLabel(/Sans CoachOS/)).toHaveValue('15');
  // Aucun élève dans l’onglet.
  const panel = await coach.locator('main').innerText();
  expect(panel).not.toMatch(/Camille|Noah|Inès|Léa/);
  expect(await overflow(coach)).toBeLessThanOrEqual(0);
  await shot(coach, 'mon-temps-coach-1440');

  // 4. Le même coach au téléphone.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.reload();
  await expect(coach.getByRole('region', { name: 'Écrire une séance' })).toBeVisible();
  expect(await overflow(coach)).toBeLessThanOrEqual(0);
  await shot(coach, 'mon-temps-coach-390');

  // 5. Un autre coach ne voit que ses propres chiffres.
  const hugo = await as(browser, 'Hugo', { width: 390, height: 844 });
  await hugo.goto(`/coach/${WS_B}/settings?onglet=temps`);
  await expect(hugo.getByRole('heading', { name: 'Mon temps' })).toBeVisible();
  await expect(hugo.getByRole('region', { name: 'Écrire une séance' }).getByLabel(/Sans CoachOS/)).toHaveValue('');
  expect(await overflow(hugo)).toBeLessThanOrEqual(0);

  // 6. L’élève n’ouvre pas la page et ne peut rien envoyer.
  const page = await camille.goto(`/coach/${WS_A}/settings?onglet=temps`);
  expect(page?.status()).toBe(404);
  const status = await camille.evaluate(async (url) => (await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ gesture: 'session', method: 'hand', seconds: 60 }),
  })).status, `/api/v1/workspaces/${WS_A}/coach-time`);
  expect(status).toBe(404);
});
