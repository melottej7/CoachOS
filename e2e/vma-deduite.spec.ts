import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-266 · « La distance n’est pas bien calculée du tout » : 20 min + 8 × (3 min + 200 m) + 10 min affichait « 1,6 km
 * environ ». Sans VMA ni résultat : « au moins », et pourquoi. Avec un résultat de l’élève : la VMA en est déduite, toute la
 * séance compte, et l’écran dit d’où vient le chiffre. Inès (fiche sans compte) : rien ne dépend des autres parcours.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const INES = '20000000-0000-4000-8000-000000000003';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });

test('distance d’une séance en minutes : « au moins » sans VMA, puis déduite du résultat de l’élève', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await p.goto(`/coach/${WS_A}/athletes/${INES}/workouts/new?date=${inDays(12)}`);
  await p.locator('select#sport').selectOption('running');
  await p.getByText('Écrire la séance en texte').click();
  await p.getByLabel('Ta séance en texte').fill("20' Z2 + 8×(3' Z5 + 200m Z1) + 10' Z1");
  await p.getByRole('button', { name: 'Créer ces blocs' }).click();
  await p.getByLabel('Titre', { exact: true }).fill('8 × 3 min');
  await p.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await p.waitForURL(/\/workouts\/[0-9a-f-]{36}/);

  const stats = p.locator('dl').filter({ hasText: 'Distance' }).first();
  await expect(stats).toContainText('1,6');
  await expect(stats).toContainText('au moins');
  await expect(stats).not.toContainText('environ');
  await expect(p.getByText(/^Sans VMA ni résultat de l’élève/).first()).toBeVisible();

  // Un 10 km en 46 min 30 s enregistré dans son dossier : la VMA en est déduite.
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${INES}/performances`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { sport: 'running', kind: 'race', name: '10 km de Namur', distanceM: 10000, durationS: 2790, doneOn: inDays(-30) },
  });
  expect(r.status(), await r.text()).toBe(201);
  await p.reload();
  await expect(stats).toContainText('environ');
  await expect(stats).not.toContainText('au moins');
  const km = Number((await stats.locator('dd').nth(2).textContent())!.replace(/[^\d,]/g, '').replace(',', '.'));
  expect(km).toBeGreaterThan(9);
  expect(km).toBeLessThan(14);
  await expect(p.getByText(/^Estimé avec une VMA de .* km\/h, déduite de son résultat : 10 km de Namur/).first()).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await shot(p, 'vma-deduite-390');
});
