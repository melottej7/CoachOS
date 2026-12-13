import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-269 · Retour du fondateur : « Je ne vois pas comment publier les séances qui sont en brouillon, il faut pouvoir les
 * publier une à une, semaine par semaine ou toutes celles du programme en même temps. » Et : « Cette semaine » entre les
 * flèches se lisait comme la semaine affichée. Coach à 390 puis 1440 px (fiche et calendrier), élève à 390 px, droits.
 * Séances créées cinq semaines plus loin : rien ne dépend du jour du lancement.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function mondayIn(weeks: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 * weeks);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const headers = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN });

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

async function draft(p: Page, localDate: string, title: string): Promise<string> {
  const r = await p.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/workouts`, {
    headers: headers(),
    data: { data: { localDate, timeZone: 'Europe/Brussels', sortOrder: 0, sport: 'running', title, instructions: null, durationSeconds: 2400, distanceM: null, intervals: [] } },
  });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

test('publier une séance, puis la semaine, puis tout le programme ; la semaine affichée se lit entre les flèches', async ({ browser }) => {
  const w1 = mondayIn(5);
  const w2 = plus(w1, 7);
  const w3 = plus(w1, 14);
  const tag = Date.now().toString(36);
  const t = { seuil: `Seuil 5×3' ${tag}`, footing: `Footing facile ${tag}`, fractionne: `Fractionné 30/30 ${tag}`, longue: `Sortie longue ${tag}` };

  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await draft(desk, plus(w1, 1), t.seuil);
  await draft(desk, plus(w1, 3), t.footing);
  const idFractionne = await draft(desk, plus(w2, 2), t.fractionne);
  await draft(desk, plus(w3, 5), t.longue);

  // Droits : l’élève et le coach d’un autre espace ne publient rien.
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  const hugo = await as(browser, 'Hugo Petit', { width: 1440, height: 900 });
  for (const other of [noah, hugo]) {
    const r = await other.request.post(`/api/v1/workspaces/${WS_A}/athletes/${NOAH}/publications`, { headers: headers(), data: { changes: [{ id: idFractionne, revision: 1 }] } });
    expect([403, 404], await r.text()).toContain(r.status());
  }
  await noah.goto(`/athlete/${WS_A}/schedule?week=${w2}`);
  await expect(noah.getByText(t.fractionne)).toHaveCount(0);

  // Coach au téléphone : la semaine affichée est écrite entre les flèches, et les deux publications sont visibles d’emblée.
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/athletes/${NOAH}?semaine=${w1}#sa-semaine`);
  const phoneWeek = phone.getByRole('region', { name: 'Semaine de Noah' });
  await expect(phoneWeek.getByTestId('semaine-affichee')).toContainText('Dans 5 semaines');
  await expect(phoneWeek.getByRole('link', { name: 'Revenir à cette semaine' })).toBeVisible();
  await expect(phoneWeek.getByRole('button', { name: /^Publier la semaine du .+ \(2 brouillons\)$/ })).toBeVisible();
  await expect(phoneWeek.getByRole('button', { name: /^Publier tout le programme \(\d+ (brouillons?|séances?)\)/ })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'publier-fiche-390');

  // Ordinateur, fiche de l’élève. 1) Une séance : ⋯ › « Publier pour Noah… » › confirmation › « Publier ».
  await desk.goto(`/coach/${WS_A}/athletes/${NOAH}?semaine=${w1}#sa-semaine`);
  const week = desk.getByRole('region', { name: 'Semaine de Noah' });
  await expect(week.getByTestId('semaine-affichee')).toContainText('Dans 5 semaines');
  await week.getByLabel(`Gestes pour « ${t.seuil} »`).click();
  await desk.getByRole('button', { name: 'Publier pour Noah…' }).click();
  await expect(desk.getByText(`Publier « ${t.seuil} » pour Noah, le mar.`)).toBeVisible();
  await shot(desk, 'publier-une-seance-1440');
  await desk.getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(desk.getByRole('status').filter({ hasText: `Publiée : Noah voit « ${t.seuil} »` })).toBeVisible();
  await expect(week.locator('[data-workout]').filter({ hasText: t.seuil })).toContainText('Publiée');

  // 2) La semaine : il reste un brouillon ; la confirmation dit combien, pour qui, quel jour.
  await week.getByRole('button', { name: /^Publier la semaine du .+ \(1 brouillon\)$/ }).click();
  await expect(week.getByText(/^Publier 1 séance pour Noah, le jeu\./)).toBeVisible();
  await expect(week.getByText(new RegExp(`· ${t.footing}`))).toBeVisible();
  await week.getByRole('button', { name: 'Publier 1 séance' }).click();
  await expect(week.getByText('1 séance publiée : Noah la voit maintenant (une seule notification).')).toBeVisible();
  await expect(week.locator('[data-workout]').filter({ hasText: t.footing })).toContainText('Publiée');
  await expect(week.getByRole('button', { name: /^Publier la semaine/ })).toHaveCount(0);

  // 3) Tout le programme : les semaines suivantes, regroupées, puis publiées d’un coup.
  const all = week.getByRole('button', { name: /^Publier tout le programme \(\d+ (brouillons?|séances?)\)/ });
  const n = Number((await all.textContent())?.match(/\((\d+)/)?.[1]);
  expect(n).toBeGreaterThanOrEqual(2);
  await all.click();
  await expect(week.getByText(new RegExp(`^Publier ${n} séances? pour Noah, du `))).toBeVisible();
  await expect(week.getByText(t.fractionne)).toBeVisible();
  await expect(week.getByText(t.longue)).toBeVisible();
  await shot(desk, 'publier-programme-1440');
  await week.getByRole('button', { name: new RegExp(`^Publier ${n} séances?$`) }).click();
  await expect(week.getByText(new RegExp(`^${n} séances? publiées? : Noah`))).toBeVisible();
  await expect(week.getByRole('button', { name: /^Publier tout le programme/ })).toHaveCount(0);

  // Calendrier, semaine suivante : tout est publié, la semaine affichée est écrite, « Revenir à cette semaine » à part.
  await desk.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}&week=${w2}`);
  await expect(desk.getByTestId('semaine-affichee')).toContainText('Dans 6 semaines');
  await expect(desk.getByRole('link', { name: 'Revenir à cette semaine' })).toBeVisible();
  await expect(desk.locator('[data-workout]').filter({ hasText: t.fractionne })).toContainText('Publiée');
  await expect(desk.getByRole('button', { name: /^Publier la semaine/ })).toHaveCount(0);
  expect(await overflow(desk)).toBe(0);

  // L’élève voit ses séances.
  await noah.goto(`/athlete/${WS_A}/schedule?week=${w2}`);
  await expect(noah.getByText(t.fractionne)).toBeVisible();
  await noah.goto(`/athlete/${WS_A}/schedule?week=${w3}`);
  await expect(noah.getByText(t.longue)).toBeVisible();
  await shot(noah, 'publier-eleve-390');
});
