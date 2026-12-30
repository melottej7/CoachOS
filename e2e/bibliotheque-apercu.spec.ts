import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-221 · Bibliothèque : un clic sur une séance ouvre son aperçu (exercices, consignes) ; « Renommer » sur place ; l’ordre des
 * exercices change à la poignée (souris à 1440 px, doigt à 390 px) ou aux flèches du clavier, enregistré aussitôt. Une séance
 * CoachOS se lit seulement : « Copier et modifier ».
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const step = (phase: string, seconds: number, zone: number) => ({ type: 'step', phase, measure: { kind: 'time', seconds }, intensity: { kind: 'zone', zone } });

async function as(browser: Browser, viewport: { width: number; height: number }, touch = false): Promise<Page> {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Marine Roy/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
async function template(p: Page, title: string): Promise<string> {
  return p.evaluate(async ({ wid, title, intervals }) => {
    const r = await fetch(`/api/v1/workspaces/${wid}/templates`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ category: 'tempo', workout: { sport: 'running', title, instructions: 'Reste relâché sur le tempo.', durationSeconds: null, distanceM: null, intervals } }),
    });
    if (r.status !== 201) throw new Error(`création : ${r.status}`);
    return ((await r.json()) as { id: string }).id;
  }, { wid: WS_A, title, intervals: [step('warmup', 900, 1), step('work', 1200, 3), step('cooldown', 300, 1)] });
}
/** Titres des lignes de l’aperçu, dans l’ordre. */
const rows = (p: Page) => p.locator('dialog[open] [data-row]').evaluateAll((els) => els.map((e) => (e.querySelector('[class*="rowTitle"]')?.textContent ?? '').replace(/\u00a0/g, ' ')));

test('aperçu : ouvrir d’un clic, renommer, déplacer à la souris et au clavier ; CoachOS en lecture', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const p = await as(browser, { width: 1440, height: 900 });
  await template(p, `Tempo aperçu ${tag}`);
  await p.goto(`/coach/${WS_A}/library`);
  await p.getByRole('button', { name: `Tempo aperçu ${tag}`, exact: true }).click();
  const dlg = p.getByRole('dialog', { name: `Tempo aperçu ${tag}` });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Reste relâché sur le tempo.')).toBeVisible();
  expect(await rows(p)).toEqual(['15 min · échauffement', '20 min · effort', '5 min · retour au calme']);
  await shot(p, 'apercu-1440');

  // Glisser la poignée de l’échauffement sous le retour au calme.
  const grip = (i: number) => dlg.locator('[data-grip]').nth(i);
  const last = (await dlg.locator('[data-row]').nth(2).boundingBox())!;
  const g0 = (await grip(0).boundingBox())!;
  await p.mouse.move(g0.x + g0.width / 2, g0.y + g0.height / 2);
  await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(g0.x + g0.width / 2, g0.y + ((last.y + last.height - 4 - g0.y) * i) / 10);
  await p.mouse.up();
  expect(await rows(p)).toEqual(['20 min · effort', '5 min · retour au calme', '15 min · échauffement']);
  await expect(dlg.getByText('Enregistré', { exact: true })).toBeVisible();

  // Clavier : la poignée du dernier exercice, flèche haut deux fois : il revient en tête.
  await grip(2).focus();
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  expect(await rows(p)).toEqual(['15 min · échauffement', '20 min · effort', '5 min · retour au calme']);
  await expect(dlg.getByText('Enregistré', { exact: true })).toBeVisible();

  // Renommer sur place.
  await dlg.getByRole('button', { name: 'Renommer la séance' }).click();
  await p.getByLabel('Nouveau nom de la séance').fill(`Tempo du jeudi ${tag}`);
  await p.getByLabel('Nouveau nom de la séance').press('Enter');
  const renamed = p.getByRole('dialog', { name: `Tempo du jeudi ${tag}` });
  await expect(renamed).toBeVisible();
  await expect(renamed.getByText('Enregistré', { exact: true })).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(p.getByRole('button', { name: `Tempo du jeudi ${tag}`, exact: true })).toBeVisible();

  // Après rechargement : le nom et l’ordre sont gardés (une seule révision attendue à chaque geste).
  await p.reload();
  await p.getByRole('button', { name: `Tempo du jeudi ${tag}`, exact: true }).click();
  expect(await rows(p)).toEqual(['15 min · échauffement', '20 min · effort', '5 min · retour au calme']);
  await p.keyboard.press('Escape');

  // « Renommer » depuis le menu de la carte ouvre l’aperçu sur le champ.
  await p.getByLabel(`Plus d’actions pour « Tempo du jeudi ${tag} »`).click();
  await p.getByRole('button', { name: 'Renommer' }).click();
  await expect(p.getByLabel('Nouveau nom de la séance')).toBeFocused();
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');

  // Séance CoachOS : aperçu en lecture, sans poignée ni « Renommer » ; « Copier et modifier ».
  await p.getByRole('navigation', { name: 'Sur cette page' }).getByRole('link', { name: /^Séances CoachOS · \d+$/ }).click();
  await p.getByRole('button', { name: 'Full body machines A', exact: true }).click();
  const cos = p.getByRole('dialog', { name: 'Full body machines A' });
  await expect(cos.getByText('Presse à cuisses')).toBeVisible();
  await expect(cos.locator('[data-grip]')).toHaveCount(0);
  await expect(cos.getByRole('button', { name: 'Renommer la séance' })).toHaveCount(0);
  await expect(cos.getByRole('button', { name: 'Copier et modifier' })).toBeVisible();
});

test('au doigt (390 px) : la poignée glisse un exercice, sans faire défiler la page', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const p = await as(browser, { width: 390, height: 844 }, true);
  await template(p, `Tempo doigt ${tag}`);
  await p.goto(`/coach/${WS_A}/library`);
  await p.getByRole('button', { name: `Tempo doigt ${tag}`, exact: true }).click();
  const dlg = p.getByRole('dialog', { name: `Tempo doigt ${tag}` });
  await expect(dlg).toBeVisible();
  const box = (await dlg.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await shot(p, 'apercu-390');

  const cdp = await p.context().newCDPSession(p);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const g = (await dlg.locator('[data-grip]').nth(0).boundingBox())!;
  const last = (await dlg.locator('[data-row]').nth(2).boundingBox())!;
  const x = g.x + g.width / 2, y = g.y + g.height / 2, to = last.y + last.height - 4;
  await touch('touchStart', x, y);
  for (let i = 1; i <= 10; i++) await touch('touchMove', x, y + ((to - y) * i) / 10);
  await touch('touchEnd', x, to);
  expect(await rows(p)).toEqual(['20 min · effort', '5 min · retour au calme', '15 min · échauffement']);
  await expect(dlg.getByText('Enregistré', { exact: true })).toBeVisible();
});
