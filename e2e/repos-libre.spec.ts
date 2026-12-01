import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-210 · Retours du fondateur : le nom d’un exercice ne porte ni répétitions ni kilos (ils vont dans leurs champs) ;
 * sans repos prévu entre les séries, l’app propose quand même de récupérer et l’élève repart quand il veut ;
 * un bip 5 s avant la fin d’une récupération. Coach à 1440 px, élève à 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const todayBrussels = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
/** Les vibrations du bip « remets-toi en place » (deux bips plus graves que le 3-2-1). */
const warns = (p: Page) => p.evaluate(() => (window as unknown as { __buzz: string[] }).__buzz.filter((x) => x === '[90,70,90]').length);

test('nom sans dose dans l’éditeur ; repos libre entre les séries ; bip 5 s avant la fin du repos', async ({ browser }) => {
  const title = `Repos libre e2e ${Date.now().toString(36)}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${todayBrussels()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('strength');
  // Écrit comme on l’écrit à la salle : le nom d’abord, la dose ensuite.
  await coach.getByText('Écrire la séance en texte').click();
  await coach.getByLabel('Ta séance en texte').fill("Presse à cuisses 3x10 60kg + Développé couché 2 x 8 @ 40kg R1'30");
  // L’aperçu lit le nom seul, la dose à part.
  await expect(coach.getByText('3 × (Presse à cuisses · 10 répétitions · 60 kg)')).toBeVisible();
  await coach.getByRole('button', { name: 'Créer ces blocs' }).click();
  // Audit d’usage (T4) : une séance écrite d’un coup arrive repliée ; on déplie pour ajuster.
  await coach.getByRole('button', { name: 'Tout déplier' }).click();
  const first = coach.getByRole('group', { name: 'Bloc 1' });
  const second = coach.getByRole('group', { name: 'Bloc 2' });
  await expect(first.getByLabel('Exercice')).toHaveValue('Presse à cuisses');
  await expect(second.getByLabel('Exercice')).toHaveValue('Développé couché');
  await expect(second.getByLabel('Charge en kg')).toHaveValue('40');
  // Tapé dans le nom, la dose part dans ses champs en quittant le champ.
  await first.getByLabel('Exercice').fill('Leg curl 3x12 25kg');
  await first.getByLabel('Exercice').blur();
  await expect(first.getByLabel('Exercice')).toHaveValue('Leg curl');
  await expect(first.getByRole('spinbutton', { name: 'Séries', exact: true })).toHaveValue('3');
  await expect(first.getByLabel('Nombre de répétitions')).toHaveValue('12');
  await expect(first.getByLabel('Charge en kg')).toHaveValue('25');
  expect(await overflow(coach)).toBe(0);
  if (process.env.SHOTS) await first.screenshot({ path: `${process.env.SHOTS}/nom-sans-dose-1440.png` });
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.addInitScript(() => {
    const w = window as unknown as { __buzz: string[]; __said: string[] };
    w.__buzz = [];
    w.__said = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p: VibratePattern) => { w.__buzz.push(JSON.stringify(p)); return true; } });
    if (window.speechSynthesis) window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) w.__said.push(u.text); };
  });
  await camille.clock.install();
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/suivre`);
  await camille.getByRole('button', { name: 'C’est parti' }).click();
  await expect(camille.getByText('Série 1 sur 3', { exact: true })).toBeVisible();
  await expect(camille.getByText(/^Ensuite : repos, puis Leg curl/)).toBeVisible();
  await camille.getByRole('button', { name: 'Fait, suivant' }).click();

  // Le coach n’a pas mis de repos : il est proposé quand même, le temps défile, l’élève repart quand il veut.
  await expect(camille.getByRole('heading', { name: 'Repos', exact: true })).toBeVisible();
  await expect(camille.getByText('Pas de repos fixé : repars quand tu es prêt·e.')).toBeVisible();
  await expect(camille.getByText('À suivre')).toBeVisible();
  await camille.clock.runFor(12_000);
  await expect(camille.getByRole('timer')).toHaveText(/^0:1[1-3]$/);
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'repos-libre-390');
  await camille.getByRole('button', { name: 'C’est reparti' }).click();
  await expect(camille.getByText('Série 2 sur 3', { exact: true })).toBeVisible();

  // « Me prévenir dans 1 min » : bip 5 s avant la fin, 3-2-1, puis la série suivante s’affiche seule.
  await camille.getByRole('button', { name: 'Fait, suivant' }).click();
  await camille.getByRole('button', { name: '1 min', exact: true }).click();
  await expect(camille.getByRole('button', { name: '1 min', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await camille.clock.runFor(54_000);
  expect(await warns(camille)).toBe(0);
  await camille.clock.runFor(1_500);
  expect(await warns(camille)).toBe(1);
  await camille.clock.runFor(6_000);
  await expect(camille.getByText('Série 3 sur 3', { exact: true })).toBeVisible();

  // Entre deux exercices, l’écran « prêt·e ? » suffit : pas de repos libre en plus.
  await camille.getByRole('button', { name: 'Fait, suivant' }).click();
  await expect(camille.getByRole('heading', { name: 'Repos', exact: true })).toHaveCount(0);
  await camille.getByRole('button', { name: 'C’est parti' }).click();
  await expect(camille.getByText('Série 1 sur 2', { exact: true })).toBeVisible();

  // Récupération prévue par le coach (1 min 30) : le même bip 5 s avant la fin.
  await camille.getByRole('button', { name: 'Fait, suivant' }).click();
  await expect(camille.getByRole('button', { name: 'Passer le repos' })).toBeVisible();
  await camille.clock.runFor(84_000);
  expect(await warns(camille)).toBe(1);
  await camille.clock.runFor(1_500);
  expect(await warns(camille)).toBe(2);
  expect(await camille.evaluate(() => (window as unknown as { __said: string[] }).__said)).toContain('Prépare-toi.');
});
