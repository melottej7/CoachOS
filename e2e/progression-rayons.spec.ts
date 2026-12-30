import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * 30 décembre 2026 · Progression d’un élève chez le coach : quatre rayons (entraînement, objectifs, repères, bilans
 * réguliers) au lieu d’une colonne de neuf blocs. Un lien vers un bloc ouvre son rayon ; les chiffres gardent leur
 * détail à un toucher. À 390 et 1440 px ; l’élève n’ouvre pas cette page.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function as(browser: Browser, who: string, width: number) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await ctx.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const width of [390, 1440]) {
  test(`${width} px : la progression d’un élève, un sujet à la fois`, async ({ browser }) => {
    const coach = await as(browser, 'Marine Roy', width);
    const page = `/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression`;
    await coach.goto(page);
    const nav = coach.getByRole('navigation', { name: 'Progression de Camille' });
    await expect(nav.getByRole('link', { name: 'Entraînement' })).toHaveAttribute('aria-current', 'true');
    // Les chiffres d’abord ; semaines, tableau et définitions s’ouvrent à la demande.
    const stats = coach.getByRole('region', { name: 'Entraînements', exact: true });
    await expect(stats.getByText('Régularité', { exact: true }).first()).toBeVisible();
    await expect(stats.getByRole('table', { name: /^Détail par semaine/ })).toBeHidden();
    await stats.getByText('Semaine par semaine', { exact: true }).click();
    await expect(stats.getByRole('table', { name: /^Détail par semaine sur 8 semaines/ })).toBeVisible();
    await stats.getByRole('link', { name: '12 sem.' }).click();
    await coach.waitForURL(/periode=12/);
    await expect(stats.getByRole('link', { name: '12 sem.' })).toHaveAttribute('aria-current', /.+/);
    expect(await overflow(coach)).toBe(0);
    await shot(coach, `progression-entrainement-${width}`);

    // Chaque rayon tient dans la largeur ; un seul est montré.
    for (const [name, title] of [['Objectifs', 'Objectifs'], ['Repères', 'Repères d’entraînement'], ['Bilans réguliers', 'Point de la semaine']] as const) {
      await nav.getByRole('link', { name }).click();
      await expect(coach.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
      await expect(stats).toBeHidden();
      expect(await overflow(coach)).toBe(0);
    }

    // Un lien vers un bloc (la course du calendrier, une tâche) ouvre le bon rayon et descend jusqu’à lui.
    await coach.goto(`/coach/${WS_A}/planning`);
    await coach.goto(`${page}#goals`);
    await expect(nav.getByRole('link', { name: 'Objectifs' })).toHaveAttribute('aria-current', 'true');
    await expect(coach.locator('#goals')).toBeInViewport();
    await coach.context().close();
  });
}

test('un élève n’ouvre pas la progression côté coach', async ({ browser }) => {
  const camille = await as(browser, 'Camille Laurent', 390);
  await camille.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression`);
  await expect(camille.getByRole('heading', { name: 'Page indisponible' }).first()).toBeVisible();
  await expect(camille.getByRole('navigation', { name: 'Progression de Camille' })).toHaveCount(0);
});
