import { test as base } from '@playwright/test';

export * from '@playwright/test';

/**
 * D-216 · Les parcours ouvrent leurs comptes avec `browser.newContext()`, que Playwright ne ferme pas de lui-même.
 * Restées ouvertes, ces fenêtres continuent d’interroger le serveur (la messagerie s’actualise toutes les 15 s) :
 * la suite complète ralentissait jusqu’à faire dépasser leur délai à des parcours qui passent seuls.
 * Ce `test` ferme en fin de parcours, qu’il réussisse ou échoue, toutes les fenêtres ouvertes pendant le parcours.
 * Les captures et traces d’échec sont prises avant cette fermeture.
 */
export const test = base.extend<{ fermerLesFenetres: void }>({
  fermerLesFenetres: [
    async ({ browser }, use) => {
      const avant = new Set(browser.contexts());
      await use();
      await Promise.all(browser.contexts().filter((c) => !avant.has(c)).map((c) => c.close()));
    },
    { auto: true },
  ],
});
