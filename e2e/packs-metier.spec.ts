import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-packs-metier · Le pack métier se lit dans Paramètres › Mon espace (d’après les sports encadrés),
 * et ses bornes sont proposées dans « Ce que CoachOS fait de lui-même ». Coach à 1440 et 390 px. Photos si SHOTS.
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
  test(`pack métier à ${viewport.width} px : dit dans Mon espace, bornes proposées dans Ma méthode`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/settings?onglet=espace`);
    const pack = p.getByRole('region', { name: /^Tes? packs? métier : / });
    await expect(pack).toBeVisible();
    // L’essentiel d’abord (9 déc. 2026) : le pack en une ligne repliée, le détail au toucher.
    await pack.locator('summary').click();
    await expect(pack.getByRole('listitem').first()).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `packs-metier-${viewport.width}`);

    await p.goto(`/coach/${WS_A}/methode#autonomie`);
    const box = p.getByRole('region', { name: 'Ce que CoachOS fait de lui-même' });
    await expect(box.getByLabel('Effort ressenti dès (7 à 10)')).toHaveValue(/^(8|9)$/);
    await expect(box.getByLabel('Que faire ?').first()).toHaveValue('off');
  });
}
