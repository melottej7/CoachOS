import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-214 · Bibliothèque de séances types par niveau. Le coach (1440 px) parcourt les séances CoachOS par niveau et
 * méthode, en copie une dans ses séances types et la modifie ; puis, pour Camille, part d’une séance CoachOS
 * (exercices reliés à sa bibliothèque) et l’enregistre aussi comme séance type « Intermédiaire » en un geste. Au
 * téléphone (390 px), le panneau filtre par niveau. L’élève (390 px) lit la séance publiée ; la copie lui est fermée.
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

test('séances types par niveau : séances CoachOS copiées ou utilisées, séance enregistrée comme séance type', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });

  // Bibliothèque : les séances CoachOS, à part des miennes, filtrées par niveau et par méthode.
  await coach.goto(`/coach/${WS_A}/library`);
  await coach.getByRole('link', { name: /Séances CoachOS · \d+/ }).click();
  const cos = coach.getByRole('region', { name: /Séances CoachOS/ });
  await expect(cos.getByRole('status')).toHaveText(/^\d+ séances$/);
  // Bibliothèque, tranche 2 : le sport d’abord, puis la méthode.
  await cos.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Musculation · 50/ }).check();
  await expect(cos.getByRole('status')).toHaveText(/^50 sur \d+$/);
  await cos.getByRole('group', { name: 'Niveau' }).getByRole('radio', { name: 'Débutant', exact: true }).check();
  await cos.getByRole('group', { name: 'Méthode' }).getByRole('radio', { name: 'Full body', exact: true }).check();
  await expect(cos.getByRole('status')).toHaveText(/^5 sur \d+$/);
  await expect(cos.getByText('Tout le corps à chaque séance')).toBeVisible();
  const card = cos.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'Full body machines A' }) });
  // La carte montre les premiers exercices ; séries et répétitions sont dans l’aperçu.
  await expect(card).toContainText('Presse à cuisses');
  await shot(coach, 'seances-coachos-1440');
  expect(await overflow(coach)).toBe(0);

  // Copier : la copie s’ouvre, niveau compris ; je la renomme. La séance CoachOS reste la même.
  await card.getByRole('button', { name: 'Copier dans mes séances' }).click();
  await coach.waitForURL(/\/library\/[0-9a-f-]{36}\?copie=coachos/);
  await expect(coach.getByText('Copiée dans tes séances types')).toBeVisible();
  await expect(coach.locator('#lib-level')).toHaveValue('beginner');
  await expect(coach.locator('#lib-category')).toHaveValue('strength');
  const mine = `Full body maison ${tag}`;
  await coach.locator('#lib-title').fill(mine);
  await coach.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await coach.waitForURL(/\/library$/);
  const myCard = coach.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: mine }) });
  await expect(myCard).toContainText('Débutant');
  await expect(myCard).toContainText('Copie CoachOS');
  await coach.getByRole('navigation', { name: 'Sur cette page' }).getByRole('link', { name: /^Séances CoachOS · \d+/ }).click();
  await expect(coach.getByRole('region', { name: /Séances CoachOS/ }).getByRole('heading', { name: 'Full body machines A' })).toBeVisible();

  // Pour Camille : partir d’une séance CoachOS, filtrée par niveau et méthode.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('strength');
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  const sheet = coach.getByRole('dialog', { name: 'Partir d’une séance type' });
  await sheet.getByRole('radio', { name: /^Séances CoachOS · \d+/ }).click();
  await sheet.getByRole('radio', { name: 'Intermédiaire', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Push-pull-legs', exact: true }).click();
  await expect(sheet.getByRole('region', { name: 'Séances CoachOS' }).getByRole('button')).toHaveCount(3);
  const push = sheet.getByRole('button', { name: /^Push intermédiaire \(poussée\)/ });
  await expect(push).toContainText('CoachOS · Push-pull-legs · Intermédiaire');
  await push.click();
  await coach.waitForURL(/template=coachos-ppl-push-i/);
  await expect(coach.locator('#title')).toHaveValue('Push intermédiaire (poussée)');
  await expect(coach.getByText('À partir de « Push intermédiaire (poussée) » (séance CoachOS).')).toBeVisible();
  await expect(coach.locator('#instructions')).toHaveValue(/Push, Pull, Legs/);
  expect(await overflow(coach)).toBe(0);

  // Un geste : enregistrée aussi comme séance type, niveau Intermédiaire.
  const title = `Push de Camille ${tag}`;
  await coach.locator('#title').fill(title);
  // Audit UX du 13 décembre : l’ajout aux séances types est rangé sous « Autres options ».
  await coach.getByText('Autres options', { exact: true }).click();
  await coach.getByText('Ajouter aussi à mes séances types').click();
  await coach.locator('#as-template-level').selectOption('intermediate');
  await expect(coach.locator('#as-template-category')).toHaveValue('strength');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved-template/);
  await expect(coach.getByText('Brouillon enregistré et ajouté à tes séances types')).toBeVisible();
  // Les exercices sont reliés à la bibliothèque du coach (fiche, dessin, conseils).
  await expect(coach.getByText('Développé couché haltères').first()).toBeVisible();
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Au téléphone : ma nouvelle séance type est là au bon niveau ; « Confirmé » la cache, « Tous niveaux » la rend.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  await sheet.getByRole('radio', { name: /^Mes séances/ }).click();
  await sheet.getByRole('searchbox', { name: 'Chercher une séance type' }).fill(tag);
  await sheet.getByRole('radio', { name: 'Tous niveaux', exact: true }).click();
  const row = sheet.getByRole('button', { name: new RegExp(`^${title}`) });
  await expect(row).toContainText('Intermédiaire');
  await sheet.getByRole('radio', { name: 'Confirmé', exact: true }).click();
  await expect(row).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'voir tous les niveaux' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'seances-coachos-390');
  await sheet.getByRole('button', { name: 'voir tous les niveaux' }).click();
  await expect(row).toBeVisible();
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await coach.goto(`/coach/${WS_A}/library#coachos`);
  expect(await overflow(coach)).toBe(0);

  // L’élève lit sa séance ; ni la copie ni les séances types ne lui sont ouvertes.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  await expect(p.getByText('Développé couché haltères').first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'seances-coachos-eleve-390');
  const refused = await p.evaluate(async (wid) => (await fetch(`/api/v1/workspaces/${wid}/templates/coachos`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ sessionId: 'coachos-fb-maison' }),
  })).status, WS_A);
  expect(refused).toBe(404);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  expect(await overflow(p)).toBe(0);
  // Fermer ses fenêtres : les parcours suivants ne portent pas leur charge.
  await p.context().close();
  await coach.context().close();
});
