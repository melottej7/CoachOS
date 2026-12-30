import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-bilan-du-mois · « Bilan du mois » dans l’onglet Progression du dossier, IA simulée : l’IA rédige,
 * le coach corrige, puis « Mettre dans la conversation » met le texte dans le champ ; rien ne part sans « Envoyer ».
 * Coach à 1440 et 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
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
  test(`bilan du mois à ${viewport.width} px : rédigé par l’IA, relu, mis dans la conversation sans partir`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/athletes/${NOAH}?onglet=progression#bilan-du-mois`);
    const card = p.getByRole('region', { name: 'Bilan du mois' });
    await expect(card).toBeVisible();
    // Le mois le plus fourni des deux proposés : le premier qui donne un brouillon.
    let drafted = false;
    for (const b of await card.getByRole('button', { name: /^(Ce mois-ci|Mois dernier)/ }).all()) {
      await b.click();
      await card.getByRole('button', { name: 'Rédiger le bilan avec l’IA' }).click();
      const area = card.getByLabel(/^Message pour /);
      await expect(area.or(card.getByRole('status'))).toBeVisible();
      if (await area.count()) { drafted = true; break; }
    }
    expect(drafted).toBe(true);
    const area = card.getByLabel(/^Message pour /);
    await expect(area).toHaveValue(/séances? sur \d+ prévues?/);
    await area.fill('Bilan corrigé par le coach : belle régularité ce mois-ci.');
    expect(await overflow(p)).toBe(0);
    await shot(p, `bilan-du-mois-${viewport.width}`);

    await card.getByRole('button', { name: 'Mettre dans la conversation' }).click();
    await p.waitForURL(new RegExp(`/messages/${NOAH}`));
    await expect(p.getByRole('textbox').last()).toHaveValue('Bilan corrigé par le coach : belle régularité ce mois-ci.');
    // Rien n’est parti : le texte n’est pas encore dans le fil.
    await expect(p.getByText('Bilan corrigé par le coach', { exact: false }).locator('xpath=ancestor::li')).toHaveCount(0);
  });
}
