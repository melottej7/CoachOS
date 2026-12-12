import { expect, test, type Browser, type Page } from './contextes';
import { picker } from './exercices';

/**
 * Décision 2026-12-08-catalogue-hybride · Les ateliers de l’Hyrox, la gymnastique et l’haltérophilie du CrossFit et la
 * remise en forme au catalogue CoachOS, chacun avec sa fiche. Le coach trouve « Wall ball » (« hyrox ») ou « Devil
 * press » (« crossfit »), voit le standard et la fiche, l’ajoute ; « T2B » écrit en texte retrouve « Toes-to-bar ».
 * L’élève lit la fiche. Coach et élève à 1440 et 390 px. Un exercice par cas : chacun passe seul sur base neuve.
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

const CASES = [
  { coachVp: { width: 1440, height: 900 }, athleteVp: { width: 390, height: 844 }, ex: 'Wall ball', q: 'hyrox wall', standard: /cible : 3 m pour les hommes, 2,70 m pour les femmes/, mistake: 'Le ballon n’atteint pas la cible', variants: ['Plus facile', 'Plus difficile', 'Squat goblet', 'Thruster'] },
  { coachVp: { width: 390, height: 844 }, athleteVp: { width: 1440, height: 900 }, ex: 'Devil press', q: 'crossfit devil', standard: /Burpee les mains sur deux haltères|Fais un burpee/, mistake: 'Tu choisis trop lourd', variants: ['Plus facile', 'Burpees'] },
];

for (const { coachVp, athleteVp, ex, q, standard, mistake, variants } of CASES) {
  test(`catalogue Hyrox et CrossFit (${ex}) : coach à ${coachVp.width} px, élève à ${athleteVp.width} px`, async ({ browser }) => {
    const coach = await as(browser, 'Marine Roy', coachVp);
    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
    await coach.locator('#title').fill(`Hyrox e2e ${Date.now().toString(36)}`);
    await coach.locator('#sport').selectOption('hyrox');
    await coach.getByRole('button', { name: 'Exercice', exact: true }).click();
    const sheet = picker(coach);
    await sheet.getByRole('radio', { name: 'Tous' }).click();
    await sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' }).fill(q);
    const catalog = sheet.getByRole('region', { name: 'Catalogue CoachOS' });
    await catalog.getByRole('button', { name: `Aperçu : ${ex}` }).click();
    await expect(catalog.getByText(standard).first()).toBeVisible();
    await expect(catalog.getByText(mistake)).toBeVisible();
    expect(await overflow(coach)).toBe(0);
    await shot(coach, `catalogue-hybride-selecteur-${coachVp.width}`);
    await catalog.getByRole('button', { name: new RegExp(ex) }).first().click();
    await sheet.getByRole('button', { name: 'Ajouter 1 exercice' }).click();
    await expect(sheet).toBeHidden();
    await expect(coach.getByRole('group', { name: 'Bloc 1' }).getByLabel('Exercice')).toHaveValue(ex);

    // Écrit avec le vocabulaire de la box : « T2B » devient « Toes-to-bar ».
    await coach.getByText('Écrire la séance en texte').click();
    await coach.getByLabel('Ta séance en texte').fill('3×10 T2B');
    await coach.getByRole('button', { name: /Ajouter ces blocs|Créer ces blocs/ }).click();
    const shelf = coach.getByRole('button', { name: 'Le ranger' });
    if (await shelf.isVisible()) await shelf.click();
    await expect(coach.getByRole('group', { name: 'Bloc 2' })).toContainText('Toes-to-bar');
    await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
    const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
    await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
    await coach.waitForURL(/notice=published/);

    const p = await as(browser, 'Camille Laurent', athleteVp);
    await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
    await p.getByText(`Comment faire · ${ex}`).click();
    for (const t of ['Le mouvement', 'Tu dois le sentir', 'Erreurs fréquentes', ...variants]) {
      await expect(p.getByText(t, { exact: true }).first(), t).toBeVisible();
    }
    expect(await overflow(p)).toBe(0);
    await shot(p, `catalogue-hybride-fiche-${athleteVp.width}`);
  });
}
