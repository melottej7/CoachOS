import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-revue-endurance-musculation · Pack course à pied et programmes d’endurance. À l’ordinateur
 * (1440 px), le coach lit « VMA 10 × 400 m » dans les séances CoachOS de course ; au téléphone (390 px), il parcourt
 * « Courir 30 minutes en 8 semaines ». À l’ordinateur, il donne « 10 km en 8 semaines » à Camille loin dans le calendrier et
 * publie ; Camille lit son test de VMA, semaine et but compris, à 390 puis 1440 px.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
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

test('course à pied : séances par objectif, programme débutant au téléphone, 10 km donné et suivi par l’élève', async ({ browser }) => {
  test.setTimeout(180_000);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/library#coachos`);
  const cos = coach.getByRole('region', { name: /Séances CoachOS/ });
  await cos.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Course à pied · \d+/ }).check();
  await cos.getByRole('group', { name: 'Objectif' }).getByRole('radio', { name: 'VMA', exact: true }).check();
  await expect(cos.getByRole('status')).toHaveText(/^5 sur \d+$/);
  const card = cos.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: 'VMA 10 × 400 m' }) });
  await expect(card).toContainText('Course à pied · VMA');
  await card.getByRole('button', { name: 'VMA 10 × 400 m' }).click();
  const peek = coach.getByRole('dialog');
  await expect(peek).toContainText('Z6');
  await expect(peek).toContainText('trot');
  await shot(coach, 'course-a-pied-1440');
  await coach.keyboard.press('Escape');
  expect(await overflow(coach)).toBe(0);

  // Au téléphone : le programme débutant, semaine par semaine.
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/library#programmes-coachos`);
  const progs = phone.getByRole('region', { name: /Programmes CoachOS/ });
  await progs.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Course à pied · \d+/ }).check();
  const debut = progs.getByRole('listitem').filter({ has: phone.getByRole('heading', { name: 'Courir 30 minutes en 8 semaines', exact: true }) });
  await expect(debut).toContainText('8 semaines · 3 séances par semaine');
  await debut.getByText('Voir les 8 semaines').click();
  await expect(debut).toContainText('Semaine 1 · Alterner marche et course');
  await expect(debut).toContainText('Semaine 8 · Les 30 minutes');
  await expect(debut).toContainText('Courir 30 min sans s’arrêter');
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'course-a-pied-programmes-390');

  // À l’ordinateur : « 10 km en 8 semaines » pour Camille, à partir d’un lundi lointain.
  await coach.goto(`/coach/${WS_A}/library#programmes-coachos`);
  const region = coach.getByRole('region', { name: /Programmes CoachOS/ });
  // Décision 2026-12-09-programmes-coachos-x10 : plus de 200 programmes, on filtre par sport puis par objectif.
  await region.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: /^Course à pied · \d+/ }).check();
  await region.getByRole('group', { name: 'Objectif' }).getByRole('radio', { name: '10 km' }).check();
  const tenk = region.getByRole('listitem').filter({ has: coach.getByRole('heading', { name: '10 km en 8 semaines', exact: true }) });
  await expect(tenk).toContainText('Course à pied');
  await tenk.getByRole('button', { name: 'Donner à un élève' }).click();
  await tenk.getByLabel('Quel élève ?').selectOption(CAMILLE);
  await tenk.getByLabel('Sa première semaine commence').selectOption({ index: 24 });
  await tenk.getByRole('button', { name: 'Ajouter 30 brouillons chez Camille' }).click();
  await expect(tenk.getByText('30 brouillons ajoutés chez Camille')).toBeVisible();
  const monday = new URL((await tenk.getByRole('link', { name: 'Voir la semaine de Camille' }).getAttribute('href'))!, 'http://x').searchParams.get('week')!;
  await tenk.getByRole('button', { name: 'Publier les 30 séances' }).click();
  await tenk.getByRole('button', { name: 'Oui, publier pour Camille' }).click();
  await expect(tenk.getByText('30 séances publiées : Camille les voit maintenant')).toBeVisible();

  // Camille lit son test de VMA : sa semaine, son but, la façon de faire le test.
  const cam = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await cam.goto(`/athlete/${WS_A}/schedule?week=${monday}`);
  await cam.getByText('Test de 6 minutes (VMA)').first().click();
  await expect(cam.getByText(/Semaine 1 sur 8 · Mesurer sa VMA/)).toBeVisible();
  await expect(cam.getByText(/VMA = distance ÷ 100/)).toBeVisible();
  expect(await overflow(cam)).toBe(0);
  await shot(cam, 'course-a-pied-eleve-390');
  await cam.setViewportSize({ width: 1440, height: 900 });
  await cam.reload();
  await expect(cam.getByText(/Semaine 1 sur 8 · Mesurer sa VMA/)).toBeVisible();
  expect(await overflow(cam)).toBe(0);
});
