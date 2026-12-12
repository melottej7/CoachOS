import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-08-messages-a-traiter · Dans Messages, le coach filtre « À traiter » (message sans réponse, non lu,
 * retour de séance en attente) ; le choix tient d’une page à l’autre. Dans la conversation, « Proposer une réponse (IA) »
 * pose un brouillon dans le champ (IA simulée) : le coach le corrige et l’envoie lui-même. Vu à 1440 et 390 px.
 * Droits : l’élève ne peut pas demander de brouillon. Photos si SHOTS est défini.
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

test('filtre « À traiter » gardé d’une page à l’autre ; brouillon de l’IA dans la conversation, corrigé puis envoyé', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const question = `Je peux décaler ma sortie de jeudi ? ${tag}`;

  // Camille écrit à son coach.
  await camille.goto(`/athlete/${WS_A}/messages/coach`);
  await camille.getByLabel('Ton message').fill(question);
  await camille.getByRole('button', { name: 'Envoyer le message' }).click();
  await expect(camille.locator('[id^="msg-"]').filter({ hasText: question })).toBeVisible(); // message enregistré, pas la bulle « Envoi… »

  // Le coach filtre : seules restent les discussions qui attendent quelque chose de lui, Camille en fait partie.
  await coach.goto(`/coach/${WS_A}/messages`);
  const side = coach.getByRole('complementary');
  const rows = side.getByRole('listitem');
  const filter = side.getByRole('group', { name: 'Filtrer les discussions' });
  await expect(filter.getByRole('button', { name: 'Tout' })).toHaveAttribute('aria-pressed', 'true');
  const all = await rows.count();
  await filter.getByRole('button', { name: /^À traiter/ }).click();
  await expect(filter.getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows.filter({ hasText: 'Camille Laurent' })).toHaveCount(1);
  expect(await rows.count()).toBeLessThan(all);
  await shot(coach, 'a-traiter-boite-1440');

  // Le choix tient : dans la conversation ouverte, la liste reste filtrée.
  await rows.filter({ hasText: 'Camille Laurent' }).getByRole('link').click();
  await coach.waitForURL(new RegExp(`/messages/${CAMILLE}`));
  await expect(side.getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(coach.getByText(question)).toBeVisible();

  // Le brouillon de l’IA arrive dans le champ, à relire ; rien n’est parti.
  await coach.getByRole('button', { name: 'Proposer une réponse (IA)' }).click();
  const field = coach.getByLabel('Ton message');
  await expect(field).toHaveValue(/Bonne question/);
  await expect(coach.getByText('Brouillon de l’IA : corrige-le, rien ne part sans toi.')).toBeVisible();
  await expect(camille.getByText(/Bonne question/)).toHaveCount(0);
  await shot(coach, 'a-traiter-brouillon-1440');

  // Corrigé, puis envoyé par le coach : le message arrive chez l’élève ; plus rien à proposer (le coach a écrit en dernier).
  const answer = `Oui, décale-la à vendredi. ${tag}`;
  await field.fill(answer);
  await coach.getByRole('button', { name: 'Envoyer le message' }).click();
  await expect(coach.locator('[id^="msg-"]').filter({ hasText: answer })).toBeVisible(); // message enregistré, pas la bulle « Envoi… »
  await expect(coach.getByRole('button', { name: 'Proposer une réponse (IA)' })).toHaveCount(0);
  await camille.reload();
  await expect(camille.getByText(answer)).toBeVisible();

  // « Tout » ramène toutes les discussions.
  await side.getByRole('button', { name: 'Tout' }).click();
  await expect(rows).toHaveCount(all);

  // Droits : l’élève ne peut pas demander de brouillon.
  const refused = await camille.evaluate(async ({ wid, aid }) => (await fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/conversations/ai-reply`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: '{}',
  })).status, { wid: WS_A, aid: CAMILLE });
  expect(refused).toBe(404);

  // Au téléphone : le filtre tient sur une ligne, sans débordement ; un brouillon écarté vide le champ.
  const second = `Et pour dimanche, même allure ? ${tag}`;
  await camille.getByLabel('Ton message').fill(second);
  await camille.getByRole('button', { name: 'Envoyer le message' }).click();
  await expect(camille.locator('[id^="msg-"]').filter({ hasText: second })).toBeVisible(); // message enregistré, pas la bulle « Envoi… »
  const phone = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await phone.goto(`/coach/${WS_A}/messages`);
  const pside = phone.getByRole('complementary');
  await pside.getByRole('button', { name: /^À traiter/ }).click();
  await expect(pside.getByRole('listitem').filter({ hasText: 'Camille Laurent' })).toHaveCount(1);
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'a-traiter-boite-390');
  await pside.getByRole('listitem').filter({ hasText: 'Camille Laurent' }).getByRole('link').click();
  await phone.waitForURL(new RegExp(`/messages/${CAMILLE}`));
  await phone.getByRole('button', { name: 'Proposer une réponse (IA)' }).click();
  await expect(phone.getByLabel('Ton message')).toHaveValue(/Bonne question/);
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'a-traiter-brouillon-390');
  await phone.getByRole('button', { name: 'Écarter le brouillon' }).click();
  await expect(phone.getByLabel('Ton message')).toHaveValue('');
  await expect(phone.getByRole('button', { name: 'Proposer une réponse (IA)' })).toBeVisible();
});
