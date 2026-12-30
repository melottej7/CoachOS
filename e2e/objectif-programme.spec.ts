import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-244 à D-247 · L’élève donne un objectif précis et daté (téléphone, 390 px) ; le coach ouvre « Créer son programme »
 * (ordinateur, 1440 px), fait analyser l’objectif par l’IA (simulée), voit les trois façons de créer le programme et
 * part avec l’IA, la demande déjà remplie. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('objectif guidé, analyse de l’IA et trois façons de créer le programme', async ({ browser }) => {
  const date = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  // Profil de base par l’API, puis l’objectif dans le formulaire de l’élève.
  await camille.goto(`/athlete/${WS_A}/setup#infos`);
  const put = await camille.evaluate(async ({ wid }) => (await fetch(`/api/v1/workspaces/${wid}/athlete-profile`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', availableDays: [2, 4, 7] }),
  })).status, { wid: WS_A });
  expect(put).toBeLessThan(300);
  await camille.reload();
  await camille.getByRole('radio', { name: /^Un objectif précis et daté/ }).check();
  await camille.getByRole('radio', { name: 'Semi-marathon', exact: true }).check();
  await camille.locator('#goal-event').fill('Semi de Namur');
  await camille.locator('#goal-date').fill(date);
  await camille.locator('#goal-chrono').fill('1h45');
  await expect(camille.getByText(/lu : 1 h 45/)).toBeVisible();
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'objectif-eleve-390');
  await camille.getByRole('button', { name: 'Enregistrer mes informations' }).click();
  await camille.waitForURL(/notice=saved/);

  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}`);
  await coach.getByRole('link', { name: 'Créer son programme' }).click();
  await expect(coach.getByRole('heading', { level: 1, name: 'Créer son programme' })).toBeVisible();
  await expect(coach.getByText(/Un objectif précis et daté : Semi-marathon · Semi de Namur · .* · chrono visé 1 h 45/)).toBeVisible();
  // Quatre façons de même taille, l’import compris (30 décembre 2026).
  await expect(coach.getByRole('region', { name: 'Façons de créer le programme' }).getByRole('link')).toHaveCount(4);
  await expect(coach.getByRole('link', { name: /^Importer un programme/ })).toHaveAttribute('href', /mode=programme&eleve=/);
  await coach.getByRole('button', { name: 'Analyser l’objectif' }).click();
  await expect(coach.getByText(/^Conseil : \d+ semaines · \d séances par semaine$/)).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Relancer l’analyse' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'creer-programme-1440');
  await coach.getByRole('link', { name: 'Préparer avec l’IA' }).click();
  await expect(coach.getByLabel(/Ta demande pour Camille/)).toHaveValue(/^Programme de \d+ semaines, \d séances par semaine\. Objectif : Semi-marathon/);

  // Au téléphone : l’écran se lit sans défilement horizontal.
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/athletes/${CAMILLE}/creer-programme`);
  await expect(phone.getByText('Analyse de l’IA')).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'creer-programme-390');
});
