import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-249 · Messagerie « comme Messenger » : l’élève écrit, le coach répond à ce message précis et réagit d’un emoji ;
 * l’élève voit la citation et la réaction, et répond au téléphone d’un balayage. D-253 : ouvrir la conversation
 * marque ses notifications lues. Coach à 1440 px, élève à 390 px.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
async function as(browser: Browser, name: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels', hasTouch: viewport.width < 768 });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}

test('répondre à un message précis, réagir, et répondre d’un balayage au téléphone', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const question = `Corrida de Gerpinnes le 19/12 ${tag}`;
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await camille.goto(`/athlete/${WS_A}/messages/coach`);
  await camille.getByLabel('Ton message').fill(question);
  await camille.getByRole('button', { name: 'Envoyer le message' }).click();
  // Décision 2026-12-09-gestes-instantanes : la bulle « Envoi… » s’affiche d’abord ; attendre le message enregistré.
  await expect(camille.locator('[id^="msg-"]').filter({ hasText: question })).toBeVisible();

  // Coach : survol de la bulle → « Répondre » ; la barre « Réponse à Camille » cite le message.
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const unreadFromCamille = coach.locator('main').getByText('Nouveau message de Camille Laurent (non lue)');
  await coach.goto(`/coach/${WS_A}/notifications`);
  await expect(unreadFromCamille).toHaveCount(1);
  // D-253 : ouvrir la conversation (sans passer par la notification) la marque lue.
  const receipt = coach.waitForResponse((r) => r.url().endsWith('/receipt') && r.request().method() === 'PUT');
  await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  expect((await receipt).ok()).toBe(true);
  await coach.goto(`/coach/${WS_A}/notifications`);
  await expect(unreadFromCamille).toHaveCount(0);
  await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  const bubble = coach.locator('[id^="msg-"]').filter({ hasText: question });
  await bubble.hover();
  await bubble.getByRole('button', { name: 'Répondre' }).click();
  await expect(coach.getByText('Réponse à Camille')).toBeVisible();
  const answer = `C’est noté ${tag}`;
  await coach.getByLabel('Ton message').fill(answer);
  await coach.getByRole('button', { name: 'Envoyer la réponse' }).click();
  await expect(coach.getByText('Tu as répondu à Camille').last()).toBeVisible();
  await expect(coach.getByText('Réponse à Camille')).toHaveCount(0);
  // Réaction ❤️ sur le message de l’élève.
  await bubble.hover();
  await bubble.getByRole('button', { name: 'Réagir' }).click();
  const saved = coach.waitForResponse((r) => r.url().endsWith('/reaction') && r.request().method() === 'PUT');
  await bubble.getByRole('button', { name: 'Réagir ❤️' }).click();
  expect((await saved).ok()).toBe(true);
  await expect(coach.getByRole('button', { name: /❤️ 1 \(dont toi/ })).toBeVisible();

  // Élève : la citation et la réaction ; balayer la réponse du coach ouvre « Réponse à Marine ».
  await camille.reload();
  await expect(camille.getByText('Marine t’a répondu').last()).toBeVisible();
  await expect(camille.getByRole('button', { name: /❤️ 1/ })).toBeVisible();
  const reply = camille.locator('[id^="msg-"]').filter({ hasText: answer });
  const box = (await reply.locator('[class*="bubble"]').boundingBox())!;
  const x = box.x + 30;
  const y = box.y + box.height / 2;
  await reply.locator('[class*="bubble"]').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 3, clientX: x, clientY: y });
  for (let i = 1; i <= 8; i++) await reply.locator('[class*="bubble"]').dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 3, clientX: x + i * 10, clientY: y });
  await reply.locator('[class*="bubble"]').dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 3, clientX: x + 80, clientY: y });
  await expect(camille.getByText('Réponse à Marine')).toBeVisible();
  await camille.getByLabel('Ton message').fill(`Merci ${tag}`);
  await camille.getByRole('button', { name: 'Envoyer la réponse' }).click();
  await expect(camille.getByText('Tu as répondu à Marine').last()).toBeVisible();
});
