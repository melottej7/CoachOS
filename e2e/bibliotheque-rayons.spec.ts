import { expect, test, type Browser, type Page } from './contextes';

/**
 * 30 décembre 2026 · Bibliothèque : un rayon à la fois (mes séances, CoachOS, programmes, semaines, éducatifs, blocs),
 * gardé dans l’adresse ; cartes avec durée, zone écrite et bande des zones. Droits : un élève n’y entre pas.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, width: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const width of [390, 1440]) {
  test(`${width} px : un rayon à la fois, retrouvé au retour`, async ({ browser }) => {
    const coach = await as(browser, 'Marine Roy', width);
    await coach.goto(`/coach/${WS_A}/library`);
    const nav = coach.getByRole('navigation', { name: 'Sur cette page' });
    await expect(nav.getByRole('link', { name: /^Mes séances · \d+$/ })).toHaveAttribute('aria-current', 'true');
    await expect(coach.getByRole('searchbox', { name: 'Chercher parmi les séances CoachOS' })).toHaveCount(0);

    await nav.getByRole('link', { name: /^Séances CoachOS · \d+$/ }).click();
    await expect(coach).toHaveURL(/#coachos$/);
    const cos = coach.locator('#coachos');
    await cos.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Course à pied/ }).check();
    const card = cos.getByRole('listitem').filter({ has: coach.getByRole('button', { name: 'Utiliser pour un élève' }) }).first();
    await expect(card.getByText(/^Z[1-7]$/)).toBeVisible();
    await expect(card.getByRole('img', { name: /^Déroulé/ })).toBeVisible();
    await shot(coach, `bibliotheque-rayon-${width}`);
    expect(await overflow(coach)).toBe(0);

    // Ailleurs puis retour en arrière : le même rayon est ouvert.
    await coach.goto(`/coach/${WS_A}/conseils`);
    await coach.goBack();
    await expect(nav.getByRole('link', { name: /^Séances CoachOS · \d+$/ })).toHaveAttribute('aria-current', 'true');
    await expect(coach.getByRole('searchbox', { name: 'Chercher parmi les séances CoachOS' })).toBeVisible();
    // Changer de rayon n’allonge pas l’historique : un seul retour quitte la page.
    await nav.getByRole('link', { name: /^Mes blocs · \d+$/ }).click();
    await expect(coach.locator('#blocs')).toBeVisible();
    await expect(cos).toBeHidden();
    await coach.context().close();
  });
}

test('un élève n’ouvre pas la Bibliothèque du coach', async ({ browser }) => {
  const camille = await as(browser, 'Camille Laurent', 390);
  await camille.goto(`/coach/${WS_A}/library`);
  await expect(camille.getByRole('navigation', { name: 'Sur cette page' })).toHaveCount(0);
});
