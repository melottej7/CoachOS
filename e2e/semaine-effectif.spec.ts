import { expect, test, type Browser, type Page } from './contextes';

/**
 * Analyse concurrentielle du 8 décembre 2026 · La semaine de tout l’effectif d’un coup d’œil : sur la page Élèves, chaque
 * élève actif a sept pastilles (lundi à dimanche) et le compte écrit à côté. Coach à 1440 et 390 px ; l’élève n’y a pas accès.
 * Photos si SHOTS est défini.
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
  test(`page Élèves à ${viewport.width} px : la semaine de chaque élève en sept pastilles`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/athletes?by=none`);
    const lines = p.getByTestId('week-dots');
    await expect(lines.first()).toBeVisible();
    // Sept jours par élève, chacun avec sa forme (jamais la couleur seule), et le compte en une phrase pour les lecteurs d’écran.
    const first = lines.first();
    await expect(first.getByRole('img')).toHaveAttribute('aria-label', /^Cette semaine : /);
    expect(await first.locator('[title]').count()).toBe(7);
    await expect(first.getByRole('img')).toHaveAttribute('aria-label', /faite|à venir|sans nouvelle|non faite|aucune séance publiée/);
    expect(await overflow(p)).toBeLessThanOrEqual(0);
    await shot(p, `semaine-effectif-${viewport.width}`);
    await p.context().close();
  });
}

test('un élève n’a pas accès à la page Élèves', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const res = await p.goto(`/coach/${WS_A}/athletes`);
  expect(res?.status()).toBe(404);
  await expect(p.getByTestId('week-dots')).toHaveCount(0);
  await p.context().close();
});
