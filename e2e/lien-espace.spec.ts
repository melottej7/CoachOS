import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-217 · Un seul lien d’invitation par espace. Le coach (1440 px) crée et copie son lien ; une nouvelle élève l’ouvre sur
 * son téléphone (390 px), crée son compte avec son adresse et son mot de passe, accepte la politique de confidentialité et
 * arrive chez son coach ; le coach la voit arriver, lui publie une séance, elle la trouve. Rouvrir le lien ne crée pas de
 * doublon ; un lien en pause affiche un message clair.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const todayBrussels = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());

async function as(browser: Browser, name: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}
async function stranger(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE, locale: 'fr-BE', timezoneId: 'Europe/Paris', isMobile: true, hasTouch: true });
  return context.newPage();
}

test('le coach copie son lien ; une élève s’inscrit seule sur téléphone et trouve sa séance ; pas de doublon ; lien en pause', async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const email = `jade.${stamp}@demo.coachos.test`;
  const title = `Footing lien ${stamp}`;

  // 1. Le coach crée son lien sur la page Élèves et le copie.
  const coach = await as(browser, 'Marine Roy', DESKTOP);
  await coach.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await coach.goto(`/coach/${WS_A}/athletes`);
  // L’essentiel d’abord : le lien tient sur une ligne (« Lien d’invitation · actif » + « Copier »), le reste dans « ⋯ ».
  const card = coach.locator('section', { has: coach.getByRole('heading', { name: 'Lien d’invitation' }) });
  await card.getByRole('button', { name: 'Créer le lien' }).click();
  const field = coach.locator('#join-link');
  await expect(field).toHaveValue(/rejoindre/);
  const link = await field.inputValue();
  expect(link).toMatch(/\/rejoindre#token=[A-Za-z0-9_-]{40,}$/);
  await expect(card.getByText('· actif')).toBeVisible();
  await card.getByLabel('Plus d’options pour le lien').click();
  await expect(card.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=.*rejoindre/);
  await card.getByLabel('Plus d’options pour le lien').click();
  await card.getByRole('button', { name: 'Copier' }).click();
  await expect(card.getByRole('button', { name: 'Copié' })).toBeVisible();
  expect(await coach.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await card.screenshot({ path: test.info().outputPath('coach-lien-1440.png') });

  // 2. Jade ouvre le lien sur son téléphone, sans compte : elle voit son coach et crée son compte.
  const jade = await stranger(browser);
  await jade.goto(link);
  await expect(jade.getByRole('heading', { name: 'Rejoindre ton coach' })).toBeVisible();
  await expect(jade.getByRole('region', { name: 'Espace qui t’invite' })).toBeVisible();
  expect(new URL(jade.url()).hash).toBe(''); // le jeton quitte l’adresse affichée
  await jade.locator('#firstName').fill('Jade');
  await jade.locator('#lastName').fill('Lien');
  await jade.locator('#email').fill(email);
  await jade.locator('#password').fill('motdepasse-jade');
  // Sans la case de confidentialité, rien n’est créé.
  await jade.getByRole('button', { name: 'Créer mon compte et rejoindre' }).click();
  await expect(jade.getByText('Coche la case pour accepter la politique de confidentialité').first()).toBeVisible();
  await jade.getByText(/J’ai lu la/).click();
  await jade.screenshot({ path: test.info().outputPath('eleve-inscription-390.png'), fullPage: true });
  await jade.getByRole('button', { name: 'Créer mon compte et rejoindre' }).click();
  await jade.waitForURL(new RegExp(`/athlete/${WS_A}/setup\\?first=1`));

  // 3. Rouvrir le lien : « déjà dans l’espace », aucun doublon.
  await jade.goto(link);
  await expect(jade.getByText('Tu fais déjà partie de cet espace')).toBeVisible();
  await jade.getByRole('link', { name: 'Ouvrir mes séances' }).click();
  await jade.waitForURL(new RegExp(`/athlete/${WS_A}`));

  // 4. Le coach la voit arriver : Accueil, liste (une seule fiche, étiquetée), compteur du lien.
  await coach.goto(`/coach/${WS_A}/planning`);
  await expect(coach.getByRole('list', { name: 'Aujourd’hui' }).getByRole('link', { name: /cette semaine par ton lien d’invitation : .*Jade Lien/ })).toBeVisible();
  await coach.goto(`/coach/${WS_A}/athletes?q=Jade`);
  const rows = coach.locator('li', { has: coach.getByRole('link', { name: 'Jade Lien', exact: true }) });
  await expect(rows).toHaveCount(1);
  await expect(rows.getByText('Arrivé·e par ton lien')).toBeVisible();
  await expect(coach.getByText(/\d+ élèves? arrivés? par ce lien/)).toBeVisible();
  const href = await rows.getByRole('link', { name: 'Jade Lien', exact: true }).getAttribute('href');
  const aid = /\/athletes\/([0-9a-f-]{36})/.exec(href!)![1]!;

  // 5. Le coach lui prépare et publie une séance ; Jade la trouve sur son téléphone.
  await coach.goto(`/coach/${WS_A}/athletes/${aid}/workouts/new?date=${todayBrussels()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('running');
  await coach.locator('#duration').fill('40');
  await coach.locator('#instructions').fill('Footing tranquille, tu dois pouvoir parler.');
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  await coach.getByRole('button', { name: 'Publier pour Jade' }).click();
  await coach.waitForURL(/notice=published/);
  await jade.goto(`/athlete/${WS_A}`);
  await expect(jade.getByText(title).first()).toBeVisible();
  await jade.screenshot({ path: test.info().outputPath('eleve-seance-390.png') });

  // 6. Le coach met son lien en pause : une nouvelle personne lit un message clair, sans formulaire.
  await coach.goto(`/coach/${WS_A}/athletes`);
  await coach.getByLabel('Plus d’options pour le lien').click();
  await coach.getByRole('button', { name: 'Mettre en pause' }).click();
  await expect(coach.getByText('Lien en pause')).toBeVisible();
  const late = await stranger(browser);
  await late.goto(link);
  await expect(late.getByText('Ce lien ne marche plus')).toBeVisible();
  await expect(late.getByText(/mis ce lien en pause/)).toBeVisible();
  await expect(late.locator('#email')).toHaveCount(0);
  // Réactivé, le même lien remarche (laissé actif pour les autres parcours).
  await coach.getByLabel('Plus d’options pour le lien').click();
  await coach.getByRole('button', { name: 'Réactiver le lien' }).click();
  await expect(coach.getByText('Lien en pause')).toHaveCount(0);
  await late.goto(link);
  await expect(late.locator('#email')).toBeVisible();

  // Vus aussi : le coach sur téléphone (390 px) copie son lien, la page d’inscription sur ordinateur (1440 px).
  const coachPhone = await as(browser, 'Marine Roy', PHONE);
  await coachPhone.goto(`/coach/${WS_A}/athletes`);
  const phoneCard = coachPhone.locator('section', { has: coachPhone.getByRole('heading', { name: 'Lien d’invitation' }) });
  await expect(phoneCard.getByRole('button', { name: 'Copier' })).toBeVisible();
  expect(await phoneCard.locator('#join-link').inputValue()).toBe(link);
  await phoneCard.screenshot({ path: test.info().outputPath('coach-lien-390.png') });
  const desk = await (await browser.newContext({ viewport: DESKTOP, locale: 'fr-BE', timezoneId: 'Europe/Brussels' })).newPage();
  await desk.goto(link);
  await expect(desk.locator('#email')).toBeVisible();
  await desk.screenshot({ path: test.info().outputPath('eleve-inscription-1440.png') });
});
