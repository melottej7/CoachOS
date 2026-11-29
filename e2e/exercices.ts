import { expect, type Locator, type Page } from '@playwright/test';

/**
 * D-199 · « Exercice » ouvre le sélecteur unique. Ces aides ajoutent un exercice par son nom, que la bibliothèque du
 * coach le contienne déjà ou non (les parcours partagent une même base : un parcours précédent a pu l’y ranger).
 */
export const picker = (p: Page): Locator => p.getByRole('dialog', { name: 'Ajouter des exercices' });

/** Ouvre le sélecteur, cherche `name`, le choisit s’il existe, sinon l’ajoute tel quel ; puis valide. */
export async function addExercise(p: Page, name: string): Promise<void> {
  await p.getByRole('button', { name: 'Exercice', exact: true }).click();
  const sheet = picker(p);
  await sheet.getByRole('searchbox', { name: 'Chercher un exercice ou une machine' }).fill(name);
  // Le nom exact, pas un voisin (« Pompes » n’est pas « Pompes mains sur la barre »).
  const known = sheet.getByRole('button').filter({ has: p.getByText(name, { exact: true }) }).first();
  const asWritten = sheet.getByRole('button', { name: 'Ajouter sans le créer' });
  const more = sheet.getByRole('button', { name: `Créer « ${name} »` });
  await expect(known.or(asWritten).or(more).first()).toBeVisible();
  if (await known.isVisible()) await known.click();
  else {
    if (await more.isVisible()) await more.click();
    await asWritten.click();
  }
  await sheet.getByRole('button', { name: 'Ajouter 1 exercice' }).click();
  await expect(sheet).toBeHidden();
}
