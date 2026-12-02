import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-233 · La séance écrite en texte suit le niveau : des mots pour un débutant, des zones pour les autres, jamais de RPE.
 * « marche » se lit sans guillemets. Coach à 1440 et 390 px ; l’élève lit sa séance à 390 et 1440 px.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
const level = async (p: Page, lv: string) => {
  const status = await p.evaluate(async ([wid, aid, l]) => (await fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/levels`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ sport: 'running', level: l }),
  })).status, [WS_A, CAMILLE, lv]);
  expect(status).toBe(200);
};

test('séance en texte : mots pour un débutant, zones sinon, marche sans guillemets', async ({ browser }) => {
  const title = `Reprise en douceur ${Date.now().toString(36)}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await level(coach, 'beginner');

  // Débutante : l’aide et le texte parlent en mots ; l’aperçu montre les zones.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('running');
  await coach.locator('#title').fill(title);
  await coach.getByText('Écrire la séance en texte').click();
  const box = coach.getByLabel('Ta séance en texte');
  await expect(box).toHaveAttribute('placeholder', /très facile/);
  await coach.getByText('Comment l’écrire ?').click();
  await expect(coach.getByRole('rowheader', { name: "6×(1' soutenu + R1' marche)" })).toBeVisible();
  await box.fill("10' très facile + 6×(1' soutenu + R1' marche) + 8' très facile");
  await expect(coach.getByText(/CoachOS a compris 3 blocs/)).toBeVisible();
  await expect(coach.getByText(/6 × \(1 min · Z4 \(seuil\)/).first()).toBeVisible();
  await shot(coach, 'sans-rpe-coach-1440');
  expect(await overflow(coach)).toBe(0);
  await coach.setViewportSize({ width: 390, height: 844 });
  await box.scrollIntoViewIfNeeded();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'sans-rpe-coach-390');
  await coach.setViewportSize({ width: 1440, height: 900 });
  await coach.getByRole('button', { name: /Créer ces blocs|Remplacer la séance/ }).click();
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;

  // Rouverte : le texte revient en mots ; élève confirmée : la même séance revient en zones.
  const reopened = async () => {
    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/${sid}/edit`);
    await coach.getByText('Écrire la séance en texte').click();
    return coach.getByLabel('Ta séance en texte');
  };
  await expect(await reopened()).toHaveValue("10' très facile + 6×(1' soutenu + R1' marche) + 8' très facile");
  await level(coach, 'advanced');
  await expect(await reopened()).toHaveValue("10' Z1 + 6×(1' Z4 + R1' marche) + 8' Z1");

  // Ni « RPE » dans l’aide d’une séance de musculation.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByText('Écrire la séance en texte').click();
  await coach.getByText('Comment l’écrire ?').click();
  await expect(coach.getByRole('rowheader', { name: '10 squats effort 7/10' })).toBeVisible();
  expect(await coach.locator('main').innerText()).not.toMatch(/RPE/);

  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/${sid}`);
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await p.setViewportSize(size);
    await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
    await expect(p.getByRole('heading', { name: title })).toBeVisible();
    await expect(p.getByText('récupération 1 min · marche').first()).toBeVisible();
    expect(await p.locator('main').innerText()).not.toMatch(/RPE/);
    expect(await overflow(p)).toBe(0);
    await shot(p, `sans-rpe-eleve-${size.width}`);
  }
  await p.context().close();
  await coach.context().close();
});
