import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-point-de-la-semaine · Le coach active le « Point de la semaine » dans le dossier de Camille ;
 * du vendredi au mardi, Camille le trouve sur « Aujourd’hui », répond aux quatre questions (390 px) et le coach lit ses
 * réponses dans le dossier (1440 et 390 px). Mercredi et jeudi, la page dit que rien n’est à remplir.
 * Droits : sans activation, la page n’existe pas pour l’élève, et il ne peut pas l’activer lui-même.
 * Photos si SHOTS est défini.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// Jour de la semaine à Bruxelles (fuseau des comptes fictifs) : le point se remplit du vendredi au mardi.
const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', weekday: 'short' }).format(new Date());
const openToday = !['Wed', 'Thu'].includes(weekday);

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('le coach active le point, l’élève répond, le coach lit les réponses', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });

  // Éteint par défaut : rien sur « Aujourd’hui », la page n’existe pas ; l’élève ne peut pas l’activer lui-même.
  await camille.goto(`/athlete/${WS_A}/today`);
  await expect(camille.getByRole('link', { name: /Ton point de la semaine/ })).toHaveCount(0);
  expect((await camille.goto(`/athlete/${WS_A}/point`))?.status()).toBe(404);
  const refused = await camille.evaluate(async ({ wid, aid }) => (await fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/checkin`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ enabled: true }),
  })).status, { wid: WS_A, aid: CAMILLE });
  expect(refused).toBe(404);

  // Le coach l’active dans le dossier, onglet Progression.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression#point-semaine`);
  const section = coach.locator('#point-semaine');
  await section.getByRole('button', { name: 'Activer le point de la semaine' }).click();
  await expect(section.getByText('Activé', { exact: true })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Ne plus demander le point' })).toBeVisible();

  // Noah, pour qui rien n’est activé, n’a toujours pas la page.
  expect((await noah.goto(`/athlete/${WS_A}/point`))?.status()).toBe(404);

  if (openToday) {
    // Camille : une ligne sur « Aujourd’hui », quatre réponses, envoyé.
    await camille.goto(`/athlete/${WS_A}/today`);
    await camille.getByRole('link', { name: /Ton point de la semaine/ }).click();
    await camille.waitForURL(/\/point$/);
    await expect(camille.getByRole('button', { name: 'Envoyer à mon coach' })).toBeDisabled();
    for (const [k, v] of [['energy', 2], ['drive', 4], ['load', 3], ['time', 5]] as const) await camille.locator(`#checkin-${k}-${v}`).check({ force: true });
    expect(await overflow(camille)).toBe(0);
    await shot(camille, 'point-eleve-390');
    await camille.getByRole('button', { name: 'Envoyer à mon coach' }).click();
    await camille.waitForURL(/notice=sent/);
    await expect(camille.getByText('Envoyé à ton coach')).toBeVisible();
    await camille.goto(`/athlete/${WS_A}/today`);
    await expect(camille.getByRole('link', { name: /Ton point de la semaine/ })).toHaveCount(0);

    // Le coach lit les réponses : un tableau, la lecture écrite en mots.
    await coach.reload();
    const table = section.getByRole('table');
    await expect(table.getByRole('row', { name: /Énergie/ })).toContainText('2');
    await expect(table.getByRole('row', { name: /Moyenne/ })).toContainText('3,5');
    await expect(section.getByTestId('checkin-trend')).toContainText('Premier point : 3,5 sur 5 en moyenne.');
    await section.scrollIntoViewIfNeeded();
    await shot(coach, 'point-dossier-1440');
  } else {
    await camille.goto(`/athlete/${WS_A}/point`);
    await expect(camille.getByText('Rien à remplir aujourd’hui')).toBeVisible();
  }

  // Au téléphone, le dossier ne déborde pas ; le coach coupe le point, les réponses reçues restent.
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/athletes/${CAMILLE}?onglet=progression#point-semaine`);
  const psection = phone.locator('#point-semaine');
  await expect(psection.getByRole('button', { name: 'Ne plus demander le point' })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await psection.scrollIntoViewIfNeeded();
  await shot(phone, 'point-dossier-390');
  await psection.getByRole('button', { name: 'Ne plus demander le point' }).click();
  await expect(psection.getByRole('button', { name: 'Activer le point de la semaine' })).toBeVisible();
  if (openToday) await expect(psection.getByRole('table')).toBeVisible();
  expect((await camille.goto(`/athlete/${WS_A}/point`))?.status()).toBe(404);
});
