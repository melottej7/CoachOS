import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-201 · Partir d’une séance type sans quitter la semaine de l’élève. Le coach (1440 px) ouvre une nouvelle séance,
 * touche « Partir d’une séance type », cherche sans accents et remplit la séance d’un toucher ; il ajoute un « bloc
 * tout prêt » depuis le panneau unique. Au téléphone (390 px), la dernière séance utilisée est en tête, pour un groupe
 * aussi. L’élève (390 px) lit la séance publiée.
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

const step = (phase: string, seconds: number, zone: number | null) => ({
  type: 'step', phase, sport: null, measure: { kind: 'time', seconds }, intensity: zone ? { kind: 'zone', zone } : { kind: 'none' }, cadence: null, note: null,
});

test('séance type : remplir la séance d’un toucher, sans quitter la semaine ; bloc tout prêt', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const hills = `Côtes e2e ${tag}`;
  const tempo = `Tempo e2e ${tag}`;
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });

  // Deux séances types et un groupe, créés par le coach.
  const tid = await coach.evaluate(async ({ wid, aid, hills, tempo, warm, rep, cool }) => {
    const h = () => ({ 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() });
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: h(), body: JSON.stringify(body) });
    const base = { instructions: null, durationSeconds: null, distanceM: null };
    const a = await post(`/api/v1/workspaces/${wid}/templates`, { category: 'hills', workout: { ...base, sport: 'trail', title: hills, instructions: 'Relance en haut de chaque côte.', intervals: [warm, rep, cool] } });
    const b = await post(`/api/v1/workspaces/${wid}/templates`, { category: 'tempo', workout: { ...base, sport: 'running', title: tempo, intervals: [warm, cool] } });
    if (a.status !== 201 || b.status !== 201) throw new Error(`séances types : ${a.status} ${b.status}`);
    const t = await (await post(`/api/v1/workspaces/${wid}/teams`, { name: `Type ${Date.now().toString(36)}` })).json() as { id: string };
    await fetch(`/api/v1/workspaces/${wid}/teams/${t.id}/athletes/${aid}`, { method: 'PUT', headers: h(), body: '{}' });
    return t.id;
  }, {
    wid: WS_A, aid: CAMILLE, hills, tempo,
    warm: step('warmup', 900, 2), cool: step('cooldown', 600, 1),
    rep: { type: 'repeat', times: 8, steps: [step('work', 60, 5), step('recovery', 60, 1)] },
  });

  // Depuis la semaine de Camille : une séance vide, puis sa séance type en deux gestes.
  await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}`);
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  const sheet = coach.getByRole('dialog', { name: 'Partir d’une séance type' });
  const search = sheet.getByRole('searchbox', { name: 'Chercher une séance type' });
  await expect(search).toBeFocused();
  // Le sport de la séance en cours est choisi d’office ; la recherche ignore les accents et l’ordre des mots.
  await expect(sheet.getByRole('radio', { name: 'Course à pied' })).toBeChecked();
  await expect(sheet.getByRole('button', { name: new RegExp(`^${tempo}`) })).toBeVisible();
  await expect(sheet.getByRole('button', { name: new RegExp(`^${hills}`) })).toHaveCount(0);
  // Une recherche trouve aussi dans les autres sports.
  await search.fill(`${tag} cotes`);
  const row = sheet.getByRole('region', { name: 'Dans les autres sports' }).getByRole('button', { name: new RegExp(`^${hills}`) });
  await expect(row).toContainText('Trail · Côtes');
  await expect(row).toContainText('8 × (');
  await shot(coach, 'seance-type-coach-1440');
  // Entrée ne doit jamais enregistrer la séance : elle choisit le premier résultat.
  await search.press('Enter');
  await coach.waitForURL(/template=/);
  await expect(sheet).toBeHidden();
  await expect(coach.locator('#title')).toHaveValue(hills);
  await expect(coach.locator('#sport')).toHaveValue('trail');
  await expect(coach.getByText(`À partir de « ${hills} » (bibliothèque).`)).toBeVisible();
  // La séance s’ouvre en lignes réduites : la répétition se déplie d’un toucher.
  await coach.getByRole('button', { name: 'Déplier le bloc 2' }).click();
  await expect(coach.getByRole('group', { name: 'Répétition 2', exact: true })).toBeVisible();
  await expect(coach.getByRole('group', { name: 'Bloc 3', exact: true })).toBeVisible();
  await expect(coach.locator('#instructions')).toHaveValue('Relance en haut de chaque côte.');

  // Un bloc tout prêt : un seul panneau au lieu de deux menus.
  await expect(coach.locator('#preset, #my-block')).toHaveCount(0);
  await coach.getByRole('button', { name: 'Bloc tout prêt' }).click();
  const ready = coach.getByRole('dialog', { name: 'Ajouter un bloc tout prêt' });
  await expect(ready.getByRole('region', { name: 'Mes blocs' })).toBeVisible();
  await ready.getByRole('region', { name: 'Modèles CoachOS' }).getByRole('button', { name: /^Retour au calme 10 min/ }).click();
  await expect(ready).toBeHidden();
  await expect(coach.getByRole('group', { name: 'Bloc 4', exact: true })).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // Changer d’avis : la séance a un déroulé, on demande avant de le remplacer.
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  await expect(sheet.getByRole('region', { name: 'Récentes' }).getByRole('button', { name: new RegExp(`^${hills}`) })).toBeVisible();
  await search.fill(tempo);
  coach.once('dialog', (d) => { expect(d.message()).toContain(`Remplacer ce que tu as commencé par « ${tempo} »`); void d.dismiss(); });
  await sheet.getByRole('button', { name: new RegExp(`^${tempo}`) }).click();
  await expect(coach.locator('#title')).toHaveValue(hills);
  await sheet.getByRole('button', { name: 'Fermer' }).click();

  await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
  const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
  await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
  await coach.waitForURL(/notice=published/);

  // Au téléphone, pour un groupe : la dernière séance utilisée est en tête ; un toucher la charge.
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/groups/${tid}/sessions/new`);
  await coach.getByRole('button', { name: 'Partir d’une séance type' }).click();
  await sheet.getByRole('radio', { name: 'Tous', exact: true }).click();
  const recent = sheet.getByRole('region', { name: 'Récentes' }).getByRole('button', { name: new RegExp(`^${hills}`) });
  await expect(recent).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'seance-type-coach-390');
  await recent.click();
  await coach.waitForURL(/modele=/);
  await expect(coach.locator('#gs-title')).toHaveValue(hills);
  await expect(coach.getByText(`À partir de « ${hills} ».`)).toBeVisible();
  expect(await overflow(coach)).toBe(0);

  // L’élève lit la séance issue de la séance type ; la bibliothèque du coach lui reste fermée.
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: hills })).toBeVisible();
  await expect(p.getByText('Relance en haut de chaque côte.')).toBeVisible();
  expect(await overflow(p)).toBe(0);
  await shot(p, 'seance-type-eleve-390');
  const refused = await p.evaluate(async (wid) => (await fetch(`/api/v1/workspaces/${wid}/templates`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ category: 'other', workout: { sport: 'running', title: 'Interdit', instructions: null, durationSeconds: 600, distanceM: null, intervals: [] } }),
  })).status, WS_A);
  expect(refused).toBe(404);
  await p.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new`);
  await expect(p.getByRole('button', { name: 'Partir d’une séance type' })).toHaveCount(0);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(p.getByRole('heading', { name: hills })).toBeVisible();
  expect(await overflow(p)).toBe(0);
});
