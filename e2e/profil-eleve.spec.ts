import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-30-ecrans-eleve · Le Profil tient en une ligne par sujet, le Programme montre sa semaine sans mode d’emploi,
 * « Mes zones » donne l’allure en face de chaque zone.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function as(browser: Browser, viewport: { width: number; height: number }, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(name) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`à ${viewport.width} px : profil en lignes, programme et zones`, async ({ browser }) => {
    const p = await as(browser, viewport, 'Camille Laurent');
    await p.goto(`/athlete/${WS_A}/setup`);
    const rows = p.getByRole('list', { name: 'Ton profil' });
    for (const name of ['Ton coach', 'Notifications', 'Revoir la visite guidée']) await expect(rows.getByRole('link', { name })).toBeVisible();
    // Tout est replié : on ouvre « Mes données », les deux gestes y sont.
    const download = p.getByRole('button', { name: 'Télécharger mes données' });
    await expect(download).toBeHidden();
    await p.getByText('Mes données', { exact: true }).click();
    await expect(download).toBeVisible();
    await expect(p.getByRole('button', { name: 'Demander l’effacement' })).toBeVisible();
    // L’apparence se change dans sa ligne.
    await p.locator('summary').getByText('Apparence', { exact: true }).click();
    await expect(p.getByRole('radio', { name: 'Sombre' })).toBeVisible();
    await expect(p.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `profil-lignes-${viewport.width}`);
    // Un lien vers une ligne l’ouvre.
    await p.goto(`/athlete/${WS_A}/setup#donnees`);
    await p.reload();
    await expect(download).toBeVisible();

    // Programme : les flèches à droite du titre ; « Cette semaine » seulement quand on l’a quittée.
    await p.goto(`/athlete/${WS_A}/schedule`);
    const back = p.getByRole('link', { name: 'Cette semaine', exact: true });
    await expect(back).toHaveCount(0);
    await p.getByRole('link', { name: 'Semaine suivante' }).click();
    await back.click();
    await expect(back).toHaveCount(0);
    // Un seul bouton « Ajouter une séance faite » à l’écran : le rond au téléphone, le bouton à l’ordinateur.
    await expect(p.getByRole('link', { name: 'Ajouter une séance faite', exact: true })).toHaveCount(1);
    expect(await overflow(p)).toBe(0);

    await p.goto(`/athlete/${WS_A}/zones`);
    // Dans une base neuve Camille n’a encore aucun repère. Ne pas dépendre de l’ordre des parcours.
    const empty = await p.getByRole('heading', { name: 'Pas encore de VMA' }).count();
    const coach = empty ? await as(browser, viewport, 'Marine Roy') : null;
    const setVma = async (vmaKmh: number | null) => {
      if (!coach) return;
      const origin = new URL(coach.url()).origin;
      const res = await coach.request.put(`/api/v1/workspaces/${WS_A}/athletes/20000000-0000-4000-8000-000000000001/references`, {
        headers: { origin, 'idempotency-key': crypto.randomUUID() }, data: { vmaKmh },
      });
      expect(res.status()).toBe(200);
    };
    try {
      if (coach) {
        await setVma(15);
        await p.reload();
      }
      const uses = p.getByText(/^footing, sortie longue/).first();
      await expect(uses).toBeHidden();
      await p.getByText('À quoi sert chaque zone').first().click();
      await expect(uses).toBeVisible();
      expect(await overflow(p)).toBe(0);
    } finally {
      await setVma(null);
      await coach?.context().close();
    }
    await p.context().close();
  });
}
