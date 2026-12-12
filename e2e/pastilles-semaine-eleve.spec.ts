import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-pastilles-semaine-eleve · Les sept pastilles de la page Élèves se retrouvent dans la semaine que
 * voit l’élève (où « sans nouvelle » se dit « retour à envoyer ») et dans son dossier côté coach, pour la semaine
 * affichée. Vu à 1440 et 390 px pour les deux rôles. Photos si SHOTS est défini.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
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

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`à ${viewport.width} px : les pastilles dans la semaine de l’élève et dans son dossier`, async ({ browser }) => {
    // L’élève : sa semaine en sept pastilles, avec ses mots à lui.
    const camille = await as(browser, 'Camille Laurent', viewport);
    await camille.goto(`/athlete/${WS_A}/schedule`);
    const mine = camille.getByTestId('week-dots');
    await expect(mine).toHaveCount(1);
    await expect(mine.getByRole('img')).toHaveAttribute('aria-label', /^Cette semaine : /);
    expect(await mine.locator('[title]').count()).toBe(7);
    await expect(mine).toContainText(/faite|à venir|retour.? à envoyer|non faite/);
    await expect(mine).not.toContainText('sans nouvelle');
    expect(await overflow(camille)).toBeLessThanOrEqual(0);
    await shot(camille, `pastilles-eleve-${viewport.width}`);

    // Le coach : les mêmes pastilles en tête de « Semaine de Camille », et pour la semaine affichée.
    const coach = await as(browser, 'Marine Roy', viewport);
    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}`);
    const section = coach.locator('#sa-semaine');
    const dots = section.getByTestId('week-dots');
    await expect(dots).toHaveCount(1);
    await expect(dots.getByRole('img')).toHaveAttribute('aria-label', /^Cette semaine : /);
    expect(await dots.locator('[title]').count()).toBe(7);
    expect(await overflow(coach)).toBeLessThanOrEqual(0);
    await section.scrollIntoViewIfNeeded();
    await shot(coach, `pastilles-dossier-${viewport.width}`);
    await section.getByRole('link', { name: 'Semaine précédente' }).click();
    await expect(section.getByTestId('week-dots').getByRole('img')).toHaveAttribute('aria-label', /^Semaine affichée : /);
  });
}
