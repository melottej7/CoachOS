import { expect, test, type Browser, type Page } from './contextes';

/**
 * Audit d’interface des concurrents (8 décembre 2026) · Décisions 2026-12-08-audit-interface, 2026-12-08-audit-interface
 * et 2026-12-08-audit-interface. Coach : « Refaire la semaine passée » et « Copier sur la suivante » avant la grille.
 * Élève : la séance du jour dans une seule carte, son bouton plein collé en bas du téléphone, et la ligne de régularité
 * sous le retour envoyé. Vu à 1440 et 390 px. Photos si SHOTS est défini.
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
  const narrow = viewport.width < 768;

  test(`à ${viewport.width} px : copier la semaine depuis le haut du calendrier`, async ({ browser }) => {
    const coach = await as(browser, 'Marine Roy', viewport);
    await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
    // L’essentiel d’abord : au téléphone, ces gestes sont repliés en une ligne, juste au-dessus de la grille.
    if (narrow) await coach.getByText('Course, programme, copier la semaine').click();
    const actions = coach.getByTestId('week-copy');
    const copy = actions.getByRole('button', { name: 'Copier sur la suivante' });
    await expect(copy).toBeVisible();
    // Avant la grille : sur téléphone, sur le premier écran.
    const box = await copy.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
    expect(await overflow(coach)).toBeLessThanOrEqual(0);
    await shot(coach, `actions-semaine-${viewport.width}`);
    if (narrow) return; // une seule copie par jeu de données
    await copy.click();
    await expect(coach.getByText(/brouillons? ajoutés?/)).toBeVisible();
    await coach.getByRole('link', { name: 'Voir la semaine suivante' }).click();
    await expect(coach.getByTestId('week-copy').getByRole('button', { name: 'Refaire la semaine passée' })).toBeVisible();
    await expect(coach.getByText('Brouillon').first()).toBeVisible();
  });

  test(`à ${viewport.width} px : Aujourd’hui en une carte, un bouton plein, la régularité après le retour`, async ({ browser }) => {
    const athlete = await as(browser, 'Camille Laurent', viewport);
    await athlete.goto(`/athlete/${WS_A}/today`);
    const card = athlete.locator('article').first();
    await expect(card).toBeVisible();
    const thumb = athlete.getByTestId('today-thumb');
    await expect(thumb.getByRole('link', { name: /Voir la séance|Suivre la séance/ })).toBeVisible();
    if (narrow) {
      // Collé en bas, au-dessus des onglets, sans défiler.
      const b = await thumb.boundingBox();
      expect(b!.y + b!.height).toBeGreaterThan(viewport.height - 160);
      expect(b!.y + b!.height).toBeLessThanOrEqual(viewport.height);
    }
    expect(await overflow(athlete)).toBeLessThanOrEqual(0);
    await shot(athlete, `aujourdhui-une-carte-${viewport.width}`);
    if (narrow) return;
    // Un autre parcours a pu envoyer le retour du jour avant celui-ci : alors la ligne est déjà là.
    const faite = card.getByRole('button', { name: 'Faite', exact: true });
    if (await faite.count()) {
      await faite.click();
      await card.getByRole('button', { name: 'Facile', exact: true }).click();
    }
    await expect(athlete.getByText('Retour envoyé')).toBeVisible();
    await expect(athlete.getByTestId('streak')).toBeVisible();
    await expect(athlete.getByTestId('streak')).toHaveText(/faites? sur|Semaine complète/);
    await shot(athlete, `regularite-${viewport.width}`);
  });
}
