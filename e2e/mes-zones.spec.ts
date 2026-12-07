import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-263 · « Mes zones » et tests validés par le coach. Léa (téléphone) voit ses zones et, sans repère, le test qui le
 * donne ; elle fait un test de 20 minutes à vélo et note sa puissance ; son coach (ordinateur) la valide d’un clic ; la FTP,
 * « mesurée par un test », traduit ses zones en watts (téléphone et ordinateur). Un coach d’un autre espace ne peut rien
 * fixer. Photos si SHOTS est défini.
 */

const WS_B = '10000000-0000-4000-8000-00000000000b';
const LEA = '20000000-0000-4000-8000-000000000004';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const todayBrussels = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
const putRefs = (p: Page, wid: string, body: object) => p.request.put(`/api/v1/workspaces/${wid}/athletes/${LEA}/references`, {
  headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN }, data: body,
});

test('mes zones : sans repère le test, puis un test de 20 minutes validé d’un clic traduit les zones en watts', async ({ browser }) => {
  const hugo = await as(browser, 'Hugo Petit', DESKTOP);
  // Départ connu : aucun repère.
  expect((await putRefs(hugo, WS_B, { vmaKmh: null, ftpW: null, cssSecPer100: null })).status()).toBeLessThan(300);

  // Élève, au téléphone : sans repère, le test qui le donne.
  const lea = await as(browser, 'Léa Moreau', PHONE);
  await lea.goto(`/athlete/${WS_B}/progress`);
  await lea.getByRole('link', { name: 'Voir mes zones' }).click();
  await lea.waitForURL(/\/zones$/);
  await expect(lea.getByRole('heading', { level: 1, name: 'Mes zones' })).toBeVisible();
  await expect(lea.getByText(/^5 zones, /)).toBeVisible();
  // D-280 : sans VMA fixée, une VMA déduite (chrono du bilan, résultat, sorties) s’affiche « estimée ». Dans la suite
  // complète, `bilan-complet` passe avant et donne à Léa un chrono : l’un ou l’autre est juste selon l’ordre des parcours.
  const vma = lea.getByRole('heading', { level: 2, name: /^(Pas encore de VMA|VMA estimée .+)$/ });
  await expect(vma).toBeVisible();
  if ((await vma.textContent())?.startsWith('Pas encore')) await expect(lea.getByRole('heading', { name: 'Test de 6 minutes (VMA)' })).toBeVisible();
  else await expect(lea.getByText(/Ton coach la confirmera ou te proposera un test\.$/)).toBeVisible();
  expect(await overflow(lea)).toBe(0);
  await shot(lea, 'mes-zones-sans-repere-390');

  // Coach : une séance de test de 20 minutes à vélo, aujourd’hui, publiée.
  await hugo.goto(`/coach/${WS_B}/athletes/${LEA}/workouts/new?date=${todayBrussels()}`);
  await hugo.locator('#title').fill('Test 20 minutes (FTP)');
  await hugo.locator('#sport').selectOption('cycling');
  await hugo.locator('#duration').fill('55');
  await hugo.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await hugo.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(hugo.url())![1]!;
  await hugo.getByRole('button', { name: 'Publier pour Léa' }).click();
  await hugo.waitForURL(/notice=published/);

  // Élève : le retour demande la puissance moyenne des 20 minutes.
  await lea.goto(`/athlete/${WS_B}/workouts/${sid}/feedback`);
  await lea.locator('#state-completed').check();
  await expect(lea.getByLabel('Ta puissance moyenne sur 20 minutes (W)')).toBeVisible();
  await lea.locator('#test-watts').fill('240');
  expect(await overflow(lea)).toBe(0);
  await shot(lea, 'mes-zones-retour-test-390');
  await lea.getByRole('button', { name: 'Envoyer le retour' }).click();
  await lea.waitForURL(/notice=sent/);

  // Coach, sur ordinateur : le résultat du test, et la FTP mise d’un clic.
  await hugo.goto(`/coach/${WS_B}/review`);
  await hugo.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: 'Test 20 minutes (FTP)' }).first().click();
  const card = hugo.getByRole('region', { name: 'Résultat du test' });
  await expect(card).toContainText('240 W de moyenne sur 20 minutes · FTP estimée 228 W (aucune FTP renseignée)');
  await expect(card).toContainText('La FTP vaut 95 % de la puissance tenue sur ces 20 minutes.');
  await card.getByRole('button', { name: 'Mettre la FTP à 228 W' }).click();
  await expect(card.getByRole('button', { name: 'FTP mise à 228 W' })).toBeVisible({ timeout: 60_000 });
  await shot(hugo, 'mes-zones-test-valide-1440');

  // Coach, au téléphone : le repère et son origine dans le dossier.
  const phone = await as(browser, 'Hugo Petit', PHONE);
  await phone.goto(`/coach/${WS_B}/athletes/${LEA}?onglet=progression`);
  await expect(phone.getByLabel('FTP · vélo')).toHaveValue('228');
  await expect(phone.getByText(/^FTP mesurée par un test le /)).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'mes-zones-reperes-coach-390');

  // Élève : ses zones de vélo en watts, au téléphone puis sur ordinateur.
  await lea.goto(`/athlete/${WS_B}/zones`);
  await expect(lea.getByRole('heading', { name: 'FTP 228 W' })).toBeVisible();
  await expect(lea.getByText(/^Mesurée par un test le /)).toBeVisible();
  const bike = lea.getByRole('list', { name: 'Tes zones · Vélo' });
  await expect(bike.getByRole('listitem')).toHaveCount(5);
  await expect(bike.getByRole('listitem').first()).toContainText('105 à 170 W');
  expect(await overflow(lea)).toBe(0);
  await shot(lea, 'mes-zones-ftp-390');
  const big = await as(browser, 'Léa Moreau', DESKTOP);
  await big.goto(`/athlete/${WS_B}/zones`);
  await expect(big.getByRole('list', { name: 'Tes zones · Vélo' }).getByRole('listitem').first()).toContainText('105 à 170 W');
  expect(await overflow(big)).toBe(0);
  await shot(big, 'mes-zones-ftp-1440');

  // Droits : un coach d’un autre espace ne fixe rien ; un coach n’a pas de page « Mes zones ».
  const marine = await as(browser, 'Marine Roy', DESKTOP);
  expect((await putRefs(marine, WS_B, { vmaKmh: 19, origin: 'test' })).status()).toBeGreaterThanOrEqual(400);
  const r = await hugo.goto(`/athlete/${WS_B}/zones`);
  expect(r?.status()).toBe(404);
});
