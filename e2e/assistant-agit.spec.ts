import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-assistant-qui-agit · « Allège la prochaine séance de Noah » : l’assistant (IA simulée) propose
 * l’avant et l’après, le coach valide (390 px) ; le changement est au journal de l’IA du dossier (1440 px).
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const headers = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN });
const brussels = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date(Date.now() + offset * 86_400_000));
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('assistant qui agit : proposé, validé par le coach, journalisé', async ({ browser }) => {
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  // Une séance à venir pour Noah, au cas où le jeu fictif n’en aurait plus.
  const w = await phone.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts`, { headers: headers(), data: { data: { localDate: brussels(2), timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title: 'Footing de l’assistant', instructions: null, durationSeconds: 3000, distanceM: null, intervals: [] } } });
  expect(w.status(), await w.text()).toBe(201);

  await phone.goto(`/coach/${WS_A}/planning`);
  await phone.getByRole('button', { name: 'Demander à CoachOS' }).click();
  await phone.getByLabel('Demander à CoachOS').fill('Allège la prochaine séance de Noah de 30 %');
  await phone.getByRole('button', { name: 'Demander', exact: true }).click();
  const list = phone.getByRole('list', { name: 'Changements proposés' });
  await expect(list).toContainText(/Alléger · Noah · .+ : avant .+ → après .+ min/);
  expect(await overflow(phone)).toBe(0);
  await list.scrollIntoViewIfNeeded();
  await shot(phone, 'assistant-agit-390');
  await phone.getByRole('button', { name: 'Valider le changement' }).click();
  await expect(phone.getByRole('status').filter({ hasText: /^Fait : 1 séance modifiée/ })).toBeVisible();

  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await desk.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  const journal = desk.getByRole('region', { name: 'Changements faits avec l’IA' });
  await expect(journal.getByText('Demandé à l’assistant : alléger').first()).toBeVisible();
  expect(await overflow(desk)).toBe(0);
  await shot(desk, 'assistant-agit-journal-1440');
});
