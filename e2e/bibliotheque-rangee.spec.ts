import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-204 · Bibliothèque rangée. Sur « Exercices », le coach (1440 px) n’a plus qu’une recherche pour ses exercices et
 * les machines de salle, et des pastilles par groupe ; sur « Séances types », sports et catégories sont visibles sans
 * déplier de filtre. Au téléphone (390 px), rien ne déborde. L’élève n’a pas accès à ces pages.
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

test('bibliothèque rangée : une recherche pour exercices et machines, pastilles visibles', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const exo = `Gainage latéral ${tag}`;
  const velo = `Sortie vélo ${tag}`;
  const tempo = `Tempo course ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.evaluate(async ({ wid, exo, velo, tempo }) => {
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) });
    const w = (sport: string, title: string) => ({ sport, title, instructions: null, durationSeconds: 3600, distanceM: null, intervals: [] });
    const r = await Promise.all([
      post(`/api/v1/workspaces/${wid}/exercises`, { name: exo, muscle: 'core' }),
      post(`/api/v1/workspaces/${wid}/templates`, { category: 'endurance', workout: w('cycling', velo) }),
      post(`/api/v1/workspaces/${wid}/templates`, { category: 'tempo', workout: w('running', tempo) }),
    ]);
    if (r.some((x) => x.status !== 201)) throw new Error(`création : ${r.map((x) => x.status).join(' ')}`);
  }, { wid: WS_A, exo, velo, tempo });

  // Exercices : un seul champ de recherche ; il trouve mon exercice comme une machine.
  await coach.goto(`/coach/${WS_A}/exercises`);
  await expect(coach.getByRole('searchbox')).toHaveCount(1);
  const search = coach.getByRole('searchbox', { name: 'Chercher un exercice' });
  const mine = coach.locator('button[aria-expanded]').filter({ hasText: exo });
  const press = coach.locator('#mc-presse-a-cuisses');
  await search.fill(`lateral ${tag}`);
  await expect(mine).toBeVisible();
  await expect(coach.getByText('Aucune machine ne correspond.')).toBeVisible();
  // Sans accents, mots dans le désordre, nom anglais écrit sur la machine.
  await search.fill('press leg');
  await expect(press).toBeVisible();
  await expect(mine).toHaveCount(0);
  await expect(coach.getByText(/Aucun exercice à toi ne correspond/)).toBeVisible();
  await search.fill('');

  // Pastilles par groupe : elles rangent mes exercices et les machines d’un même geste.
  await coach.getByRole('radio', { name: 'Gainage' }).check();
  await expect(mine).toBeVisible();
  await expect(press).toHaveCount(0);
  await coach.getByRole('radio', { name: 'Jambes' }).check();
  await expect(mine).toHaveCount(0);
  await coach.getByText('Presse à cuisses', { exact: true }).first().click();
  await expect(press).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'rangee-exercices-1440');
  await coach.getByRole('radio', { name: 'Tous' }).check();
  await expect(mine).toBeVisible();

  // Séances types : sports et catégories visibles d’emblée, sans rien déplier.
  await coach.goto(`/coach/${WS_A}/library`);
  await expect(coach.getByText('Filtrer par sport ou catégorie')).toHaveCount(0);
  const card = (title: string) => coach.getByRole('heading', { level: 3, name: title });
  // Bibliothèque, tranche 2 : les séances CoachOS ont aussi leur filtre « Sport » ; on vise celui de mes séances.
  const seances = coach.getByRole('region', { name: 'Séances', exact: true });
  await expect(card(velo)).toBeVisible();
  await seances.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: 'Cyclisme' }).check();
  await expect(card(velo)).toBeVisible();
  await expect(card(tempo)).toHaveCount(0);
  await seances.getByRole('group', { name: 'Sport' }).getByRole('radio', { name: 'Tous' }).check();
  await seances.getByRole('group', { name: 'Catégorie' }).getByRole('radio', { name: 'Tempo' }).check();
  await expect(card(tempo)).toBeVisible();
  await expect(card(velo)).toHaveCount(0);
  await seances.getByRole('group', { name: 'Catégorie' }).getByRole('radio', { name: 'Toutes' }).check();
  // La recherche lit aussi le sport et la catégorie, sans accents.
  await coach.getByRole('searchbox', { name: 'Rechercher une séance' }).fill(`cyclisme ${tag}`);
  await expect(card(velo)).toBeVisible();
  await expect(card(tempo)).toHaveCount(0);
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'rangee-seances-1440');

  // Au téléphone : les pastilles passent à la ligne, rien ne déborde.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.reload();
  await expect(seances.getByRole('group', { name: 'Sport' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'rangee-seances-390');
  await coach.goto(`/coach/${WS_A}/exercises`);
  await coach.getByRole('radio', { name: 'Gainage' }).check();
  await expect(mine).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'rangee-exercices-390');

  // L’élève n’ouvre ni les exercices ni les séances types du coach, au téléphone comme sur ordinateur.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  for (const path of ['exercises', 'library']) {
    await p.goto(`/coach/${WS_A}/${path}`);
    await expect(p.getByRole('heading', { name: 'Page indisponible' }).first()).toBeVisible();
    await expect(p.getByText(exo)).toHaveCount(0);
    expect(await overflow(p)).toBe(0);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/coach/${WS_A}/exercises`);
  await expect(p.getByRole('heading', { name: 'Page indisponible' }).first()).toBeVisible();
  expect(await overflow(p)).toBe(0);
});
