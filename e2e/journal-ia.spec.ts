import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-journal-ia · « Changements faits avec l’IA » dans le dossier de l’élève : un programme écrit avec
 * l’IA (simulée) apparaît en tête de l’aperçu, et s’annule en deux gestes. Coach à 390 puis 1440 px. Photos si SHOTS.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const headers = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN });
function mondayIn(weeks: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 * weeks);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('journal de l’IA : le programme écrit avec l’IA se lit dans le dossier et s’annule', async ({ browser }) => {
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  // Un programme d’une semaine, loin devant, écrit par l’IA simulée puis enregistré en brouillon (rien publié).
  const r = await phone.request.post(`/api/v1/workspaces/${WS_A}/ai-program`, { headers: headers(), data: { text: 'Force, 2 séances par semaine', weeks: 1, startMonday: mondayIn(9), target: { kind: 'athlete', id: NOAH } } });
  expect(r.status(), await r.text()).toBe(200);
  const draft = await r.json() as { suggestionId: string; program: { weeks: { sessions: { date: string; sport: string; title: string; notation: string }[] }[] } };
  const sessions = draft.program.weeks.flatMap((w) => w.sessions.map((s) => ({ date: s.date, sport: s.sport, title: s.title, notation: s.notation })));
  const saved = await phone.request.post(`/api/v1/workspaces/${WS_A}/ai-program/save`, { headers: headers(), data: { suggestionId: draft.suggestionId, sessions } });
  expect(saved.status(), await saved.text()).toBe(201);

  await phone.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  const journal = phone.getByRole('region', { name: 'Changements faits avec l’IA' });
  await expect(journal).toBeVisible();
  const item = journal.getByRole('listitem').filter({ hasText: 'Programme écrit avec l’IA' }).first();
  await expect(item).toContainText(`${sessions.length} séances`);
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'journal-ia-390');

  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await desk.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  const deskItem = desk.getByRole('region', { name: 'Changements faits avec l’IA' }).getByRole('listitem').filter({ hasText: 'Programme écrit avec l’IA' }).first();
  await deskItem.getByRole('button', { name: 'Annuler' }).click();
  await expect(deskItem.getByText(/Retirer ce que l’IA a écrit/)).toBeVisible();
  await deskItem.getByRole('button', { name: 'Oui, annuler ce changement' }).click();
  await expect(deskItem.getByRole('status')).toContainText(`Annulé : ${sessions.length} séances remises comme avant`);
  await expect(deskItem.getByText('Annulé', { exact: true })).toBeVisible();
  await shot(desk, 'journal-ia-1440');

  // L’élève n’a pas accès au dossier du coach.
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  const denied = await noah.goto(`/coach/${WS_A}/athletes/${NOAH}`);
  expect(denied?.status()).toBe(404);
});
