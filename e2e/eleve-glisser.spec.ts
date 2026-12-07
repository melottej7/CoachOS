import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-258 · « Côté élève, il doit pouvoir déplacer ses séances lui-même en les glissant d’un jour à l’autre. » L’élève (390 px)
 * glisse une séance publiée, « Annuler », puis passe par « Changer de jour » ; son coach (1440 px) la voit « Déplacée par
 * l’élève ». Séance créée trois semaines plus loin : rien ne dépend du jour du lancement.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

function mondayIn3Weeks(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 21);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayOf = (p: Page, title: string) => p.locator('[data-day]').filter({ hasText: title }).first().getAttribute('data-day');

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('élève : glisser sa séance, « Annuler », « Changer de jour » ; le coach la voit déplacée', async ({ browser }) => {
  const monday = mondayIn3Weeks();
  const title = `Fractionné à déplacer ${Date.now().toString(36)}`;

  // Le coach publie une séance le mardi.
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const c = await coach.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { data: { localDate: plus(monday, 1), timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title, instructions: null, durationSeconds: 1800, distanceM: null, intervals: [] } },
  });
  expect(c.status(), await c.text()).toBe(201);
  const id = ((await c.json()) as { id: string }).id;
  const pub = await coach.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/publications`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { changes: [{ id, revision: 1 }] },
  });
  expect(pub.status(), await pub.text()).toBeLessThan(300);

  // L’élève la glisse du mardi au jeudi, puis « Annuler ».
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  await noah.goto(`/athlete/${WS_A}/schedule?week=${monday}`);
  await expect(noah.getByText('Un autre jour t’arrange ?')).toBeVisible();
  await noah.locator('[data-day]').filter({ hasText: title }).getByRole('link').dragTo(noah.locator(`[data-day="${plus(monday, 3)}"]`));
  await expect(noah.getByRole('status').filter({ hasText: /déplacée au/ })).toBeVisible();
  await expect.poll(() => dayOf(noah, title)).toBe(plus(monday, 3));
  await shot(noah, 'eleve-glisser-390');
  await noah.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(() => dayOf(noah, title)).toBe(plus(monday, 1));

  // « Changer de jour » : sans glisser, au samedi.
  await noah.getByLabel(`Changer de jour : ${title}`).click();
  await noah.getByRole('button', { name: /^Sam/ }).click();
  await expect.poll(() => dayOf(noah, title)).toBe(plus(monday, 5));
  expect(await noah.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  // Le coach la voit au samedi, « Déplacée par l’élève ».
  await coach.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}&week=${monday}`);
  const card = coach.locator(`[data-day="${plus(monday, 5)}"] [data-workout]`, { hasText: title });
  await expect(card).toBeVisible();
  await expect(card.getByText('Déplacée par l’élève')).toBeVisible();
  await shot(coach, 'eleve-glisser-coach-1440');
});
