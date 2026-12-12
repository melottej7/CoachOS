import { expect, test } from './contextes';
import type { Browser, Page } from '@playwright/test';

/**
 * Décision 2026-12-08-semaine-du-groupe · La semaine d’un groupe à l’échelle : bilan du groupe jour par jour, séances
 * sans nouvelle marquées, filtre « À regarder », et le chemin depuis « Mon calendrier » filtré sur le groupe.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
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
  test(`semaine du groupe : bilan par jour et « À regarder », à ${viewport.width} px`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    const name = `Semaine ${viewport.width}-${Date.now().toString(36)}`;
    const tid = await p.evaluate(async ({ wid, name, ids }) => {
      const h = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() });
      const t = await (await fetch(`/api/v1/workspaces/${wid}/teams`, { method: 'POST', headers: h(), body: JSON.stringify({ name }) })).json() as { id: string };
      for (const aid of ids) await fetch(`/api/v1/workspaces/${wid}/teams/${t.id}/athletes/${aid}`, { method: 'PUT', headers: h(), body: '{}' });
      return t.id;
    }, { wid: WS_A, name, ids: [CAMILLE, NOAH] });

    await p.goto(`/coach/${WS_A}/calendar/moi`);
    await p.getByRole('navigation', { name: 'Séances de quel groupe ?' }).getByRole('link', { name }).click();
    await p.waitForURL(new RegExp(`team=${tid}`));
    await p.getByRole('link', { name: 'Ouvrir la semaine du groupe, élève par élève' }).click();
    await p.waitForURL(new RegExp(`/groups/${tid}/week`));

    const table = p.getByRole('region', { name: `Séances du groupe ${name}` });
    await expect(table.getByRole('rowheader', { name: 'Le groupe' })).toBeVisible();
    const filter = p.getByRole('navigation', { name: 'Quels élèves ?' });
    await expect(filter.getByRole('link', { name: 'Tous (2)' })).toHaveAttribute('aria-current', 'page');
    expect(await overflow(p)).toBe(0);
    await shot(p, `semaine-groupe-${viewport.width}`);

    await filter.getByRole('link', { name: /^À regarder \(\d\)$/ }).click();
    await p.waitForURL(/vue=regarder/);
    await expect(filter.getByRole('link', { name: /^À regarder/ })).toHaveAttribute('aria-current', 'page');
    expect(await overflow(p)).toBe(0);
  });
}

test('l’élève n’ouvre pas la semaine d’un groupe', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const r = await p.goto(`/coach/${WS_A}/groups/30000000-0000-4000-8000-000000000001/week`);
  expect(r?.status() === 404 || !p.url().includes('/groups/')).toBe(true);
});
