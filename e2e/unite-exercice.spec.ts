import { expect, test, type Browser, type Page } from './contextes';
import { addExercise } from './exercices';

/**
 * Musculation fluide pour débutant : une planche arrive en 30 s et un traîneau en 25 m, pas en « 10 répétitions ».
 * L’élève lit « Exercice 1 sur 3 » plutôt qu’« Étape 1 sur 18 », note ses répétitions sous l’objectif, et retrouve
 * « Comment faire ? » replié pendant ses séries. Coach à 390 px (la carte tient), élève à 390 puis 1440 px.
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

test('chaque exercice dans son unité : répétitions, secondes, mètres ; l’élève suit exercice par exercice', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(`Unités e2e ${Date.now().toString(36)}`);
  await coach.locator('#sport').selectOption('strength');
  for (const name of ['Planche', 'Traîneau poussé', 'Squat']) await addExercise(coach, name);
  await coach.getByText('Ce que lira l’élève').click();
  await expect(coach.getByRole('listitem').filter({ hasText: /^3 × \(Planche · 30 s \/ repos 1 min 30 s\)$/ })).toBeVisible();
  await expect(coach.getByRole('listitem').filter({ hasText: /^3 × \(Traîneau poussé · 25 m \/ repos 1 min 30 s\)$/ })).toBeVisible();
  // La carte réduite se rouvre d’un toucher : quatre mesures, dont « Distance », tiennent à 390 px.
  const sled = coach.getByRole('group', { name: 'Bloc 2' });
  await sled.getByRole('button', { name: 'Déplier le bloc 2' }).click();
  await expect(sled.getByRole('radio', { name: 'Distance' })).toBeChecked();
  expect(await overflow(coach)).toBe(0);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}/suivre`);
  await expect(p.getByRole('button', { name: 'Exercice 1 sur 3' })).toBeVisible();
  await expect(p.locator('#fw-gate')).toHaveText('Planche');
  await expect(p.getByText('3 séries · 30 s · repos 1 min 30 s')).toBeVisible();
  await p.getByRole('button', { name: 'Passer cet exercice' }).click();
  await expect(p.locator('#fw-gate')).toHaveText('Traîneau poussé');
  await expect(p.getByText('3 séries · 25 m · repos 1 min 30 s')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Exercice 2 sur 3' })).toBeVisible();
  await p.getByRole('button', { name: 'Passer cet exercice' }).click();
  await expect(p.locator('#fw-gate')).toHaveText('Squat');
  // Avant l’exercice, sans animation : le geste est déplié.
  await expect(p.getByText('Le mouvement')).toBeVisible();
  await p.getByRole('button', { name: 'C’est parti' }).click();
  // Série de squats : la saisie est sous l’objectif, le geste replié.
  await expect(p.locator('#fw-name')).toHaveText('Squat');
  await expect(p.getByLabel('Répétitions faites')).toBeInViewport();
  await expect(p.locator('summary').filter({ hasText: 'Comment faire ?' })).toBeVisible();
  await expect(p.getByText('Le mouvement')).toBeHidden();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'unite-serie-390');

  await p.setViewportSize({ width: 1440, height: 900 });
  expect(await overflow(p)).toBe(0);
  await shot(p, 'unite-serie-1440');
});
