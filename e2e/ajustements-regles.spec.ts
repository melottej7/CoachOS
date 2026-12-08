import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-ajustements-et-regles · Le coach règle « Ce que CoachOS fait de lui-même » dans Ma méthode (1440 px) ;
 * après un retour très dur de Noah, l’ajustement préparé apparaît dans « À décider » et s’applique d’un geste (390 px).
 * Les règles sont remises à « Éteint » à la fin. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const headers = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN });
const brussels = (offset: number) => { const d = new Date(Date.now() + offset * 86_400_000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(d); };
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
async function published(p: Page, localDate: string, title: string): Promise<string> {
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts`, { headers: headers(), data: { data: { localDate, timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title, instructions: null, durationSeconds: 3000, distanceM: null, intervals: [] } } });
  expect(r.status(), await r.text()).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  const pub = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/publications`, { headers: headers(), data: { changes: [{ id, revision: 1 }] } });
  expect(pub.status(), await pub.text()).toBe(200);
  return id;
}
async function setLevel(p: Page, label: string) {
  await p.goto(`/coach/${WS_A}/methode#autonomie`);
  const box = p.getByRole('region', { name: 'Ce que CoachOS fait de lui-même' });
  await box.getByLabel('Que faire ?').first().selectOption({ label });
  await box.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(box.getByLabel('Que faire ?').first()).toHaveValue(label === 'Éteint' ? 'off' : label === 'Me le signaler' ? 'suggest' : 'prepare');
  return box;
}

test('règles d’autonomie : retour très dur, ajustement préparé puis appliqué par le coach', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const hard = await published(desk, brussels(-1), `Fractionné ${tag}`);
  await published(desk, brussels(1), `Footing ${tag}`);
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  const fb = await noah.request.put(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts/${hard}/feedback`, { headers: headers(), data: { publishedRevision: 1, expectedRevision: null, state: 'completed', durationSeconds: 3000, rpe: 9, comment: null } });
  expect(fb.status(), await fb.text()).toBe(200);

  const box = await setLevel(desk, 'Me le préparer');
  expect(await overflow(desk)).toBe(0);
  await box.scrollIntoViewIfNeeded();
  await shot(desk, 'regles-autonomie-1440');

  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/planning`);
  const list = phone.getByRole('region', { name: 'Ajustements selon tes règles' });
  const line = list.getByRole('listitem').filter({ hasText: `« Fractionné ${tag} » très dure (effort 9/10)` });
  await expect(line).toBeVisible();
  await expect(line.getByRole('list', { name: 'Ajustement proposé pour Noah' })).toContainText(`Footing ${tag} : 50 min → 40 min`);
  expect(await overflow(phone)).toBe(0);
  await line.scrollIntoViewIfNeeded();
  await shot(phone, 'ajustement-390');
  await line.getByRole('button', { name: 'Appliquer' }).click();
  await expect(phone.getByRole('status').filter({ hasText: /^Ajusté : \d+ séances?, Noah est prévenu/ })).toBeVisible();

  await setLevel(desk, 'Éteint');
});
