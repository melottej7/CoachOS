import { expect, test } from './contextes';
import type { Browser, Page } from '@playwright/test';

/**
 * D-274 · « Choisir d’entrée entre mon calendrier de coach, celui d’un élève ou un autre » : un sélecteur « Calendrier de »
 * en tête du Calendrier (moi, un élève, un groupe) et l’onglet « Le mien ». L’élève n’ouvre pas le calendrier du coach.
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
  test(`calendrier de qui ? moi, un élève, à ${viewport.width} px`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}`);
    const chooser = p.getByLabel('Calendrier de');
    await expect(chooser).toHaveValue(`a:${NOAH}`);

    await chooser.selectOption('me');
    await p.waitForURL(/\/calendar\/moi\?week=/);
    await expect(p.getByRole('heading', { level: 1, name: 'Mon calendrier' })).toBeVisible();
    await expect(p.getByRole('list', { name: 'Ma semaine' }).locator(':scope > li')).toHaveCount(7);
    await expect(p.getByLabel('Calendrier de')).toHaveValue('me');
    // Décision 2026-12-08-mon-calendrier-resume : les séances de l’effectif se résument en une ligne par jour.
    await expect(p.getByRole('list', { name: 'Ma semaine' }).getByText(/^\d+ séances?( prévues?)?( · .+)?$/).first()).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `calendrier-le-mien-${viewport.width}`);

    // La semaine suivante est gardée quand on passe à un élève.
    await p.getByRole('link', { name: /suivante/i }).first().click();
    await p.waitForURL(/week=\d{4}-\d{2}-\d{2}/);
    const week = new URL(p.url()).searchParams.get('week')!;
    await p.getByLabel('Calendrier de').selectOption(`a:${CAMILLE}`);
    await p.waitForURL((u) => u.pathname.endsWith('/calendar') && u.searchParams.get('athlete') === CAMILLE);
    expect(new URL(p.url()).searchParams.get('week')).toBe(week);
    expect(await overflow(p)).toBe(0);
  });
}

test('l’élève n’ouvre pas le calendrier du coach', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const r = await p.goto(`/coach/${WS_A}/calendar/moi`);
  expect(r?.status() === 404 || !p.url().includes('/calendar/moi')).toBe(true);
  await expect(p.getByRole('heading', { name: 'Mon calendrier' })).toHaveCount(0);
});
