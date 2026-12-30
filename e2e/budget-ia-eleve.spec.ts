import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-budget-ia-par-eleve · Paramètres › IA : le budget du mois suit l’effectif actif (part par élève,
 * jamais sous le minimum de l’espace) et le coût réel se lit par élève. Propriétaire à 1440 et 390 px.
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

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`budget IA par élève à ${viewport.width} px`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/settings?onglet=ia`);
    await expect(p.getByText(/Budget : \d+,\d{2} \$ par élève actif × \d+ élèves?/)).toBeVisible();
    await p.getByText('Comment marche ce budget').click();
    await expect(p.getByText(/COACHOS_AI_BUDGET_PER_ATHLETE_USD par élève/)).toBeVisible();
    await expect(p.getByRole('meter', { name: 'Part du budget IA utilisée' })).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `budget-ia-eleve-${viewport.width}`);
  });
}
