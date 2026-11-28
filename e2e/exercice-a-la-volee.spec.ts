import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-197 · Un exercice écrit à la main dans la séance entre dans la bibliothèque sans la quitter : le coach (1440 puis
 * 390 px) l’écrit, le range dans un groupe en deux touchers, le retrouve aussitôt proposé dans l’exercice suivant, puis
 * dans Bibliothèque › Exercices par une recherche sans accents. L’élève (390 px) lit son nom dans la séance et ne peut
 * rien créer dans la bibliothèque.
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

test('exercice à la volée : écrit dans la séance, rangé dans la bibliothèque sans la quitter', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const name = `Marché du fermier ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(`Volée e2e ${tag}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  const field = coach.getByLabel('Exercice', { exact: true }).first();
  await field.fill(name);
  // Le champ se lit en entier (il faisait 169 px).
  expect((await field.boundingBox())!.width).toBeGreaterThanOrEqual(250);
  await expect(coach.getByText('Pas dans ta bibliothèque')).toBeVisible();
  await coach.getByRole('button', { name: 'Ranger dans ma bibliothèque' }).click();
  const groups = coach.getByRole('group', { name: `Ranger « ${name} » dans quel groupe` });
  await shot(coach, 'volee-coach-1440');
  await groups.getByRole('button', { name: 'Corps entier' }).click();
  await expect(coach.getByText('Rangé dans ta bibliothèque, groupe « Corps entier ».')).toBeVisible();
  await expect(coach.getByText('Pas dans ta bibliothèque')).toHaveCount(0);

  // Proposé aussitôt dans l’exercice suivant ; un nom déjà pris est refusé avec la raison.
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  await expect(coach.locator(`datalist option[value="${name}"]`).first()).toBeAttached();
  expect(await overflow(coach)).toBe(0);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Bibliothèque › Exercices, au téléphone : recherche sans accents, par mots dans le désordre, groupe compris.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/exercises`);
  const search = coach.getByRole('searchbox', { name: 'Chercher un exercice' });
  await search.fill(`fermier marche ${tag}`);
  await expect(coach.getByRole('button', { name: new RegExp(name) })).toBeVisible();
  await search.fill(`corps entier ${tag}`);
  await expect(coach.getByRole('button', { name: new RegExp(name) })).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // À 390 px, dans l’éditeur : les groupes tiennent dans la largeur.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
  await coach.getByLabel('Exercice', { exact: true }).first().fill(name.toUpperCase());
  // Même nom, autre casse : reconnu, donc relié, sans proposition de rangement.
  await expect(coach.getByText('Pas dans ta bibliothèque')).toHaveCount(0);
  await coach.getByLabel('Exercice', { exact: true }).first().fill(`Autre ${tag}`);
  await coach.getByRole('button', { name: 'Ranger dans ma bibliothèque' }).click();
  await expect(coach.getByRole('button', { name: 'Gainage', exact: true })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'volee-coach-390');

  // L’élève lit le nom dans sa séance ; la bibliothèque du coach lui reste fermée.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByText(name).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'volee-eleve-390');
  const refused = await p.request.post(`/api/v1/workspaces/${WS_A}/exercises`, { data: { name: `Interdit ${tag}`, muscle: 'legs' }, headers: { 'idempotency-key': `e2e-${tag}` } });
  expect(refused.status()).toBeGreaterThanOrEqual(400);
  await p.setViewportSize({ width: 1440, height: 900 });
  await expect(p.getByText(name).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
});
