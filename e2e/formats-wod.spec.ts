import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-formats-wod · AMRAP, EMOM, For time et Tabata : le coach les ajoute d’un geste ou les écrit en
 * texte ; l’élève suit un seul écran avec le bon chrono, compte ses tours, garde son score, que son retour reprend et
 * que le coach lit. Coach et élève à 1440 et 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const NOAH = '20000000-0000-4000-8000-000000000002';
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

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`le coach ajoute un WOD et change son format à ${viewport.width} px`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/athletes/${NOAH}/workouts/new`);
    await p.locator('#sport').selectOption('crossfit');
    await p.getByText('WOD', { exact: true }).click();
    await p.getByRole('button', { name: /^AMRAP/ }).click();
    const block = p.getByRole('group', { name: 'Répétition 1' });
    await expect(block.getByLabel('Format du bloc 1')).toHaveValue('amrap');
    await expect(block.getByLabel('Durée de l’AMRAP du bloc 1, en minutes')).toHaveValue('12');
    // Passer en For time : des tours et une limite facultative.
    await block.getByLabel('Format du bloc 1').selectOption('fortime');
    await expect(block.getByLabel('Nombre de tours du For time du bloc 1')).toHaveValue('3');
    await block.getByLabel(/Temps limite du For time du bloc 1/).fill('15');
    expect(await overflow(p)).toBe(0);
    await shot(p, `wod-constructeur-${viewport.width}`);
    // Réduit, le bloc se résume comme l’élève le lira.
    await p.getByRole('button', { name: 'Réduire le bloc 1' }).click();
    await expect(p.getByRole('group', { name: 'Bloc 1' }).getByText('For time, 3 tours, limite 15 min')).toBeVisible();
  });
}

test('AMRAP de bout en bout : chrono, tours comptés, score dans le retour, lu par le coach', async ({ browser }) => {
  test.setTimeout(240_000);
  const title = `AMRAP e2e ${Date.now().toString(36)}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${todayBrussels()}`);
  await coach.locator('#title').fill(title);
  await coach.locator('#sport').selectOption('crossfit');
  await coach.getByText('Écrire la séance en texte').click();
  await coach.getByLabel('Ta séance en texte').fill("8' effort 3/10 + AMRAP 12'(10 wall ball 9kg + 15 burpees)");
  await coach.getByRole('button', { name: 'Créer ces blocs' }).click();
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // L’élève lit le WOD d’un coup d’œil, à l’ordinateur comme au téléphone.
  const wide = await as(browser, 'Camille Laurent', { width: 1440, height: 900 });
  await wide.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(wide.getByText('AMRAP 12 min').first()).toBeVisible();
  await expect(wide.getByText('10 Wall ball · 9 kg / 15 Burpees').first()).toBeVisible();
  expect(await overflow(wide)).toBe(0);
  await shot(wide, 'wod-seance-eleve-1440');

  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.clock.install();
  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/suivre`);
  // Échauffement, puis l’écran du WOD.
  await camille.getByRole('button', { name: 'C’est parti' }).click();
  await camille.getByRole('button', { name: /Suivant|Fait, suivant/ }).first().click();
  await expect(camille.getByRole('heading', { name: 'AMRAP 12 min' })).toBeVisible();
  await expect(camille.getByRole('list', { name: 'Mouvements' })).toContainText('15 Burpees');
  await camille.getByRole('button', { name: 'C’est parti' }).click();
  await expect(camille.getByText('Mets-toi en place')).toBeVisible();
  await camille.clock.runFor(11_000);
  await expect(camille.getByRole('timer')).toHaveText(/^1[12]:[0-5]\d$/);
  for (let k = 0; k < 3; k++) await camille.getByRole('button', { name: 'Tour fini' }).click();
  await expect(camille.getByText('Tours faits')).toBeVisible();
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'wod-chrono-390');
  // Le temps file d’un coup jusqu’à la fin des 12 minutes.
  await camille.clock.fastForward(12 * 60_000);
  await camille.clock.runFor(1_500);

  // Fin du temps : le score en grand, corrigeable, gardé pour le retour.
  await expect(camille.getByRole('heading', { name: 'Bravo !' })).toBeVisible();
  await expect(camille.getByRole('spinbutton').first()).toHaveValue('3');
  await camille.getByRole('spinbutton').nth(1).fill('7');
  await shot(camille, 'wod-score-390');
  await camille.getByRole('button', { name: 'Garder ce score' }).click();
  await expect(camille.getByRole('heading', { name: 'Séance terminée, bravo !' })).toBeVisible();

  await camille.goto(`/athlete/${WS_A}/workouts/${sid}/feedback`);
  await camille.locator('#state-completed').check();
  await expect(camille.locator('#wod-rounds')).toHaveValue('3');
  await expect(camille.locator('#wod-reps')).toHaveValue('7');
  await camille.getByRole('checkbox', { name: /^Adapté/ }).check();
  expect(await overflow(camille)).toBe(0);
  await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
  await camille.waitForURL(/notice=sent/);
  await expect(camille.getByText('3 tours + 7 répétitions · adapté')).toBeVisible();

  await coach.goto(`/coach/${WS_A}/review`);
  await coach.getByRole('list', { name: 'Retours à traiter' }).getByRole('link').filter({ hasText: title }).click();
  await expect(coach.getByText('3 tours + 7 répétitions · adapté')).toBeVisible();
  await expect(coach.getByText('Score · AMRAP 12 min')).toBeVisible();
  await shot(coach, 'wod-retour-coach-1440');
});
