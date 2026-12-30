import { expect, test, type Browser, type Page } from './contextes';
import { addExercise } from './exercices';

/**
 * Décision 2026-12-08-specialites-fitness · Remise en forme, Hyrox et CrossFit : proposés dans les sports encadrés et à
 * la création d’une séance, qui s’écrit alors par exercices, comme la musculation. Coach à 1440 et 390 px.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`remise en forme, Hyrox et CrossFit à ${viewport.width} px`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/settings?onglet=espace`);
    await p.getByRole('heading', { name: 'Spécialités' }).click(); // la ligne s’ouvre d’un toucher
    const chips = p.getByRole('group', { name: 'Sports encadrés' });
    for (const name of ['Remise en forme', 'Hyrox', 'CrossFit']) await expect(chips.getByText(name, { exact: true })).toBeVisible();

    await p.goto(`/coach/${WS_A}/athletes/${NOAH}/workouts/new`);
    const sport = p.locator('#sport');
    for (const v of ['fitness', 'hyrox', 'crossfit']) await expect(sport.locator(`option[value="${v}"]`)).toHaveCount(1);
    await sport.selectOption('hyrox');
    // Séance par exercices : le sélecteur d’exercices et le cardio sur machine, comme en musculation.
    await expect(p.getByRole('button', { name: 'Cardio', exact: true })).toBeVisible();
    await addExercise(p, 'Fentes arrière');
    await expect(p.getByRole('group', { name: 'Bloc 1' }).getByLabel('Exercice')).toHaveValue('Fentes arrière');
    expect(await overflow(p)).toBe(0);
    await shot(p, `specialites-fitness-${viewport.width}`);
  });
}
