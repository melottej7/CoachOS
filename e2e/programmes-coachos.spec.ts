import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-programmes-coachos · Programmes CoachOS. Au téléphone (390 px), le coach lit « Premier Hyrox en
 * 10 semaines » ; à l’ordinateur (1440 px), il donne « Débuter le CrossFit en 6 semaines » à Noah à partir d’un lundi
 * lointain, publie, et le programme rejoint ses semaines types une seule fois. Noah lit sa première séance à 390 puis
 * 1440 px : semaine, but et consignes du programme.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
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

test('programmes CoachOS : lus au téléphone, donnés et publiés à l’ordinateur, suivis par l’élève', async ({ browser }) => {
  test.setTimeout(180_000);
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/library`);
  await phone.getByRole('link', { name: /^Programmes CoachOS · \d+/ }).click();
  const progs = phone.getByRole('region', { name: /Programmes CoachOS/ });
  await progs.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Hyrox · \d+/ }).check();
  const hyrox = progs.getByRole('listitem').filter({ has: phone.getByRole('heading', { name: 'Premier Hyrox en 10 semaines', exact: true }) });
  await expect(hyrox).toContainText('10 semaines · 3 à 4 séances par semaine');
  await hyrox.getByText('Voir les 10 semaines').click();
  await expect(hyrox).toContainText('Semaine 7 · La première moitié de la course');
  await expect(hyrox).toContainText('Demi-simulation : la première moitié');
  await expect(hyrox).toContainText('Semaine 10 · Affûtage');
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'programmes-coachos-390');

  // À l’ordinateur : donner « Débuter le CrossFit » à Noah, loin dans le calendrier.
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/library#programmes-coachos`);
  const region = coach.getByRole('region', { name: /Programmes CoachOS/ });
  // Décision 2026-12-09-programmes-coachos-x10 : sport, objectif, niveau et séances par semaine resserrent la liste.
  await region.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^CrossFit · \d+/ }).check();
  await region.getByRole('group', { name: 'Objectif' }).getByRole('radio', { name: 'Débuter' }).check();
  await expect(region.getByText(/^3 programmes$/)).toBeVisible();
  const cf = region.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'Débuter le CrossFit en 6 semaines', exact: true }) });
  await expect(cf).toContainText('CrossFit');
  await expect(cf).toContainText('6 semaines · 3 séances par semaine');
  await cf.getByRole('button', { name: 'Donner à un élève' }).click();
  await cf.getByLabel('Quel élève ?').selectOption(NOAH);
  await cf.getByLabel('Sa première semaine commence').selectOption({ index: 14 });
  await shot(coach, 'programmes-coachos-1440');
  await cf.getByRole('button', { name: 'Ajouter 17 brouillons chez Noah' }).click();
  await expect(cf.getByText('17 brouillons ajoutés chez Noah')).toBeVisible();
  const monday = new URL((await cf.getByRole('link', { name: 'Voir la semaine de Noah' }).getAttribute('href'))!, 'http://x').searchParams.get('week')!;
  await cf.getByRole('button', { name: 'Publier les 17 séances' }).click();
  await cf.getByRole('button', { name: 'Oui, publier pour Noah' }).click();
  await expect(cf.getByText('17 séances publiées : Noah les voit maintenant')).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // La copie est rangée une seule fois dans les semaines types.
  await coach.goto(`/coach/${WS_A}/library`);
  await coach.getByRole('navigation', { name: 'Sur cette page' }).getByRole('link', { name: /^Programmes CoachOS · \d+/ }).click();
  await region.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^CrossFit · \d+/ }).check();
  await expect(coach.locator('#semaines li').filter({ has: coach.getByRole('heading', { name: 'Débuter le CrossFit en 6 semaines', exact: true }) })).toHaveCount(1);
  await expect(region.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'Débuter le CrossFit en 6 semaines', exact: true }) }).getByRole('link', { name: 'Dans mes semaines types' })).toBeVisible();
  // Le lien ouvre le rayon des semaines types, sans quitter la page.
  await region.getByRole('link', { name: 'Dans mes semaines types' }).first().click();
  await expect(coach.locator('#semaines')).toBeVisible();
  await expect(coach).toHaveURL(/#semaines$/);

  // Noah lit sa première séance : sa semaine, son but, les consignes du programme.
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  await noah.goto(`/athlete/${WS_A}/schedule?week=${monday}`);
  await noah.getByText('Fondamentaux : les squats').first().click();
  await expect(noah.getByText(/Semaine 1 sur 6 · Les fondamentaux/)).toBeVisible();
  await expect(noah.getByText(/Consignes du programme/)).toBeVisible();
  expect(await overflow(noah)).toBe(0);
  await shot(noah, 'programmes-coachos-eleve-390');
  await noah.setViewportSize({ width: 1440, height: 900 });
  await noah.reload();
  await expect(noah.getByText(/Semaine 1 sur 6 · Les fondamentaux/)).toBeVisible();
  expect(await overflow(noah)).toBe(0);
});
