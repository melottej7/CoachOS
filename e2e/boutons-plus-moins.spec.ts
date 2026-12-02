import { expect, test, type Browser, type Page } from './contextes';
import { addExercise } from './exercices';

/**
 * D-231 · Éditeur de séance : des boutons « − » et « + » toujours visibles autour des nombres (les flèches du navigateur
 * ne se voient pas partout, jamais sur téléphone). Ordinateur et téléphone tactile. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, touch: boolean): Promise<Page> {
  const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: touch, isMobile: touch, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const touch of [false, true]) {
  test(`− et + dans l’éditeur de séance, ${touch ? 'téléphone' : 'ordinateur'}`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', touch);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
    await p.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${day}`);
    await p.locator('#sport').selectOption('strength');
    const press = async (label: string, dir: 'up' | 'down') => {
      const b = p.getByLabel(label, { exact: true }).locator('..').locator(`[data-step="${dir}"]`);
      await expect(b).toBeVisible();
      if (touch) await b.tap(); else await b.click();
    };
    const value = (label: string) => p.getByLabel(label, { exact: true });

    // Paliers de cardio : minutes, secondes (le passage à la minute suit), niveau.
    await p.getByRole('button', { name: 'Cardio', exact: true }).click();
    await value('Minutes du palier 1').fill('4');
    await press('Minutes du palier 1', 'up');
    await expect(value('Minutes du palier 1')).toHaveValue('5');
    await press('Secondes du palier 1', 'down');
    await expect(value('Minutes du palier 1')).toHaveValue('4');
    await expect(value('Secondes du palier 1')).toHaveValue('55');
    await value('Niveau du palier 1').fill('3');
    await press('Niveau du palier 1', 'up');
    await expect(value('Niveau du palier 1')).toHaveValue('4');
    await value('Niveau du palier 1').press('ArrowDown');
    await expect(value('Niveau du palier 1')).toHaveValue('3');
    // Appui long : le nombre avance tout seul, puis s’arrête.
    if (!touch) {
      const up = value('Niveau du palier 1').locator('..').locator('[data-step="up"]');
      await up.scrollIntoViewIfNeeded();
      const b = (await up.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await p.mouse.down();
      await expect.poll(async () => Number(await value('Niveau du palier 1').inputValue())).toBeGreaterThan(5);
      await p.mouse.up();
      const stopped = await value('Niveau du palier 1').inputValue();
      await p.waitForTimeout(400);
      await expect(value('Niveau du palier 1')).toHaveValue(stopped);
    }
    const size = (await value('Niveau du palier 1').locator('..').locator('[data-step="up"]').boundingBox())!;
    expect(size.height).toBeGreaterThanOrEqual(touch ? 42 : 36);
    expect(await overflow(p)).toBe(0);
    await shot(p, `plus-moins-paliers-${touch ? 390 : 1440}`);

    // Musculation : séries, répétitions, charge, puis série par série.
    await addExercise(p, 'Squat goblet');
    await value('Nombre de répétitions').last().fill('10');
    const step = async (label: string, dir: 'up' | 'down') => {
      const b = value(label).last().locator('..').locator(`[data-step="${dir}"]`);
      if (touch) await b.tap(); else await b.click();
    };
    await step('Nombre de répétitions', 'up');
    await expect(value('Nombre de répétitions').last()).toHaveValue('11');
    await p.getByRole('radio', { name: 'Charge (kg)' }).last().check({ force: true });
    await value('Charge en kg').last().fill('12.5');
    await step('Charge en kg', 'up');
    await expect(value('Charge en kg').last()).toHaveValue('13');
    await p.getByRole('button', { name: 'Varier d’une série à l’autre' }).last().click();
    await step('Répétitions de la série 1', 'up');
    await expect(value('Répétitions de la série 1').last()).toHaveValue('12');
    await step('Charge de la série 1 en kg', 'down');
    await expect(value('Charge de la série 1 en kg').last()).toHaveValue('12');
    expect(await overflow(p)).toBe(0);
    await shot(p, `plus-moins-series-${touch ? 390 : 1440}`);
  });
}
