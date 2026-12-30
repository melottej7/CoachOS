import { expect, test } from './contextes';
import type { Browser, Page } from '@playwright/test';

/**
 * Décision 2026-12-08-effectif-actions-en-lot · Élèves : cocher plusieurs élèves, leur écrire le même message (aperçu,
 * « {prénom} » remplacé, envoi explicite, chacun dans sa conversation) et les ajouter à un groupe.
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

/** Décision 2026-12-30-dossier-et-eleves : au téléphone, les cases n’arrivent qu’à la demande, dans « ⋯ ». */
async function cocher(p: Page, width: number) {
  if (width >= 760) return;
  await expect(p.getByLabel('Sélectionner Noah Dubois').first()).toBeHidden();
  await p.getByLabel('Plus d’options', { exact: true }).click();
  await p.getByRole('button', { name: 'Cocher des élèves' }).click();
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`élèves en lot : écrire à deux élèves et les ranger dans un groupe, à ${viewport.width} px`, async ({ browser }) => {
    const tag = `${viewport.width}-${Date.now().toString(36)}`;
    const p = await as(browser, 'Marine Roy', viewport);
    const group = `Lot ${tag}`;
    await p.evaluate(async ({ wid, name }) => {
      const r = await fetch(`/api/v1/workspaces/${wid}/teams`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ name }) });
      if (r.status !== 201) throw new Error(`groupe : ${r.status}`);
    }, { wid: WS_A, name: group });

    await p.goto(`/coach/${WS_A}/athletes`);
    await cocher(p, viewport.width);
    await p.getByLabel('Sélectionner Camille Laurent').first().check();
    await p.getByLabel('Sélectionner Noah Dubois').first().check();
    const bar = p.getByRole('region', { name: 'Actions sur la sélection' });
    await expect(bar).toContainText('2 sélectionnés');
    expect(await overflow(p)).toBe(0);

    await bar.getByRole('button', { name: 'Écrire à la sélection' }).click();
    await bar.getByLabel(/Message à 2 élèves/).fill(`Bonjour {prénom}, point d’équipe ${tag}`);
    await expect(bar).toContainText(/Aperçu pour (Camille|Noah) : « Bonjour (Camille|Noah), point d’équipe/);
    await shot(p, `effectif-lot-${viewport.width}`);
    await bar.getByRole('button', { name: 'Envoyer à 2 élèves' }).click();
    await expect(p.getByRole('status').filter({ hasText: 'Envoyé à 2 élèves' })).toBeVisible();

    await p.goto(`/coach/${WS_A}/messages/${NOAH}`);
    await expect(p.getByText(`Bonjour Noah, point d’équipe ${tag}`).locator('visible=true').first()).toBeVisible();

    // Ranger la sélection dans un groupe.
    await p.goto(`/coach/${WS_A}/athletes`);
    await cocher(p, viewport.width);
    await p.getByLabel('Sélectionner Noah Dubois').first().check();
    const bar2 = p.getByRole('region', { name: 'Actions sur la sélection' });
    await bar2.getByLabel('Groupe où les ajouter').selectOption({ label: group });
    await bar2.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(p.getByRole('status').filter({ hasText: `1 élève dans « ${group} »` })).toBeVisible();
    await expect(p.getByRole('list', { name: 'Groupes' }).getByRole('listitem').filter({ hasText: group })).toContainText('1 élève');

    expect(await overflow(p)).toBe(0);
  });
}

test('l’élève n’a pas d’actions en lot', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const r = await p.goto(`/coach/${WS_A}/athletes`);
  expect(r?.status() === 404 || !p.url().includes('/coach/')).toBe(true);
  await expect(p.getByRole('region', { name: 'Actions sur la sélection' })).toHaveCount(0);
});
