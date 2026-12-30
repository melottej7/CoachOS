import { expect, test, type Page } from './contextes';

/**
 * D-158 · Gestes du calendrier dans un vrai navigateur : glisser pour déplacer puis « Annuler », copier par le menu et
 * coller un autre jour puis « Annuler », supprimer un brouillon puis ⌘Z / Ctrl+Z, copier-coller au clavier, déplacer une
 * séance publiée (à republier), la supprimer puis « Annuler ». Les séances du test sont créées trois semaines plus loin : rien ne dépend du jour du lancement.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;

/** Lundi de la semaine dans trois semaines, en date locale (AAAA-MM-JJ). */
function mondayIn3Weeks(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 21);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayOf = (p: Page, title: string) => p.locator('[data-day]').filter({ has: p.locator('[data-workout]', { hasText: title }) }).first().getAttribute('data-day');

async function create(p: Page, title: string, localDate: string): Promise<string> {
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/workouts`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { data: { localDate, timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title, instructions: null, durationSeconds: 1800, distanceM: null, intervals: [] } },
  });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

test('glisser, annuler, copier-coller, retirer, raccourcis ; une séance publiée déplacée attend la republication', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Marine Roy/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));

  const monday = mondayIn3Weeks();
  const suffix = Date.now().toString(36);
  const draft = `Brouillon geste ${suffix}`;
  const pub = `Publiée geste ${suffix}`;
  await create(p, draft, plus(monday, 1));
  const pubId = await create(p, pub, plus(monday, 3));
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/publications`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { changes: [{ id: pubId, revision: 1 }] },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);

  await p.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${monday}`);
  await p.waitForLoadState('networkidle');

  // Glisser le brouillon du mardi au vendredi, puis « Annuler ».
  await p.locator('[data-workout]', { hasText: draft }).dragTo(p.locator(`[data-day="${plus(monday, 4)}"]`));
  await expect(p.getByRole('status').filter({ hasText: /déplacée au/ })).toBeVisible();
  await expect.poll(() => dayOf(p, draft)).toBe(plus(monday, 4));
  await p.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(() => dayOf(p, draft)).toBe(plus(monday, 1));

  // Copier par le menu, coller le samedi, « Annuler » retire la copie.
  await p.getByLabel(`Gestes pour « ${pub} »`).click();
  await p.getByRole('button', { name: /Copier \(pour coller ailleurs\)/ }).click();
  await expect(p.getByText(`« ${pub} » est copiée`)).toBeVisible();
  await p.locator(`[data-day="${plus(monday, 5)}"]`).getByRole('button', { name: /Coller/ }).click();
  await expect.poll(() => p.locator('[data-workout]', { hasText: pub }).count()).toBe(2);
  await p.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(() => p.locator('[data-workout]', { hasText: pub }).count()).toBe(1);
  await p.getByRole('button', { name: 'Terminer' }).click();

  // Supprimer le brouillon (sans confirmation : Camille ne l’a jamais vu), puis ⌘Z / Ctrl+Z le rétablit.
  await p.getByLabel(`Gestes pour « ${draft} »`).click();
  await p.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(p.locator('[data-workout]', { hasText: draft })).toHaveCount(0);
  await p.locator(`[data-day="${monday}"]`).getByRole('link', { name: /Ajouter une séance/ }).focus();
  await p.keyboard.press('ControlOrMeta+z');
  await expect(p.locator('[data-workout]', { hasText: draft })).toHaveCount(1);

  // Clavier : copier le brouillon, le coller le dimanche.
  await p.locator('[data-workout]', { hasText: draft }).getByRole('link').focus();
  await p.keyboard.press('ControlOrMeta+c');
  await expect(p.getByText(`« ${draft} » est copiée`)).toBeVisible();
  await p.locator(`[data-day="${plus(monday, 6)}"]`).getByRole('link', { name: /Ajouter une séance/ }).focus();
  await p.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => p.locator('[data-workout]', { hasText: draft }).count()).toBe(2);
  await p.getByRole('button', { name: 'Terminer' }).click();

  // Déplacer la séance publiée par le menu : elle attend la republication.
  await p.getByLabel(`Gestes pour « ${pub} »`).click();
  await p.getByRole('button', { name: 'Déplacer au…' }).click();
  await p.getByRole('button', { name: 'Autre date…' }).click();
  await p.getByRole('button', { name: 'Déplacer', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: /à republier pour que Camille la voie/ })).toBeVisible();
  await expect(p.locator('[data-workout]', { hasText: pub }).getByText('Modifiée, non publiée')).toBeVisible();

  // Décision 2026-12-13-supprimer-seance : supprimer la séance publiée demande confirmation, prévient Camille, s’annule.
  await p.getByLabel(`Gestes pour « ${pub} »`).click();
  await p.getByRole('button', { name: 'Supprimer…' }).click();
  await expect(p.getByText(/Camille la voit déjà/)).toBeVisible();
  await p.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: /supprimée · Camille est prévenu·e/ })).toBeVisible();
  await expect(p.locator('[data-workout]', { hasText: pub })).toHaveCount(0);
  await p.getByRole('button', { name: 'Annuler' }).click();
  await expect(p.locator('[data-workout]', { hasText: pub })).toHaveCount(1);
});

/**
 * D-221 · Au téléphone (390 px, écran tactile) : appuyer un instant sur une séance, la glisser sur un autre jour (la page défile
 * près du bord), « Annuler » ; un balayage rapide fait défiler sans rien déplacer ; « Déplacer au… » en un toucher ; une séance
 * publiée glissée se republie d’un toucher (« Publier »).
 */
test('au doigt : appui long puis glisser, balayage sans effet, « Déplacer au… », « Publier » juste après', async ({ browser }) => {
  // Le doigt avance pas à pas pendant que la page défile : plus long qu’un clic.
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Marine Roy/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));

  const monday = plus(mondayIn3Weeks(), 7);
  const suffix = Date.now().toString(36);
  const draft = `Brouillon tactile ${suffix}`;
  const pub = `Publiée au doigt ${suffix}`;
  await create(p, draft, monday);
  const pubId = await create(p, pub, plus(monday, 1));
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/publications`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { changes: [{ id: pubId, revision: 1 }] },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  await p.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${monday}`);
  await p.waitForLoadState('networkidle');
  // Le mode d’emploi s’ouvre à la demande : Outils › Gestes et repères.
  await p.getByTestId('week-tools').getByText('Outils', { exact: true }).click();
  await p.getByRole('button', { name: 'Gestes et repères' }).click();
  await expect(p.getByText('appuie un instant dessus')).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/calendrier-reperes-390.png` });
  await p.getByRole('button', { name: 'Fermer' }).click();

  const cdp = await context.newCDPSession(p);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const center = async (sel: string) => { const b = (await p.locator(sel).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 24) }; };

  // Balayage rapide : la page défile, la séance reste au lundi.
  const card = `[data-workout]:has-text("${draft}")`;
  await p.locator(card).scrollIntoViewIfNeeded();
  let a = await center(card);
  await touch('touchStart', a.x, a.y);
  for (let i = 1; i <= 6; i++) await touch('touchMove', a.x, a.y - i * 20);
  await touch('touchEnd', a.x, a.y - 120);
  // Le temps que la page finisse de défiler sur son élan (un toucher pendant l’élan ne peut pas tenir la séance).
  await p.waitForTimeout(1500);
  expect(await dayOf(p, draft)).toBe(monday);

  // Appui d’un instant, puis glisser jusqu’au jeudi : la séance y va ; « Annuler » la ramène.
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.locator(card).scrollIntoViewIfNeeded();
  a = await center(card);
  await touch('touchStart', a.x, a.y);
  await p.waitForTimeout(450);
  // Le doigt descend vers le jeudi ; près du bas de l’écran, la page défile toute seule jusqu’à lui.
  const thursday = p.locator(`[data-day="${plus(monday, 3)}"]`);
  let y = a.y;
  for (let i = 0; i < 120 && !/dropTarget/.test((await thursday.getAttribute('class')) ?? ''); i++) {
    const tb = (await thursday.boundingBox())!;
    y = Math.max(10, Math.min(834, Math.min(y + 40, tb.y + 24)));
    await touch('touchMove', a.x, y);
    await p.waitForTimeout(40);
  }
  await expect(thursday).toHaveClass(/dropTarget/);
  await touch('touchEnd', a.x, y);
  await expect(p.getByRole('status').filter({ hasText: /déplacée au/ })).toBeVisible();
  await expect.poll(() => dayOf(p, draft)).toBe(plus(monday, 3));
  expect(p.url()).toContain('/calendar');
  await p.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(() => dayOf(p, draft)).toBe(monday);

  // Sans glisser : ⋯ › « Déplacer au… » › un jour, en un toucher ; puis « Publier » : Camille voit la nouvelle date.
  await p.getByLabel(`Gestes pour « ${pub} »`).click();
  await p.getByRole('button', { name: 'Déplacer au…' }).click();
  await p.getByRole('button', { name: /^Sam\. / }).click();
  await expect(p.getByRole('status').filter({ hasText: /à republier/ })).toBeVisible();
  await expect.poll(() => dayOf(p, pub)).toBe(plus(monday, 5));
  await p.getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: /Publiée : Camille voit/ })).toBeVisible();
  await expect(p.locator('[data-workout]', { hasText: pub }).getByText('Publiée', { exact: true })).toBeVisible();
});
