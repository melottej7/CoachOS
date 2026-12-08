import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-218 · Retours du fondateur sur l’Accueil du coach : « Ajouter un élève » à portée de main (le lien d’invitation prêt
 * à copier), « À faire » en lignes courtes comme des notifications (un toucher pour le détail), « Demander à CoachOS » replié.
 * Coach à 1440 et 390 px. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`accueil du coach à ${viewport.width} px : ajouter un élève, « À faire » court, IA à la demande`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/planning`);

    // D-271 : le brief en tuiles (un chiffre, deux mots, un lien), sans phrase à lire ; les gestes rapides sous « Ajouter ».
    const brief = p.getByRole('list', { name: 'Aujourd’hui' });
    await expect(brief.getByRole('link').first()).toBeVisible();
    await expect(p.getByText(/Aujourd’hui, tu as/)).toHaveCount(0);
    const quick = p.getByRole('group', { name: 'Ajouter' });
    for (const name of ['Ajouter un élève', 'Nouvelle séance', 'Tâche', 'Rendez-vous']) await expect(quick.getByRole('button', { name, exact: true })).toBeVisible();
    if (viewport.width < 760) {
      // Au téléphone : une seule rangée de tuiles égales.
      const boxes = await Promise.all((await quick.getByRole('button').all()).map((b) => b.boundingBox()));
      expect(new Set(boxes.map((b) => Math.round(b!.y))).size).toBe(1);
      expect(Math.max(...boxes.map((b) => b!.width)) - Math.min(...boxes.map((b) => b!.width))).toBeLessThan(2);
    }

    // L’IA ne prend pas de place tant qu’on ne l’ouvre pas.
    await expect(p.getByLabel('Demander à CoachOS')).toHaveCount(0);
    await expect(p.getByRole('button', { name: 'Demander à CoachOS' })).toBeVisible();

    // « À faire » : des lignes courtes ; D-254 : toucher ouvre la tâche, « Plus tard » à droite, sans dépliage.
    // Décision 2026-12-08-accueil-file-unique : l’effectif de la semaine en une ligne (sans souci, à regarder).
    await expect(p.getByTestId('effectif-semaine')).toContainText(/Cette semaine : \d+ élèves? sans souci/);
    // Décision 2026-12-08-accueil-file-unique : la file s’appelle « À décider » et commence par les relances.
    const todo = p.getByRole('region', { name: 'À décider' }).or(p.locator('section[aria-labelledby="todo-title"]'));
    const first = todo.getByRole('listitem').filter({ has: p.getByLabel(/^Plus tard : /) }).first();
    await expect(first.getByRole('link').first()).toBeVisible();
    await expect(first.getByLabel(/^Plus tard : /)).toBeVisible();
    const height = (await first.boundingBox())!.height;
    expect(height).toBeLessThan(110); // D-254 : au téléphone, le titre tient sur deux lignes
    expect(await overflow(p)).toBe(0);
    await shot(p, `accueil-compact-${viewport.width}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/accueil-page-${viewport.width}.png`, fullPage: true });

    // « Ajouter un élève » : le lien d’invitation prêt à copier, et les autres façons d’ajouter.
    await p.getByRole('button', { name: 'Ajouter un élève' }).click();
    await expect(p.getByRole('heading', { name: 'Ton lien d’invitation' })).toBeVisible();
    await expect(p.getByRole('link', { name: 'Remplir sa fiche moi-même' })).toHaveAttribute('href', `/coach/${WS_A}/athletes/new`);
    // Sans rien créer ici (le parcours « lien-espace » s’en charge) : le lien est là, ou le bouton pour le créer.
    await expect(p.getByLabel('Lien d’invitation de ton espace').or(p.getByRole('button', { name: 'Créer mon lien d’invitation' }))).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `accueil-ajouter-eleve-${viewport.width}`);

    // Un seul panneau à la fois : l’IA remplace le lien.
    await p.getByRole('button', { name: 'Demander à CoachOS' }).click();
    await expect(p.getByRole('heading', { name: 'Ton lien d’invitation' })).toHaveCount(0);
    await expect(p.getByLabel('Demander à CoachOS')).toBeFocused();
    await p.getByRole('button', { name: 'Fermer' }).click();
    await expect(p.getByLabel('Demander à CoachOS')).toHaveCount(0);
  });
}
