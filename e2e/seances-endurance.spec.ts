import { expect, test, type Browser, type Page } from './contextes';

/**
 * Bibliothèque, tranche 2 · Séances CoachOS d’endurance. Le coach (1440 px) choisit le vélo, l’objectif « Seuil (FTP) »,
 * lit une séance et la copie (sport et catégorie gardés). Au téléphone (390 px), pour Camille, il part d’une séance
 * CoachOS de vélo depuis le panneau, rangée par sport puis objectif, et la publie. L’élève la lit à 390 et 1440 px.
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

test('séances CoachOS d’endurance : par sport et objectif, copiées ou utilisées pour un élève', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });

  await coach.goto(`/coach/${WS_A}/library#coachos`);
  const cos = coach.getByRole('region', { name: /Séances CoachOS/ });
  await cos.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Cyclisme · \d+/ }).check();
  await cos.getByRole('group', { name: 'Objectif' }).getByRole('radio', { name: 'Seuil (FTP)', exact: true }).check();
  await expect(cos.getByText('Autour de 95 à 105 % de la FTP')).toBeVisible();
  await expect(cos.getByRole('status')).toHaveText(/^2 sur \d+$/);
  const card = cos.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'Seuil 2 × 15 min' }) });
  await expect(card).toContainText('Cyclisme · Seuil (FTP)');
  await expect(card).toContainText('1 h 11');
  // L’aperçu montre tout le déroulé, en lecture seule.
  await card.getByRole('button', { name: 'Seuil 2 × 15 min' }).click();
  const peek = coach.getByRole('dialog');
  await expect(peek).toContainText('au seuil, régulier');
  await expect(peek).toContainText('Z4');
  await shot(coach, 'seances-endurance-1440');
  await peek.getByRole('button', { name: 'Copier et modifier' }).click();
  await coach.waitForURL(/\/library\/[0-9a-f-]{36}\?copie=coachos/);
  await expect(coach.locator('#lib-level')).toHaveValue('intermediate');
  await expect(coach.locator('#lib-category')).toHaveValue('threshold');
  expect(await overflow(coach)).toBe(0);

  // Natation et triathlon : trouvés par la recherche, tous sports confondus.
  await coach.goto(`/coach/${WS_A}/library#coachos`);
  await cos.getByRole('searchbox').fill('CSS');
  await expect(cos.getByRole('heading', { name: 'Seuil CSS 10 × 100 m' })).toBeVisible();
  await expect(cos.getByRole('heading', { name: 'Test CSS 400 m et 200 m' })).toBeVisible();

  // Au téléphone, pour Camille : le panneau propose d’abord le sport de la séance.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.locator('#sport').selectOption('cycling');
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  const sheet = coach.getByRole('dialog', { name: 'Partir d’une séance type' });
  await sheet.getByRole('radio', { name: /^Séances CoachOS · \d+/ }).click();
  await expect(sheet.getByRole('radio', { name: 'Cyclisme', exact: true })).toBeChecked();
  await sheet.getByRole('radio', { name: 'Tous niveaux', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Tempo et sweet spot', exact: true }).click();
  await expect(sheet.getByRole('region', { name: 'Séances CoachOS' }).getByRole('button')).toHaveCount(2);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'seances-endurance-390');
  const ss = sheet.getByRole('button', { name: /^Sweet spot 3 × 12 min/ });
  await expect(ss).toContainText('CoachOS · Cyclisme · Tempo et sweet spot · Intermédiaire');
  await ss.click();
  await coach.waitForURL(/template=coachos-velo-sweet-spot/);
  await expect(coach.locator('#title')).toHaveValue('Sweet spot 3 × 12 min');
  await expect(coach.locator('#sport')).toHaveValue('cycling');
  await expect(coach.locator('#instructions')).toHaveValue(/88 et 94 % de ta FTP/);
  const title = `Sweet spot de Camille ${tag}`;
  await coach.locator('#title').fill(title);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // L’élève lit sa séance de vélo, au téléphone puis à l’ordinateur.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  await expect(p.getByText(/12 min/).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'seances-endurance-eleve-390');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await p.context().close();
  await coach.context().close();
});
