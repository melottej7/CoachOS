import { expect, test, type Browser, type Page } from './contextes';

/**
 * IA-3 (D-191) · « Programme avec l’IA » en simulation : pour Camille au téléphone (390 px), le coach écrit sa demande,
 * relit le programme semaine par semaine, corrige une séance et enregistre en brouillon (rien publié) ; pour un groupe
 * sur ordinateur (1440 px), le brouillon s’affiche avec ce que l’IA a lu. D-240 : une modification demandée donne une
 * version 2 ; D-241 : vue d’ensemble, détail à la demande ; D-243 : volume coloré par intensité. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('programme avec l’IA : relu, corrigé, enregistré en brouillon', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}`);
  await coach.getByRole('link', { name: 'Créer son programme' }).click();
  await coach.getByRole('link', { name: 'Préparer avec l’IA' }).click();
  await coach.waitForURL(/programme-ia/);
  await coach.getByLabel(/Ta demande pour Camille/).fill('Force en salle, 3 séances par semaine');
  await coach.getByLabel('Semaines').fill('2');
  await coach.getByRole('button', { name: 'Préparer le programme' }).click();
  await expect(coach.getByText('IA simulée', { exact: true })).toBeVisible();
  await expect(coach.getByText(/^Semaine 1 ·/)).toBeVisible();
  await expect(coach.getByText(/^L’IA a lu : la bibliothèque et les machines, les charges réalisées\.$/)).toBeVisible();
  // D-241 : vue d’ensemble ; le détail d’une séance s’ouvre en la touchant.
  await expect(coach.getByText(/^2 semaines · 6 séances · .+ au total$/)).toBeVisible();
  const first = coach.locator('#aip-1-0');
  await expect(first).toBeHidden();
  await coach.locator('details', { has: first }).locator('summary').click();
  await first.fill(`${await first.inputValue()} + 3×45" gainage`);
  await expect(coach.getByText(/Gainage · 45 s/).first()).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'programme-ia-390');
  // D-240 : le coach ajoute une information ; l’IA rend une version 2 du programme.
  await coach.getByLabel('Modifier avec l’IA').fill('Camille a une compétition le samedi de la semaine 2 : allège la fin de semaine');
  await coach.getByRole('button', { name: 'Modifier le programme' }).click();
  await expect(coach.getByText('Version 2', { exact: true })).toBeVisible();
  await expect(coach.getByText('1 modification demandée')).toBeVisible();
  await expect(coach.getByLabel('Modifier avec l’IA')).toHaveValue('');
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'programme-ia-version-2-390');
  await coach.getByRole('button', { name: /Enregistrer en brouillon \(6 séances\)/ }).click();
  await expect(coach.getByText('6 séances enregistrées en brouillon')).toBeVisible();
  // D-252 : le programme reste affiché ; « Publier » d’un geste.
  await expect(coach.getByText('Pas encore publiées : Camille ne les voit pas.')).toBeVisible();
  await expect(coach.getByText(/^Semaine 1 ·/)).toBeVisible();
  await coach.getByRole('button', { name: 'Publier les 6 séances' }).click();
  await expect(coach.getByText('6 séances publiées : Camille les voit')).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // Groupe, sur ordinateur : le coach crée un groupe avec Camille (API), puis prépare son programme.
  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await desk.goto(`/coach/${WS_A}/group-sessions`);
  const tid = await desk.evaluate(async ({ wid, aid }) => {
    const h = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() });
    const t = await (await fetch(`/api/v1/workspaces/${wid}/teams`, { method: 'POST', headers: h(), body: JSON.stringify({ name: `IA ${Date.now().toString(36)}` }) })).json() as { id: string };
    await fetch(`/api/v1/workspaces/${wid}/teams/${t.id}/athletes/${aid}`, { method: 'PUT', headers: h(), body: '{}' });
    return t.id;
  }, { wid: WS_A, aid: CAMILLE });
  await desk.goto(`/coach/${WS_A}/groups/${tid}/week`);
  await desk.getByRole('link', { name: 'Programme avec l’IA' }).click();
  await desk.getByLabel(/Ta demande pour le groupe/).fill('Endurance, 2 séances par semaine');
  // D-250 : 14 semaines, écrites en deux tranches (12 puis 2) sans geste du coach.
  await desk.getByLabel('Semaines').fill('14');
  await desk.getByRole('button', { name: 'Préparer le programme' }).click();
  await expect(desk.getByText(/^Semaine 1 ·/)).toBeVisible();
  // D-243 : volume par semaine coloré par intensité, avec légende et pourcentages écrits.
  await expect(desk.getByRole('figure', { name: /part de chaque intensité/ })).toBeVisible();
  await expect(desk.getByText('Spécifique (Z3–Z4)')).toBeVisible();
  await expect(desk.getByText(/^Endurance \d+ %/).first()).toBeVisible();
  expect(await overflow(desk)).toBe(0);
  await shot(desk, 'programme-ia-groupe-1440');
  await expect(desk.getByText('14 semaines · 28 séances', { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(desk.getByText(/^Semaine 14 ·/)).toBeVisible();
  await desk.getByRole('button', { name: /Enregistrer en brouillon \(28 séances\)/ }).click();
  await expect(desk.getByText('28 séances enregistrées en brouillon')).toBeVisible();
  await desk.getByRole('button', { name: 'Publier les 28 séances' }).click();
  await expect(desk.getByText('28 séances publiées : le groupe les voit')).toBeVisible();
});
