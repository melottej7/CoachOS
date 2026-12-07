import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-265 · « Il faut pouvoir revenir en arrière à n’importe quel moment. » La flèche « Retour » est sur toute page, pages
 * principales comprises : coach au téléphone (en-tête) et sur ordinateur (barre latérale), élève, et « Mon compte ».
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('coach au téléphone : retour depuis une page principale, depuis « Mon compte », et page ouverte directement', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  const arrow = p.getByRole('button', { name: 'Revenir en arrière' });
  await p.waitForURL(/\/planning/);
  // Juste après la connexion, sur l’accueil : nulle part où aller, pas de flèche.
  await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(arrow).toHaveCount(0);

  await p.getByRole('navigation', { name: 'Espace coach' }).getByRole('link', { name: 'Élèves' }).click();
  await p.waitForURL(/\/athletes$/);
  await shot(p, 'retour-eleves-390');
  await arrow.click();
  await p.waitForURL(/\/planning$/);

  // « Mon compte » (hors espace) : la flèche ramène à la page d’où l’on vient.
  await p.getByRole('navigation', { name: 'Espace coach' }).getByRole('link', { name: 'Élèves' }).click();
  await p.waitForURL(/\/athletes$/);
  await p.locator('summary[aria-label^="Menu du compte"]:visible').click();
  await p.locator('a[href="/profile"]:visible').click();
  await p.waitForURL(/\/profile$/);
  await arrow.click();
  await p.waitForURL(/\/athletes$/);

  // Ouverte directement (lien d’une notification) : la flèche mène à la page principale dont elle dépend.
  await p.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  await arrow.click();
  await p.waitForURL(new RegExp(`/coach/${WS_A}/athletes$`));
  await arrow.click();
  await p.waitForURL(/\/planning$/);
});

test('coach sur ordinateur : « Retour » en tête de la barre latérale, grisé seulement sur l’accueil', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const back = p.getByRole('button', { name: 'Retour', exact: true });
  await p.waitForURL(/\/planning/);
  await expect(back).toBeDisabled();
  const rail = p.getByRole('navigation', { name: 'Espace coach' });
  await rail.getByRole('link', { name: 'Calendrier' }).click();
  await p.waitForURL(/\/calendar/);
  await rail.getByRole('link', { name: 'Élèves' }).click();
  await p.waitForURL(/\/athletes$/);
  await expect(back).toBeEnabled();
  await shot(p, 'retour-barre-1440');
  await back.click();
  await p.waitForURL(/\/calendar/);
  await back.click();
  await p.waitForURL(/\/planning$/);
  await expect(back).toBeDisabled();
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`élève à ${viewport.width} px : la flèche sur chaque onglet, jusqu’à « Aujourd’hui »`, async ({ browser }) => {
    const p = await as(browser, 'Noah Dubois', viewport);
    const arrow = p.getByRole('button', { name: 'Revenir en arrière' });
    await p.waitForURL(/\/today/);
    await expect(arrow).toHaveCount(0);
    const tabs = p.getByRole('navigation', { name: 'Espace élève' });
    await tabs.getByRole('link', { name: 'Programme' }).click();
    await p.waitForURL(/\/schedule/);
    await tabs.getByRole('link', { name: 'Progression' }).click();
    await p.waitForURL(/\/progress/);
    await arrow.click();
    await p.waitForURL(/\/schedule/);
    await arrow.click();
    await p.waitForURL(/\/today/);
    await expect(arrow).toHaveCount(0);
    expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}
