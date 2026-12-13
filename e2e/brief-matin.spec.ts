import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-brief-du-matin · « Mon brief du matin » sur l’Accueil du coach, IA simulée : un bouton, une phrase
 * sur l’effectif, puis des lignes (urgent, à décider, pour info) qui mènent au dossier de l’élève. Gardé pour la journée
 * sur l’appareil. Coach à 1440 et 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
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
  test(`brief du matin à ${viewport.width} px : préparé d’un bouton, gardé pour la journée`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/planning`);
    // Audit UX du 13 décembre : au téléphone, le brief est replié sous la première décision.
    if (viewport.width < 560) await p.getByText('Préparer mon brief', { exact: true }).click();
    const card = p.getByRole('region', { name: 'Mon brief du matin' });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Préparer avec l’IA' }).click();
    await expect(card.getByText(/élèves? suivis? : (\d+ demanden?t? une action|rien à décider) aujourd’hui\./)).toBeVisible();
    await expect(card.getByRole('button', { name: 'Refaire' })).toBeVisible();
    await expect(card.getByRole('listitem').first()).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `brief-matin-${viewport.width}`);

    // Gardé sur l’appareil : en revenant, le brief est encore là sans nouvel appel.
    await p.reload();
    if (viewport.width < 560) await p.getByText('Préparer mon brief', { exact: true }).click();
    await expect(card.getByText(/élèves? suivis? : (\d+ demanden?t? une action|rien à décider) aujourd’hui\./)).toBeVisible();

    const link = card.getByRole('listitem').getByRole('link').first();
    if (await link.count()) {
      await link.click();
      await p.waitForURL(/\/athletes\/[0-9a-f-]+/);
    }
  });
}
