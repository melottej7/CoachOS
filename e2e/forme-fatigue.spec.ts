import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Analyse concurrentielle du 8 décembre 2026 · Forme et fatigue : la charge des 7 derniers jours comparée à la moyenne des
 * 28 derniers. Le jeu fictif n’a qu’un retour avec effort noté : le repère ne s’affiche donc pas (pas de fausse alerte), et
 * sa définition est lisible par le coach (1440 et 390 px) et par l’élève (390 px). Le calcul et l’affichage avec données
 * sont couverts par `stats.test.ts` (domaine) et `load-trend.test.ts` (serveur, droits).
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
async function check(p: Page) {
  await p.getByText('Comment sont calculés ces chiffres ?').click();
  await expect(p.getByText('Forme et fatigue', { exact: true })).toBeVisible();
  await expect(p.getByText(/charge des 7 derniers jours comparée à la moyenne par semaine des 28 derniers jours/)).toBeVisible();
  // Un seul retour avec effort noté : pas assez pour comparer, donc aucune alerte.
  await expect(p.getByTestId('load-trend')).toHaveCount(0);
  expect(await overflow(p)).toBeLessThanOrEqual(0);
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`forme et fatigue côté coach à ${viewport.width} px : définie, muette sans assez de retours`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression`);
    await check(p);
    await p.context().close();
  });
}

test('forme et fatigue côté élève à 390 px : définie, muette sans assez de retours', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/progress`);
  await check(p);
  await p.context().close();
});
