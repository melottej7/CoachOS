import { expect, test, type Browser, type Page } from './contextes';

/**
 * 30 décembre 2026 · « Je reviens en arrière sans perdre ma saisie » : un message commencé attend au retour dans la
 * conversation, chez le coach et chez l’élève ; il disparaît une fois envoyé ; il ne passe jamais d’un élève à l’autre.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const NOAH = '20000000-0000-4000-8000-000000000002';

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('coach : le texte commencé attend, chez le bon élève, et s’efface à l’envoi', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  const words = `Bravo pour la régularité ${Date.now().toString(36)}`;
  const field = p.getByLabel('Ton message');
  await p.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  await p.waitForLoadState('networkidle');
  await field.fill(words);
  await p.goto(`/coach/${WS_A}/messages/${NOAH}`);
  await expect(field).toHaveValue('');
  await p.goBack();
  await expect(field).toHaveValue(words);
  await p.getByRole('button', { name: 'Envoyer le message' }).click();
  await expect(p.getByText(words)).toBeVisible();
  await expect(field).toHaveValue('');
  await p.waitForLoadState('networkidle');
  await p.reload();
  await p.waitForLoadState('networkidle');
  await expect(p.getByText(words)).toBeVisible();
  await expect(field).toHaveValue('');
});

test('élève au téléphone : le texte commencé attend au retour dans la conversation', async ({ browser }) => {
  const p = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  await p.goto(`/athlete/${WS_A}/messages/coach`);
  await p.waitForLoadState('networkidle');
  const field = p.getByLabel('Ton message');
  await field.fill('Je serai en retard samedi');
  await p.goto(`/athlete/${WS_A}/today`);
  await p.goBack();
  await expect(field).toHaveValue('Je serai en retard samedi');
  await p.waitForLoadState('networkidle'); // page prête : le navigateur a pu remettre le texte avant elle
  await field.fill('');
  await p.reload();
  await p.waitForLoadState('networkidle');
  await expect(field).toHaveValue('');
});
