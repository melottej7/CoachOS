import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-272 · Messages et retours dans la même boîte : l’élève envoie son retour ; le coach (téléphone) le voit dans
 * « Messages » (tuile de l’Accueil, onglet, ligne de l’élève en tête), le lit dans la conversation et le traite en
 * répondant ; un second retour se range par « Marquer comme traité ». Droits : l’élève n’a aucun geste de traitement.
 * Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
const PHONE = { width: 390, height: 844 };
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: RegExp, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: who }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

/** Le coach crée et publie une séance ; Camille envoie son retour. */
async function withFeedback(coach: Page, camille: Page, title: string, comment: string): Promise<string> {
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('running');
  await coach.locator('#duration').fill('40');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/feedback`);
  await camille.locator('#state-completed').check();
  await camille.locator('#comment').fill(comment);
  await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
  await camille.waitForURL(/notice=sent/);
  return sid;
}

test('le retour arrive dans Messages ; répondre le traite, « Marquer comme traité » le range ; l’élève n’a pas ces gestes', async ({ browser }) => {
  const coach = await as(browser, /Marine Roy/, PHONE);
  const camille = await as(browser, /Camille Laurent/, PHONE);
  const tag = Date.now().toString().slice(-5);
  const first = `Footing fusion ${tag}`;
  const second = `Seuil fusion ${tag}`;
  await withFeedback(coach, camille, first, 'Bonnes jambes, un peu de vent.');

  // Accueil : une seule tuile « Messages » ; la navigation dit « Messages », plus « Retours ».
  await coach.goto(`/coach/${WS_A}/planning`);
  const tile = coach.getByRole('list', { name: 'Aujourd’hui' }).getByRole('link', { name: /messages? à traiter : .*retours? de séance/ });
  await expect(tile).toBeVisible();
  const nav = coach.getByRole('navigation', { name: 'Espace coach' });
  await expect(nav.getByRole('link', { name: /^Messages/ })).toBeVisible();
  await expect(nav.getByRole('link', { name: /^Retours/ })).toHaveCount(0);
  await shot(coach, 'fusion-accueil-390');
  await tile.click();
  await coach.waitForURL(/\/messages$/);

  // La boîte : Camille en tête, avec son retour à traiter, et l’accès à la file.
  const rows = coach.getByRole('complementary').getByRole('listitem');
  await expect(rows.first()).toContainText('Camille Laurent');
  await expect(rows.first()).toContainText(/retours? .*à traiter|Retour à traiter/);
  await expect(coach.getByRole('link', { name: /Traiter (le retour en attente|les \d+ retours à la suite)/ })).toHaveAttribute('href', `/coach/${WS_A}/review`);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'fusion-boite-390');
  await rows.first().getByRole('link').click();
  await coach.waitForURL(new RegExp(`/messages/${CAMILLE}`));

  // La conversation : le retour dans le fil, ses gestes dessous ; répondre le traite.
  await expect(coach.getByText(first).last()).toBeVisible();
  const actions = coach.getByRole('button', { name: 'Marquer comme traité' });
  await expect(actions.last()).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'fusion-conversation-390');
  // D-273 : « Répondre » ouvre sur place les réponses toutes faites, la réponse de l’IA et le texte libre.
  await coach.getByRole('button', { name: 'Répondre', exact: true }).filter({ hasText: 'Répondre' }).last().click();
  // Au téléphone : un seul champ, pleine largeur ; la barre d’écriture du fil s’efface, les réponses rapides sont repliées.
  await expect(coach.getByLabel('Ta réponse à Camille')).toBeVisible();
  await expect(coach.locator('#msg-text')).toBeHidden();
  await expect(coach.getByRole('button', { name: 'Bien noté. Écoute tes sensations et lève le pied si besoin.' })).toHaveCount(0);
  expect((await coach.getByLabel('Ta réponse à Camille').boundingBox())!.width).toBeGreaterThan(280);
  await expect(coach.getByRole('button', { name: 'Proposer une réponse (IA)' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'fusion-repondre-390');
  const reply = `Bien joué, on garde ce rythme (${tag}).`;
  const before = await coach.getByRole('button', { name: 'Marquer comme traité' }).count();
  await coach.getByLabel('Ta réponse à Camille').fill(reply);
  await coach.getByRole('button', { name: 'Envoyer et traiter' }).last().click();
  await expect(coach.getByText(reply).last()).toBeVisible();
  // Répondre, c’est traiter : ce retour n’a plus ses gestes.
  await expect(coach.getByRole('button', { name: 'Marquer comme traité' })).toHaveCount(before - 1);

  // Traité : le retour a quitté la file.
  await coach.goto(`/coach/${WS_A}/review`);
  await expect(coach.getByRole('link').filter({ hasText: first })).toHaveCount(0);

  // Second retour : « Marquer comme traité » dans la conversation, sans message.
  await withFeedback(coach, camille, second, 'Dur sur la fin.');
  await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  await expect(coach.getByText(second).last()).toBeVisible();
  const left = await coach.getByRole('button', { name: 'Marquer comme traité' }).count();
  await coach.getByRole('button', { name: 'Marquer comme traité' }).last().click();
  await expect(coach.getByRole('button', { name: 'Marquer comme traité' })).toHaveCount(left - 1);
  await coach.goto(`/coach/${WS_A}/review`);
  await expect(coach.getByRole('link').filter({ hasText: second })).toHaveCount(0);

  // Droits : Camille lit sa conversation (réponse du coach, « Vu par ton coach »), sans geste de traitement.
  await camille.goto(`/athlete/${WS_A}/messages/coach`);
  await expect(camille.getByText(reply)).toBeVisible();
  await expect(camille.getByText('Vu par ton coach').first()).toBeVisible();
  await expect(camille.getByRole('button', { name: 'Marquer comme traité' })).toHaveCount(0);
  await expect(camille.getByRole('link', { name: 'Détail' })).toHaveCount(0);
});
