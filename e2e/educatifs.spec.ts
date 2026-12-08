import { expect, test, type Browser, type Page } from './contextes';

/**
 * Bibliothèque, tranche 3 · Éducatifs techniques. Le coach (1440 px) parcourt les éducatifs par sport et ouvre une fiche ;
 * il part pour Camille de la séance CoachOS « Technique crawl » (390 px) et la publie. L’élève (390 et 1440 px) retrouve
 * sous sa séance la fiche de chaque éducatif nommé : le geste, les erreurs, sans le repère réservé au coach.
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

test('éducatifs : fiche dans la bibliothèque, puis sous la séance de l’élève', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/library`);
  await coach.getByRole('link', { name: /^Éducatifs · \d+/ }).click();
  const edu = coach.getByRole('region', { name: /Éducatifs/ });
  await edu.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Natation · \d+/ }).check();
  await edu.getByRole('searchbox').fill('rattrape');
  await expect(edu.getByRole('status')).toHaveText(/^1 sur \d+$/);
  await edu.getByText('Rattrapé · Natation · Débutant').click();
  await expect(edu.getByText('Le geste')).toBeVisible();
  await expect(edu.getByText(/Repère CoachOS : 6 à 8 × 25 ou 50 m/)).toBeVisible();
  await shot(coach, 'educatifs-1440');
  expect(await overflow(coach)).toBe(0);

  // Pour Camille, au téléphone : la séance CoachOS de technique crawl, publiée.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}&template=coachos-nat-technique-crawl`);
  await expect(coach.locator('#sport')).toHaveValue('swimming');
  const title = `Technique crawl ${tag}`;
  await coach.locator('#title').fill(title);
  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await expect(coach.getByText('Les 3 éducatifs de la séance')).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: title })).toBeVisible();
  const drills = p.getByRole('region', { name: 'Les 3 éducatifs de la séance' });
  await drills.getByText('Comment faire · Rattrapé').click();
  await expect(drills.getByText('Une main attend l’autre devant', { exact: false })).toBeVisible();
  await expect(drills.getByText('Le bras devant s’enfonce')).toBeVisible();
  await expect(drills.getByText(/Repère CoachOS/)).toHaveCount(0);
  expect(await overflow(p)).toBe(0);
  await shot(p, 'educatifs-eleve-390');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('region', { name: 'Les 3 éducatifs de la séance' })).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await p.context().close();
  await coach.context().close();
});
