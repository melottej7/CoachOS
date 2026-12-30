import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-261 · Méthode CoachOS pour l’IA de programme (simulée). L’élève donne son bilan et un semi daté (téléphone, 390 px) ;
 * le coach prépare 12 semaines avec l’IA, au téléphone puis sur ordinateur : chaque semaine porte sa phase et le volume
 * visé par la méthode, un test est placé en semaine 1 (VMA inconnue), la dernière semaine est celle de l’objectif.
 * Le programme est enregistré puis publié ; l’élève retrouve son test dans son calendrier (téléphone et ordinateur).
 * Le programme commence dans 15 semaines pour ne pas encombrer les semaines des autres parcours. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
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

test('méthode CoachOS : phases, volume visé et test, puis publié et vu par l’élève', async ({ browser }) => {
  const start = mondayIn(15);
  const race = iso(new Date(Date.parse(`${start}T12:00:00Z`) + (11 * 7 + 6) * 86_400_000));

  // Élève, au téléphone : bilan de base par l’API, objectif daté dans son formulaire.
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.goto(`/athlete/${WS_A}/setup#infos`);
  const put = await camille.evaluate(async ({ wid }) => (await fetch(`/api/v1/workspaces/${wid}/athlete-profile`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', weeklyHours: '2to4', practiceStatus: 'regular', longestRecent: '45to60', availableDays: [2, 4, 7] }),
  })).status, { wid: WS_A });
  expect(put).toBeLessThan(300);
  await camille.reload();
  await camille.getByRole('radio', { name: /^Un objectif précis et daté/ }).check();
  await camille.getByRole('radio', { name: 'Semi-marathon', exact: true }).check();
  await camille.locator('#goal-date').fill(race);
  await camille.getByRole('button', { name: 'Enregistrer mes informations' }).click();
  await camille.waitForURL(/notice=saved/);

  // Coach, au téléphone : 12 semaines préparées selon la méthode.
  const prepare = async (p: Page) => {
    await p.goto(`/coach/${WS_A}/athletes/${CAMILLE}/programme-ia`);
    await p.getByLabel(/Ta demande pour Camille/).fill('Prépare son semi-marathon, 3 séances par semaine');
    await p.getByLabel('Semaines').fill('12');
    await p.getByLabel('Premier lundi').fill(start);
    await p.getByRole('button', { name: 'Préparer le programme' }).click();
    await expect(p.getByText(/^Semaine 1 ·/)).toBeVisible();
    await expect(p.getByText(/^Tremplin · visé .+ · Test 6 minutes \(VMA\) ou test 5 km$/)).toBeVisible();
    await expect(p.getByText(/^Semaine allégée · visé/).first()).toBeVisible();
    await expect(p.getByText(/^Spécifique · visé/).first()).toBeVisible();
    await expect(p.getByText(/^Affûtage · visé/)).toBeVisible();
    await expect(p.getByText(/^Semaine de l’objectif · visé/)).toBeVisible();
    await expect(p.getByLabel('Séances de la semaine 1').getByText('Test 6 minutes')).toBeVisible();
    await p.getByText('Méthode CoachOS : les repères de ce programme').click();
    await expect(p.getByText(/^Repère inconnu : test en semaine 1/)).toBeVisible();
    // La hausse dépend du niveau confirmé par le coach (un autre parcours peut l’avoir confirmé « avancé »).
    await expect(p.getByText(/^Visé : .+ pour 21,1 km\. (\+15 % par semaine au plus|Passif solide)/)).toBeVisible();
    await expect(p.getByText(/^Méthode · hausse de volume trop forte/)).toHaveCount(0);
    expect(await overflow(p)).toBe(0);
  };
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await prepare(phone);
  await shot(phone, 'methode-programme-390');

  // Coach, sur ordinateur : même programme, puis enregistré et publié.
  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await prepare(desk);
  await shot(desk, 'methode-programme-1440');
  const save = desk.getByRole('button', { name: /Enregistrer en brouillon \(\d+ séances\)/ });
  const n = Number((await save.textContent())!.match(/\((\d+) séances\)/)![1]);
  await save.click();
  await expect(desk.getByText(`${n} séances enregistrées en brouillon`)).toBeVisible();
  await desk.getByRole('button', { name: `Publier les ${n} séances` }).click();
  await expect(desk.getByText(`${n} séances publiées : Camille les voit`)).toBeVisible();

  // Élève, au téléphone puis sur ordinateur : le test de la première semaine est dans son calendrier.
  await camille.goto(`/athlete/${WS_A}/schedule?week=${start}`);
  await expect(camille.getByText('Test 6 minutes').first()).toBeVisible();
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'methode-programme-eleve-390');
  const big = await as(browser, 'Camille Laurent', { width: 1440, height: 900 });
  await big.goto(`/athlete/${WS_A}/schedule?week=${start}`);
  await expect(big.getByText('Test 6 minutes').first()).toBeVisible();
  expect(await overflow(big)).toBe(0);
  await shot(big, 'methode-programme-eleve-1440');
});
