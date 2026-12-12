import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-208 · Les kilos réels : sur une machine sans charge prévue, l’élève note ses kilos pendant « Suivre »
 * (repris d’une série à l’autre), répond « Faite » depuis Aujourd’hui, retrouve « la dernière fois » à la séance
 * suivante et voit l’évolution dans Progression. Élève à 390 px, coach à 1440 px.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(d);
};
async function as(browser: Browser, name: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}

test('kilos notés pendant « Suivre », emportés par « Faite », évolution dans Progression', async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const exercise = `Tirage e2e ${stamp}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  // Deux séances sans charge prévue, hier et aujourd’hui, publiées par l’API du coach (sa session, mêmes droits que l’éditeur).
  const api = coach.context().request;
  // Les écritures exigent l’origine de l’app (protection contre les requêtes d’autres sites).
  const origin = new URL(coach.url()).origin;
  const step = { type: 'step', phase: 'work', sport: null, measure: { kind: 'reps', reps: 10 }, intensity: { kind: 'none' }, cadence: null, note: null, exercise: { id: null, name: exercise } };
  const rest = { type: 'step', phase: 'rest', sport: null, measure: { kind: 'time', seconds: 90 }, intensity: { kind: 'none' }, cadence: null, note: null };
  const ids: string[] = [];
  for (const d of [day(-1), day(0)]) {
    const r = await api.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/workouts`, {
      headers: { 'idempotency-key': crypto.randomUUID(), origin },
      data: { data: { localDate: d, timeZone: 'Europe/Brussels', sport: 'strength', title: `Dos ${stamp} ${d}`, intervals: [{ type: 'repeat', times: 3, steps: [step, rest] }] } },
    });
    expect(r.status()).toBe(201);
    const j = await r.json() as { id: string; workingRevision: number };
    const p = await api.post(`/api/v1/workspaces/${WS_A}/athletes/${CAMILLE}/publications`, {
      headers: { 'idempotency-key': crypto.randomUUID(), origin }, data: { changes: [{ id: j.id, revision: j.workingRevision }] },
    });
    expect(p.status()).toBe(200);
    ids.push(j.id);
  }

  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const follow = async (sid: string, kg: string) => {
    await camille.goto(`/athlete/${WS_A}/workouts/${sid}/suivre`);
    await camille.getByRole('button', { name: 'C’est parti' }).click();
    const kgField = camille.getByLabel('Charge utilisée en kg');
    await expect(kgField).toBeVisible();
    await kgField.fill(kg);
    for (let k = 0; k < 2; k++) {
      await camille.getByRole('button', { name: 'Fait, suivant' }).click();
      await camille.getByRole('button', { name: 'Passer le repos' }).click();
      // Les kilos de la série précédente sont repris d’office.
      await expect(camille.getByLabel('Charge utilisée en kg')).toHaveValue(kg);
    }
    await camille.getByRole('button', { name: 'Fait, suivant' }).click();
    await expect(camille.getByText('Séance terminée, bravo !')).toBeVisible();
  };
  // Aujourd’hui : la séance du jour garde sa carte (« Retour envoyé ») ; celle d’hier quitte la liste une fois répondue.
  const quickDone = async (title: string, stays: boolean) => {
    await camille.goto(`/athlete/${WS_A}/today`);
    // Retour de Jérôme (10 déc. 2026) : la séance d’hier est une ligne repliée, qu’on touche pour répondre.
    const heading = stays ? camille.getByRole('heading', { name: title, exact: true }) : camille.locator('summary').filter({ hasText: title });
    const card = camille.locator('article, section').filter({ has: heading });
    if (!stays) await heading.click();
    await card.getByRole('button', { name: 'Faite', exact: true }).click();
    await card.getByRole('button', { name: 'Moyen', exact: true }).click();
    if (stays) await expect(card.getByText('Retour envoyé')).toBeVisible();
    else await expect(heading).toHaveCount(0);
  };

  await follow(ids[0]!, '40');
  await quickDone(`Dos ${stamp} ${day(-1)}`, false);

  await camille.goto(`/athlete/${WS_A}/workouts/${ids[1]}/suivre`);
  await expect(camille.getByText(/La dernière fois : 10 × 40 kg/)).toBeVisible();
  await follow(ids[1]!, '42.5');
  await quickDone(`Dos ${stamp} ${day(0)}`, true);

  await camille.goto(`/athlete/${WS_A}/progress`);
  const row = camille.getByRole('listitem').filter({ hasText: exercise });
  await expect(row).toContainText('40 kg → 42,5 kg');
  await expect(row.locator('svg')).toHaveCount(1);
  expect(await camille.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression`);
  await expect(coach.getByRole('listitem').filter({ hasText: exercise })).toContainText('40 kg → 42,5 kg');
});
