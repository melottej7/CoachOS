import { expect, test, type Browser, type Page } from './contextes';

/**
 * 30 décembre 2026 · Éditeur de séance plus court. Une séance déjà écrite s’ouvre en lignes (zone écrite, bande des
 * zones), un toucher déplie le bloc à changer ; une saisie quittée sans enregistrer est proposée au retour ; une séance
 * écrite depuis la semaine de l’élève y ramène, avec une confirmation. Au téléphone (390 px) et à 1440 px.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, width: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
const write = async (p: Page, text: string) => {
  await p.getByText('Écrire la séance en texte').click();
  await p.getByLabel('Ta séance en texte').fill(text);
  await p.getByRole('button', { name: 'Créer ces blocs' }).click();
};

for (const width of [390, 1440]) {
  test(`${width} px : depuis la semaine, écrire, quitter, reprendre, publier, puis rouvrir en lignes`, async ({ browser }) => {
    const coach = await as(browser, 'Marine Roy', width);
    const title = `Éditeur court ${width} ${Date.now().toString(36)}`;
    await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
    await coach.getByRole('link', { name: /^Ajouter une séance le / }).last().click();
    await coach.waitForURL(/\/workouts\/new\?date=.*from=semaine/);
    const day = await coach.locator('#localDate').inputValue();
    await coach.locator('#title').fill(title);
    await write(coach, "15' Z1 + 6×(400m Z6 + R1'30) + 10' Z1");
    await expect(coach.getByText(/^Total : /)).toBeVisible();

    // Quitter sans enregistrer, revenir : la saisie est proposée, jamais imposée.
    await coach.waitForTimeout(600);
    await coach.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}`);
    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${day}&from=semaine`);
    await expect(coach.getByText('Reprendre ta saisie ?')).toBeVisible();
    await expect(coach.locator('#title')).toHaveValue('');
    await coach.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await expect(coach.locator('#title')).toHaveValue(title);
    await expect(coach.locator('li[data-bk][data-kind="repeat"]')).toHaveCount(1);
    expect(await overflow(coach)).toBe(0);

    // Publier ramène à la semaine, qui le confirme ; la séance y est.
    await coach.getByRole('button', { name: /^Publier pour Camille/ }).click();
    await coach.waitForURL(/\/calendar\?athlete=.*notice=published/);
    await expect(coach.getByText('Séance publiée pour Camille')).toBeVisible();
    const card = coach.locator('[data-workout]').filter({ hasText: title });
    await expect(card).toHaveCount(1);
    const sid = (await card.getAttribute('data-workout'))!;

    // Rouvrir : trois lignes, la zone écrite en toutes lettres (pas la couleur seule) ; un toucher déplie un seul bloc.
    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/${sid}/edit`);
    await expect(coach.getByRole('button', { name: /^Déplier le bloc/ })).toHaveCount(3);
    const series = coach.getByRole('group', { name: 'Bloc 2' });
    await expect(series.getByText('Z6', { exact: true })).toBeVisible();
    await expect(coach.getByText('Reprendre ta saisie ?')).toHaveCount(0);
    await shot(coach, `editeur-lignes-${width}`);
    expect(await overflow(coach)).toBe(0);
    await series.getByRole('button', { name: /400/ }).click();
    await expect(coach.getByRole('group', { name: 'Répétition 2' })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^Déplier le bloc/ })).toHaveCount(2);
    // Dupliquer et supprimer restent sur une ligne réduite, dans « ⋯ ».
    await coach.getByRole('group', { name: 'Bloc 3' }).getByLabel('Plus d’actions pour le bloc 3').click();
    await coach.getByRole('button', { name: 'Dupliquer', exact: true }).click();
    await expect(coach.locator('[data-depth="0"] > li')).toHaveCount(4);
    await coach.getByRole('group', { name: 'Bloc 3' }).getByLabel('Plus d’actions pour le bloc 3').click();
    await coach.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(coach.locator('[data-depth="0"] > li')).toHaveCount(3);
    await coach.context().close();
  });
}
