import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-211 · « Une idée, un souci ? » : le coach écrit depuis le menu de son compte (la page d’où il part est jointe),
 * l’élève depuis l’aide ; le fondateur (Hugo dans les tests, variable COACHOS_FOUNDER_IDS) lit les deux et les classe.
 * Personne d’autre ne voit la liste. Coach et fondateur à 1440 px, élève à 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const WS_B = '10000000-0000-4000-8000-00000000000b';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('le coach et l’élève écrivent ; le fondateur lit et classe ; personne d’autre ne voit la liste', async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const fromCoach = `Pouvoir copier une semaine vers un autre élève (${stamp}).`;
  const fromAthlete = `Le bip de fin de repos est trop discret (${stamp}).`;

  // Coach : depuis le Calendrier, menu du compte › « Une idée, un souci ? ».
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/calendar`);
  await coach.getByLabel(/^Menu du compte/).first().click();
  await coach.getByRole('link', { name: 'Une idée, un souci ?' }).first().click();
  await coach.waitForURL(/\/idee\?depuis=/);
  await expect(coach.getByText('Lu par l’équipe CoachOS, pas par tes élèves.', { exact: false })).toBeVisible();
  await expect(coach.locator('code').filter({ hasText: '/coach/…/calendar' })).toBeVisible();
  await coach.getByRole('radio', { name: 'Une idée' }).check();
  await coach.getByLabel('Ton message').fill(fromCoach);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'une-idee-coach-1440');
  await coach.getByRole('button', { name: 'Envoyer' }).click();
  await expect(coach.getByText('Merci, c’est envoyé.')).toBeVisible();
  await expect(coach.getByRole('link', { name: 'Revenir où j’étais' })).toHaveAttribute('href', `/coach/${WS_A}/calendar`);
  // La liste n’existe pas pour un coach qui n’est pas le fondateur.
  await expect(coach.getByRole('link', { name: /Idées et soucis reçus/ })).toHaveCount(0);
  await coach.goto('/fondateur');
  await expect(coach.getByText('Cette page n’existe pas ou n’est pas accessible avec ce compte.')).toBeVisible();

  // Élève : depuis l’aide (le « ? » de l’en-tête), un souci.
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.goto(`/athlete/${WS_A}/aide`);
  await camille.getByRole('link', { name: 'Une idée, un souci avec l’app ?' }).click();
  await camille.waitForURL(/\/athlete\/[^/]+\/idee/);
  await expect(camille.getByText('Lu par l’équipe CoachOS, pas par ton coach.', { exact: false })).toBeVisible();
  await camille.getByRole('radio', { name: 'Un souci' }).check();
  // Un message vide ne part pas.
  await camille.getByRole('button', { name: 'Envoyer' }).click();
  await expect(camille.getByText('Écris au moins quelques mots.')).toBeVisible();
  await camille.getByLabel('Ton message').fill(fromAthlete);
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'une-idee-eleve-390');
  await camille.getByRole('button', { name: 'Envoyer' }).click();
  await expect(camille.getByText('Merci, c’est envoyé.')).toBeVisible();

  // Fondateur : l’entrée de son menu compte les messages à lire ; il lit les deux, classe celui du coach.
  const founder = await as(browser, 'Hugo Petit', { width: 1440, height: 900 });
  await founder.goto(`/coach/${WS_B}/planning`);
  await founder.getByLabel(/^Menu du compte/).first().click();
  await founder.getByRole('link', { name: /^Idées et soucis reçus \(\d+\)$/ }).first().click();
  await founder.waitForURL(/\/fondateur$/);
  const coachItem = founder.getByRole('article').filter({ hasText: fromCoach });
  const athleteItem = founder.getByRole('article').filter({ hasText: fromAthlete });
  await expect(coachItem).toContainText('Marine Roy, coach · ');
  await expect(coachItem).toContainText('/coach/…/calendar');
  await expect(coachItem.getByText('Idée', { exact: true })).toBeVisible();
  await expect(athleteItem).toContainText('Camille Laurent, élève · ');
  await expect(athleteItem.getByText('Souci', { exact: true })).toBeVisible();
  await expect(athleteItem).toContainText('/athlete/…/aide');
  expect(await overflow(founder)).toBe(0);
  await shot(founder, 'une-idee-fondateur-1440');
  await coachItem.getByRole('button', { name: 'Traité' }).click();
  await expect(coachItem).toHaveCount(0);
  await founder.getByRole('link', { name: 'Tous' }).click();
  await expect(founder.getByRole('article').filter({ hasText: fromCoach }).getByText('Traité', { exact: true })).toBeVisible();

  // Le changement de suivi est refusé à tout autre compte : pour Marine, le message de Camille est introuvable.
  const fid = await founder.getByRole('article').filter({ hasText: fromAthlete }).getAttribute('data-id');
  expect(fid).toMatch(/^[0-9a-f-]{36}$/);
  const r = await coach.context().request.post(`/api/v1/product-feedback/${fid}/status`, {
    headers: { 'idempotency-key': crypto.randomUUID(), origin: new URL(coach.url()).origin }, data: { status: 'done' },
  });
  expect(r.status()).toBe(404);
  await founder.goto('/fondateur');
  await expect(founder.getByRole('article').filter({ hasText: fromAthlete })).toBeVisible();
});
