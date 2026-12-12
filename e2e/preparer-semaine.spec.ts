import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-preparer-la-semaine · « Préparer la semaine » pour tout l’effectif : un résumé, chaque élève dans
 * un seul état, reprendre la semaine d’avant en brouillons pour plusieurs élèves, puis publier en un geste.
 * Coach à 1440 et 390 px, élève sans accès. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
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

test('préparer la semaine à 1440 px : reprendre en lot, puis publier en un geste', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await p.goto(`/coach/${WS_A}/to-plan`);
  await expect(p.getByRole('heading', { level: 1, name: 'Préparer la semaine' })).toBeVisible();
  await expect(p.getByTestId('prep-resume')).toContainText(/Semaine du /);
  // La semaine suivante : vide dans le jeu fictif, la semaine en cours peut être reprise en brouillons.
  await p.getByRole('navigation', { name: 'Quelle semaine ?' }).getByRole('link', { name: 'La suivante' }).click();
  await expect(p.getByRole('navigation', { name: 'Quelle semaine ?' }).getByRole('link', { name: 'La suivante' })).toHaveAttribute('aria-current', 'page');
  await shot(p, 'preparer-semaine-1440-avant');
  const copy = p.getByRole('button', { name: /^Reprendre la semaine d’avant pour \d+ élèves?$/ });
  const bar = p.getByRole('region', { name: 'Publier les semaines prêtes' });
  // Sur une base neuve la semaine est vide ; si un autre parcours l’a déjà remplie, on reprend à l’étape où elle en est.
  if (await copy.count()) {
    await copy.click();
    await expect(p.getByText(/en brouillon pour \d+ élèves?\. Relis, puis publie\./)).toBeVisible();
    await expect(p.getByRole('heading', { name: 'Prêtes à publier' })).toBeVisible();
  }
  if (await bar.count()) {
    await bar.getByRole('button', { name: /^Publier (la semaine|les \d+ semaines)$/ }).click();
    await expect(bar.getByText(/publiées? pour \d+ élèves?/)).toBeVisible();
  }
  await expect(p.getByRole('heading', { name: 'Prêtes à publier' })).toHaveCount(0);
  await expect(p.getByText(/^Déjà publiées/)).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'preparer-semaine-1440-apres');
});

test('préparer la semaine à 390 px : lisible, sans débordement ; l’élève n’y a pas accès', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await p.goto(`/coach/${WS_A}/to-plan`);
  await expect(p.getByTestId('prep-resume')).toContainText(/Semaine du /);
  await expect(p.getByRole('heading', { name: 'À préparer' })).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'preparer-semaine-390');

  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const r = await camille.goto(`/coach/${WS_A}/to-plan`);
  expect(r?.status()).toBe(404);
});
