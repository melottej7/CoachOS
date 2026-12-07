import { expect, test, type Browser, type Page } from './contextes';
import { picker } from './exercices';

/**
 * D-281 · Fiche complète d’un exercice. Le coach (1440 px) trouve « Squat barre », nouveau au catalogue, voit sa fiche
 * dans l’aperçu (erreurs, variantes, repère CoachOS), l’ajoute et publie. Dans sa bibliothèque, « Voir la fiche de
 * l’élève ». L’élève (390 px) lit le mouvement, où sentir l’effort, les erreurs et les variantes, sans le repère du coach.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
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

test('fiche complète : le coach la voit en composant, l’élève la lit sur son téléphone', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(`Force e2e ${Date.now().toString(36)}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = picker(coach);
  await sheet.getByRole('radio', { name: 'Tous' }).click();
  await sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' }).fill('back squat');
  const catalog = sheet.getByRole('region', { name: 'Catalogue CoachOS' });
  await catalog.getByRole('button', { name: 'Aperçu : Squat barre' }).click();
  await expect(catalog.getByText('Erreurs fréquentes')).toBeVisible();
  await expect(catalog.getByText('Les genoux rentrent en remontant')).toBeVisible();
  await expect(catalog.getByText(/^Repère CoachOS : 4 × 5 à 8/)).toBeVisible();
  await shot(coach, 'fiche-selecteur-1440');
  await catalog.getByRole('button', { name: /Squat barre/ }).first().click();
  await sheet.getByRole('button', { name: 'Ajouter 1 exercice' }).click();
  await expect(sheet).toBeHidden();
  await expect(coach.getByRole('group', { name: 'Bloc 1' }).getByLabel('Exercice')).toHaveValue('Squat barre');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Bibliothèque : la fiche que l’élève lira.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await coach.locator('#ex-q').fill('squat barre');
  await coach.getByRole('button', { name: /^Squat barre/ }).first().click();
  await coach.getByText('Voir la fiche de l’élève').click();
  await expect(coach.getByText('Tu dois le sentir').filter({ visible: true })).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // L’élève, au téléphone.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await p.getByText('Comment faire · Squat barre').click();
  for (const t of ['Le mouvement', 'Tu dois le sentir', 'Erreurs fréquentes', 'Plus facile', 'Plus difficile', 'Squat goblet', 'Squat avant barre']) {
    await expect(p.getByText(t, { exact: true }).first(), t).toBeVisible();
  }
  await expect(p.getByText(/Repère CoachOS/)).toHaveCount(0);
  await shot(p, 'fiche-eleve-390');
  expect(await overflow(p)).toBe(0);

  // Les deux rôles aux deux largeurs : le coach au téléphone, l’élève sur grand écran.
  const c390 = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await c390.goto(`/coach/${WS_A}/exercises`);
  await c390.locator('#ex-q').fill('squat barre');
  await c390.getByRole('button', { name: /^Squat barre/ }).first().click();
  await c390.getByText('Voir la fiche de l’élève').click();
  await expect(c390.getByText(/^Repère CoachOS : 4 × 5 à 8/).filter({ visible: true })).toBeVisible();
  await shot(c390, 'fiche-coach-390');
  expect(await overflow(c390)).toBe(0);
  const e1440 = await as(browser, 'Camille Laurent', { width: 1440, height: 900 });
  await e1440.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await e1440.getByText('Comment faire · Squat barre').click();
  await expect(e1440.getByText('Erreurs fréquentes')).toBeVisible();
  expect(await overflow(e1440)).toBe(0);
});
