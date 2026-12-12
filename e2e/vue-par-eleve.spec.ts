import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-vue-par-eleve · L’élève ouvre sa séance publiée ; dans le calendrier du coach, la carte porte
 * « Vue par l’élève ». Vu à 1440 et 390 px pour les deux rôles. Photos si SHOTS est défini.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const LONG = '30000000-0000-4000-8000-000000000004'; // « Sortie longue », dans 5 jours (jeu fictif)
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const inFiveDays = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date(Date.now() + 5 * 86_400_000));

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`à ${viewport.width} px : « Vue par l’élève » dans le calendrier du coach`, async ({ browser }) => {
    const athlete = await as(browser, 'Camille Laurent', viewport);
    const seen = athlete.waitForResponse((r) => r.url().includes(`/athlete-sessions/${LONG}/seen`) && r.request().method() === 'POST');
    await athlete.goto(`/athlete/${WS_A}/workouts/${LONG}`);
    await expect(athlete.getByRole('heading', { name: 'Sortie longue' })).toBeVisible();
    expect((await seen).status()).toBe(200);

    const coach = await as(browser, 'Marine Roy', viewport);
    await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${inFiveDays()}`);
    const card = coach.locator(`[data-workout="${LONG}"]`);
    await expect(card.getByText('Vue par l’élève')).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await shot(coach, `vue-par-eleve-${viewport.width}`);
  });
}
