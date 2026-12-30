import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-262 · Bilan plus complet, inspiré de Foulée et adapté à chaque sport. Léa, triathlète, remplit son bilan au téléphone
 * (390 px) : temps des 4 dernières semaines, repères récents (400 m, FTP, 10 km), week-end, fractionné, triathlon M daté,
 * investissement. Son coach (ordinateur puis téléphone) lit ces réponses, garde d’un geste les repères estimés, et la
 * méthode de l’IA de programme en tient compte (départ, objectif nommé, pas de test de départ). Photos si SHOTS est défini.
 */

const WS_B = '10000000-0000-4000-8000-00000000000b';
const LEA = '20000000-0000-4000-8000-000000000004';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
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
const iso = (d: Date) => d.toISOString().slice(0, 10);
function mondayIn(weeks: number): string {
  const d = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate(), 12));
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7) + weeks * 7);
  return iso(d);
}

test('bilan plus complet : triathlète, repères estimés gardés par le coach, méthode nourrie par le bilan', async ({ browser }) => {
  const start = mondayIn(2);
  const race = iso(new Date(Date.parse(`${start}T12:00:00Z`) + (15 * 7 + 6) * 86_400_000));

  // Élève, au téléphone : une question par écran.
  const lea = await as(browser, 'Léa Moreau', PHONE);
  await lea.goto(`/athlete/${WS_B}/setup?bilan=1`);
  const answer = (name: RegExp) => lea.getByRole('button', { name }).click();
  const next = () => lea.getByRole('button', { name: 'Suivant' }).click();
  await answer(/^Triathlon/);
  await next();
  await answer(/^Je pratique régulièrement/);
  await answer(/^3 à 5 ans/);
  await answer(/^4 ou 5 fois/);
  await expect(lea.getByRole('heading', { name: 'Ces 4 dernières semaines, combien de temps par semaine en tout ?' })).toBeVisible();
  await answer(/^4 à 6 h/);
  await answer(/^1 h à 1 h 30/);
  await answer(/^Intermédiaire/);

  // Repères du triathlon : 400 m, FTP, 10 km ; l’estimation s’affiche.
  await expect(lea.getByRole('heading', { name: 'As-tu un repère récent ?' })).toBeVisible();
  await lea.locator('#ref-swim').fill('7:30');
  await lea.locator('#ref-ftp').fill('210');
  await lea.getByRole('radio', { name: '10 km', exact: true }).check();
  await lea.locator('#ref-run-value').fill('47:00');
  await lea.getByRole('radio', { name: 'Moins de 3 mois' }).check();
  await expect(lea.getByText(/^Repère estimé : VMA ≈ 15 km\/h .* · FTP 210 W · CSS ≈ 1:59 \/100 m\./)).toBeVisible();
  expect(await overflow(lea)).toBe(0);
  await shot(lea, 'bilan-complet-repere-390');
  await next();

  await answer(/^6 à 10 h/);
  for (const d of ['Lun.', 'Mar.', 'Jeu.', 'Sam.', 'Dim.']) await lea.getByRole('checkbox', { name: d }).check();
  await next();
  await lea.getByRole('radio', { name: '2 à 3 h' }).check();
  await lea.getByRole('radio', { name: 'Ça me va' }).check();
  await next();
  await next(); // matériel
  await lea.getByRole('radio', { name: /^Un objectif précis et daté/ }).check();
  await lea.getByRole('radio', { name: 'Triathlon M (olympique)' }).check();
  await lea.locator('#bilan-goal-date').fill(race);
  await next();
  await expect(lea.getByRole('heading', { name: 'Quel investissement pour les semaines à venir ?' })).toBeVisible();
  await answer(/^Tranquille/);

  // Récapitulatif : les nouvelles réponses, puis l’envoi.
  await expect(lea.getByText('10 km en 47 min · FTP 210 W · 400 m en 7:30 (moins de 3 mois)')).toBeVisible();
  await expect(lea.getByText('Temps par semaine (4 dernières sem.)')).toBeVisible();
  await expect(lea.getByText(/2 à 3 h le week-end · fractionné : ça me va/)).toBeVisible();
  expect(await overflow(lea)).toBe(0);
  await shot(lea, 'bilan-complet-recap-390');
  await lea.getByRole('button', { name: 'Envoyer mon bilan à mon coach' }).click();
  await lea.waitForURL(/notice=bilan/);

  // Coach, sur ordinateur : le bilan, puis les repères estimés gardés d’un geste.
  const hugo = await as(browser, 'Hugo Petit', DESKTOP);
  await hugo.goto(`/coach/${WS_B}/athletes/${LEA}?onglet=bilan`);
  await expect(hugo.getByText('10 km en 47 min · FTP 210 W · 400 m en 7:30 (moins de 3 mois)')).toBeVisible();
  await expect(hugo.getByText('Tranquille · m’entraîner avec plaisir, sans pression.')).toBeVisible();
  await hugo.goto(`/coach/${WS_B}/athletes/${LEA}?onglet=progression#refs`);
  const estimate = hugo.getByRole('group', { name: 'Repères estimés d’après le bilan' });
  await expect(estimate).toContainText('VMA 15 km/h · FTP 210 W · CSS 1:59 /100 m');
  await hugo.getByRole('button', { name: 'Garder ces repères estimés' }).click();
  // Première compilation de la route des repères par le serveur de développement : délai plus large.
  await expect(hugo.getByLabel('VMA · course')).toHaveValue('15', { timeout: 60_000 });
  await expect(hugo.getByRole('table', { name: /Cibles par zone pour Léa/ })).toBeVisible();
  await expect(estimate).toHaveCount(0);
  await shot(hugo, 'bilan-complet-reperes-1440');

  // La méthode de l’IA de programme suit le bilan : départ déclaré, objectif nommé, repère connu.
  const prepare = async (p: Page) => {
    await p.goto(`/coach/${WS_B}/athletes/${LEA}/programme-ia`);
    await p.getByLabel(/Ta demande pour Léa/).fill('Prépare son triathlon M');
    await p.getByLabel('Semaines').fill('16');
    await p.getByLabel('Premier lundi').fill(start);
    await p.getByRole('button', { name: 'Préparer le programme' }).click();
    await expect(p.getByText(/^Semaine 1 ·/)).toBeVisible();
    await p.getByText('Méthode CoachOS : les repères de ce programme').click();
    await expect(p.getByText(/^Départ : 5 h 00 par semaine \(temps déclaré au bilan/)).toBeVisible();
    await expect(p.getByText(/^Visé : .+ pour l’objectif Triathlon M \(olympique\)/)).toBeVisible();
    await expect(p.getByText(/^Investissement tranquille/)).toBeVisible();
    await expect(p.getByText(/^Repère inconnu/)).toHaveCount(0);
    expect(await overflow(p)).toBe(0);
  };
  await prepare(hugo);
  await shot(hugo, 'bilan-complet-methode-1440');
  const phone = await as(browser, 'Hugo Petit', PHONE);
  await phone.goto(`/coach/${WS_B}/athletes/${LEA}?onglet=bilan`);
  await expect(phone.getByText('10 km en 47 min · FTP 210 W · 400 m en 7:30 (moins de 3 mois)')).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'bilan-complet-coach-390');
  await prepare(phone);

  // Élève sur ordinateur : son profil garde ses réponses du bilan après « Enregistrer mes informations ».
  const big = await as(browser, 'Léa Moreau', DESKTOP);
  await big.goto(`/athlete/${WS_B}/setup#infos`);
  await big.getByRole('button', { name: 'Enregistrer mes informations' }).click();
  await big.waitForURL(/notice=saved/);
  await hugo.goto(`/coach/${WS_B}/athletes/${LEA}?onglet=bilan`);
  await expect(hugo.getByText('10 km en 47 min · FTP 210 W · 400 m en 7:30 (moins de 3 mois)')).toBeVisible();
  expect(await overflow(big)).toBe(0);
});
