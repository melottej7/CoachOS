import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-seances-hybrides · Séances CoachOS de remise en forme, Hyrox et CrossFit. Le coach (1440 px) choisit
 * Hyrox, le type « Simulation de course », lit la simulation complète et la copie (catégorie et niveau gardés), puis trouve
 * Fran par la recherche. Au téléphone (390 px), pour Camille, il part du WOD de référence Cindy et le publie ; l’élève le
 * lit à 390 et 1440 px.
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

test('séances CoachOS hybrides : Hyrox par type de séance, WOD de référence publié pour un élève', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });

  await coach.goto(`/coach/${WS_A}/library#coachos`);
  const cos = coach.getByRole('region', { name: /Séances CoachOS/ });
  await cos.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Hyrox · \d+/ }).check();
  await cos.getByRole('group', { name: 'Type de séance' }).getByRole('radio', { name: 'Simulation de course', exact: true }).check();
  await expect(cos.getByText('Une moitié ou toute la course')).toBeVisible();
  await expect(cos.getByRole('status')).toHaveText(/^3 sur \d+$/);
  const card = cos.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'Simulation Hyrox complète' }) });
  await expect(card).toContainText('Hyrox · Simulation de course');
  await card.getByRole('button', { name: 'Simulation Hyrox complète' }).click();
  const peek = coach.getByRole('dialog');
  await expect(peek).toContainText('For time');
  await expect(peek).toContainText('Traîneau poussé');
  await expect(peek).toContainText('Wall ball');
  // Une course For time sans limite : durée minimale, jamais « environ ».
  await expect(peek).toContainText('au moins');
  await shot(coach, 'seances-hybrides-1440');
  await peek.getByRole('button', { name: 'Copier et modifier' }).click();
  await coach.waitForURL(/\/library\/[0-9a-f-]{36}\?copie=coachos/);
  await expect(coach.locator('#lib-level')).toHaveValue('advanced');
  await expect(coach.locator('#lib-category')).toHaveValue('race');
  expect(await overflow(coach)).toBe(0);

  // CrossFit : un WOD de référence trouvé par son nom.
  await coach.goto(`/coach/${WS_A}/library#coachos`);
  await cos.getByRole('searchbox').fill('Fran');
  await expect(cos.getByRole('heading', { name: 'WOD de référence : Fran' })).toBeVisible();

  // Au téléphone, pour Camille : le panneau propose le sport de la séance, puis le type « WOD de référence ».
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('crossfit');
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  const sheet = coach.getByRole('dialog', { name: 'Partir d’une séance type' });
  await sheet.getByRole('radio', { name: /^Séances CoachOS · \d+/ }).click();
  await expect(sheet.getByRole('radio', { name: 'CrossFit', exact: true })).toBeChecked();
  await sheet.getByRole('radio', { name: 'Tous niveaux', exact: true }).click();
  await sheet.getByRole('radiogroup', { name: 'Type de séance' }).getByRole('radio', { name: 'WOD de référence', exact: true }).click();
  await expect(sheet.getByRole('region', { name: 'Séances CoachOS' }).getByRole('button')).toHaveCount(5);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'seances-hybrides-390');
  const cindy = sheet.getByRole('button', { name: /^WOD de référence : Cindy/ });
  await expect(cindy).toContainText('CoachOS · CrossFit · WOD de référence · Intermédiaire');
  await cindy.click();
  await coach.waitForURL(/template=coachos-cf-ref-cindy/);
  await expect(coach.locator('#sport')).toHaveValue('crossfit');
  await expect(coach.locator('#instructions')).toHaveValue(/Vingt minutes/);
  const title = `Cindy de Camille ${tag}`;
  await coach.locator('#title').fill(title);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // L’élève lit son WOD au téléphone puis à l’ordinateur.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  await expect(p.getByText('AMRAP 20 min').first()).toBeVisible();
  await expect(p.getByText(/15 Squat/).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'seances-hybrides-eleve-390');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByText('AMRAP 20 min').first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'seances-hybrides-eleve-1440');
});
