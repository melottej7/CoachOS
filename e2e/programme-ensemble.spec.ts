import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décisions 2026-12-30-programme-vue-ensemble et 2026-12-30-supprimer-un-eleve · Le coach importe un programme de douze
 * semaines chez une fiche créée pour ce parcours, dézoome de la semaine à tout le programme, puis avance de cran en cran
 * jusqu’au déroulé d’une séance ; à la fin, « ⋯ » du dossier retire puis supprime la fiche, qui ne reste pas aux autres
 * parcours. Vu à 1440 et 390 px. Photos si SHOTS est défini.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const shot = async (p: Page, name: string, fullPage = false) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const VOLUMES = [40, 45, 50, 35, 50, 55, 60, 40, 60, 65, 45, 30];
const PROGRAMME = VOLUMES.map((m, i) => [
  `Semaine ${i + 1}`,
  `Mardi : Footing ${m}' Z2`,
  `Jeudi : 15' Z1 + ${m > 40 ? 5 : 3}×(3' Z5 + R1'30) + 10' Z1`,
  `Dimanche : 20' Z2 + ${m}' Z3 + 10' Z1`,
].join('\n')).join('\n\n');

async function coachOf(browser: Browser, width: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: /Marine Roy/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('tout le programme d’un élève, du plus loin au plus près, puis la fiche supprimée depuis « ⋯ »', async ({ browser }) => {
  test.setTimeout(180_000);
  const p = await coachOf(browser, 1440);
  await p.goto(`/coach/${WS_A}/athletes/new`);
  await p.getByLabel('Nom de l’élève').fill('Zoé Ensemble');
  await p.getByRole('button', { name: 'Créer la fiche' }).click();
  await p.waitForURL(/\/athletes\/[0-9a-f-]{36}/);
  const dossier = new URL(p.url()).pathname;
  const aid = dossier.split('/').at(-1)!;

  // Sans séance : la page le dit et mène à la création.
  await p.goto(`${dossier}/ensemble`);
  await expect(p.getByText('Aucun programme en cours')).toBeVisible();
  await expect(p.getByRole('link', { name: 'Créer son programme' })).toBeVisible();

  await p.goto(`/coach/${WS_A}/library/import?mode=programme&eleve=${aid}`);
  await p.locator('#pimp-text').fill(PROGRAMME);
  await p.getByLabel('Sa première semaine commence').selectOption({ index: 1 });
  await p.getByRole('button', { name: 'Ajouter 36 brouillons chez Zoé' }).click();
  await expect(p.getByText('36 brouillons ajoutés chez Zoé')).toBeVisible();

  // Du calendrier à tout le programme.
  await p.goto(`/coach/${WS_A}/calendar?athlete=${aid}`);
  await shot(p, 'ensemble-calendrier-1440');
  expect(await overflow(p)).toBe(0);
  await p.getByRole('navigation', { name: 'Vue du calendrier' }).getByRole('link', { name: 'Programme' }).click();
  await expect(p.getByRole('heading', { level: 1, name: 'Programme de Zoé' })).toBeVisible();
  await expect(p.getByText(/^12 semaines · 36 séances · /)).toBeVisible();
  await expect(p.getByText('36 séances en brouillon : Zoé ne les voit pas encore')).toBeVisible();
  const weeks = p.getByTestId('programme-semaine');
  await expect(weeks).toHaveCount(12);
  await expect(weeks.nth(3)).toContainText('Allégée');
  await expect(weeks.nth(0)).toContainText(/Endurance \d+ % · Spécifique \d+ % · Intense \d+ %/);
  await expect(p.getByTestId('programme-seance').first()).toBeHidden();
  await shot(p, 'ensemble-semaines-1440', true);

  // Une barre du graphique ouvre sa semaine.
  await p.getByRole('figure', { name: /Volume prévu par semaine/ }).getByRole('link').nth(5).click();
  await expect(weeks.nth(5).getByTestId('programme-seance')).toHaveCount(3);
  await expect(weeks.nth(5).getByTestId('programme-seance').first()).toBeVisible();
  await expect(weeks.nth(4).getByTestId('programme-seance').first()).toBeHidden();
  await expect(weeks.nth(5)).toBeInViewport();

  // Cran par cran : toutes les séances, puis tout le déroulé ; l’adresse garde le cran.
  const crans = p.getByRole('navigation', { name: 'Niveau de détail' });
  await crans.getByRole('link', { name: 'Séances' }).click();
  await p.waitForURL(/detail=seances/);
  await expect(weeks.nth(11).getByTestId('programme-seance').first()).toBeVisible();
  await expect(p.getByRole('link', { name: 'Ouvrir la séance' }).first()).toBeHidden();
  await weeks.nth(0).getByTestId('programme-seance').nth(1).locator('summary').click();
  await expect(weeks.nth(0).getByText(/3 × \(.*3 min.*Z5/)).toBeVisible();
  await weeks.nth(0).scrollIntoViewIfNeeded();
  await shot(p, 'ensemble-seances-1440');
  await crans.getByRole('link', { name: 'Tout le détail' }).click();
  await p.waitForURL(/detail=tout/);
  await expect(p.getByRole('link', { name: 'Ouvrir la séance' })).toHaveCount(36);
  await expect(p.getByRole('link', { name: 'Ouvrir la séance' }).last()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await p.getByRole('link', { name: 'Ouvrir la séance' }).first().click();
  await p.waitForURL(/\/workouts\/[0-9a-f-]{36}$/);

  // Au téléphone.
  const phone = await coachOf(browser, 390);
  await phone.goto(`/coach/${WS_A}/calendar?athlete=${aid}`);
  await shot(phone, 'ensemble-calendrier-390');
  expect(await overflow(phone)).toBe(0);
  await phone.goto(dossier);
  await shot(phone, 'ensemble-dossier-390');
  await phone.getByRole('link', { name: 'Voir tout son programme' }).click();
  await phone.waitForURL(/\/ensemble$/);
  await expect(phone.getByTestId('programme-semaine')).toHaveCount(12);
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'ensemble-semaines-390');
  await phone.getByTestId('programme-semaine').first().locator('summary').first().click();
  await phone.getByTestId('programme-seance').nth(1).locator('summary').click();
  await phone.getByTestId('programme-semaine').first().scrollIntoViewIfNeeded();
  await shot(phone, 'ensemble-seance-390');
  expect(await overflow(phone)).toBe(0);

  // « ⋯ » au téléphone : retirer, puis annuler.
  await phone.goto(dossier);
  await phone.getByLabel('Retirer ou supprimer Zoé').filter({ visible: true }).click();
  await phone.getByRole('button', { name: 'Retirer de ma liste', exact: true }).click();
  await expect(phone.getByText('Zoé Ensemble retiré·e de ta liste')).toBeVisible();
  await phone.getByRole('button', { name: 'Annuler' }).click();
  await phone.waitForURL((u) => u.pathname === dossier);

  // « ⋯ » à l’ordinateur : supprimer demande d’écrire le prénom.
  await p.goto(dossier);
  await p.getByLabel('Retirer ou supprimer Zoé').filter({ visible: true }).click();
  await shot(p, 'supprimer-menu-1440');
  await p.getByRole('button', { name: 'Supprimer définitivement…' }).click();
  await expect(p.getByText('Effacement définitif')).toBeVisible();
  const erase = p.getByRole('button', { name: 'Effacer les données de Zoé', exact: true });
  await expect(erase).toBeDisabled();
  await p.getByLabel(/écris le prénom/).fill('Zoé');
  await erase.click();
  await p.waitForURL(/\/athletes\?notice=erased/);
  await expect(p.getByRole('link', { name: /Zoé Ensemble/ })).toHaveCount(0);
  expect((await p.goto(`${dossier}/ensemble`))?.status()).toBe(404);
});

test('tout le programme : ni un élève ni le coach d’un autre espace', async ({ browser }) => {
  const url = `/coach/${WS_A}/athletes/20000000-0000-4000-8000-000000000001/ensemble`;
  for (const who of [/Camille Laurent/, /Hugo Petit/]) {
    const p = await (await browser.newContext({ locale: 'fr-BE' })).newPage();
    await p.goto('/demo');
    await p.getByRole('button', { name: who }).click();
    await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
    await p.goto(url);
    await expect(p.getByRole('heading', { name: /Programme de/ })).toHaveCount(0);
  }
});
