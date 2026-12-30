import { expect, test } from './contextes';
import type { Browser } from '@playwright/test';

/** Modifier un message déjà envoyé (30 décembre 2026) : coach à la souris, élève par un appui long ; « Modifié » chez les deux. */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';

async function as(browser: Browser, who: string, size: { width: number; height: number }, hasTouch = false) {
  const c = await browser.newContext({ viewport: size, hasTouch, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await c.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

test('le coach corrige son message, l’élève lit la correction, puis corrige le sien au téléphone', async ({ browser }) => {
  const tag = Date.now().toString(36);
  const coach = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
  const field = coach.getByLabel('Ton message');
  await field.fill(`Footing à 18h ${tag}`);
  await coach.getByRole('button', { name: 'Envoyer le message' }).click();
  const row = coach.locator('div[id^="msg-"]').filter({ hasText: tag });
  await expect(row).toBeVisible();

  // Un message commencé attend pendant la correction, et « Échap » ne change rien.
  await field.fill('Et pense à');
  await row.hover();
  await row.getByRole('button', { name: 'Modifier' }).click();
  const edit = coach.getByLabel('Texte corrigé');
  await expect(edit).toHaveValue(`Footing à 18h ${tag}`);
  await expect(edit).toBeFocused();
  await edit.press('Escape');
  await expect(field).toHaveValue('Et pense à');

  await row.hover();
  await row.getByRole('button', { name: 'Modifier' }).click();
  await edit.fill(`Footing à 19h ${tag}`);
  if (process.env.SHOTS) await coach.screenshot({ path: `${process.env.SHOTS}/modifier-1440.png` });
  await coach.getByRole('button', { name: 'Enregistrer la modification' }).click();
  await expect(row).toContainText(`Footing à 19h ${tag}`);
  await expect(row).toContainText('Modifié');
  await expect(field).toHaveValue('Et pense à');

  const phone = await as(browser, 'Camille Laurent', { width: 390, height: 844 }, true);
  await phone.goto(`/athlete/${WS_A}/messages/coach`);
  const seen = phone.locator('div[id^="msg-"]').filter({ hasText: tag });
  await expect(seen).toContainText(`Footing à 19h ${tag}`);
  await expect(seen).toContainText('Modifié');
  // Le message du coach : pas de « Modifier » dans son menu.
  await seen.dispatchEvent('contextmenu');
  const menu = phone.getByRole('dialog', { name: 'Actions sur le message' });
  await expect(menu.getByRole('button', { name: 'Copier le texte' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Modifier' })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Annuler' }).click();

  await phone.getByLabel('Ton message').fill(`Oui, a demain ${tag}`);
  await phone.getByRole('button', { name: 'Envoyer le message' }).click();
  const own = phone.locator('div[id^="msg-"]').filter({ hasText: `demain ${tag}` });
  await expect(own).toBeVisible();
  await own.dispatchEvent('contextmenu');
  await menu.getByRole('button', { name: 'Modifier' }).click();
  await phone.getByLabel('Texte corrigé').fill(`Oui, à demain ${tag}`);
  if (process.env.SHOTS) await phone.screenshot({ path: `${process.env.SHOTS}/modifier-390.png` });
  await phone.getByRole('button', { name: 'Enregistrer la modification' }).click();
  await expect(own).toContainText('Oui, à demain');
  await expect(own).toContainText('Modifié');
});
