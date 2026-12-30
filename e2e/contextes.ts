import { test as base, type BrowserContext, type Page, type Response } from '@playwright/test';

export * from '@playwright/test';

/**
 * D-216 · Les parcours ouvrent leurs comptes avec `browser.newContext()`, que Playwright ne ferme pas de lui-même.
 * Restées ouvertes, ces fenêtres continuent d’interroger le serveur (la messagerie s’actualise toutes les 15 s) :
 * la suite complète ralentissait jusqu’à faire dépasser leur délai à des parcours qui passent seuls.
 * Ce `test` ferme en fin de parcours, qu’il réussisse ou échoue, toutes les fenêtres ouvertes pendant le parcours.
 * Les captures et traces d’échec sont prises avant cette fermeture.
 */
/**
 * Décision 2026-12-08-parcours-en-quatre · Le serveur de développement compile une page ou une route la première fois
 * qu’on l’ouvre, puis demande à toutes les fenêtres ouvertes, par son canal de rechargement en direct, de relire leur
 * page ou de la recharger en entier, au milieu d’un geste : un clic se perdait, une relecture écrasait la réponse fraîche
 * de « Activer le point de la semaine ». Ces deux consignes ne servent qu’au développeur qui modifie le code ; l’app en
 * ligne n’en reçoit jamais. Les fenêtres des parcours gardent le canal (la page en a besoin pour démarrer) sans elles.
 */
const HMR = /\/_next\/(webpack-)?hmr/;
const RELECTURES = new Set(['reloadPage', 'serverComponentChanges', 'serverOnlyChanges', 'middlewareChanges', 'staticParamsChanged']);
const relecture = (m: string | Buffer) => {
  if (typeof m !== 'string') return false;
  try {
    return RELECTURES.has((JSON.parse(m) as { type?: string }).type ?? '');
  } catch {
    return false;
  }
};
/**
 * Même décision · Après un chargement complet, la page s’affiche avant que React l’ait prise en main : un clic dans ce
 * court moment (menu du compte, interrupteur) ne fait rien, et ce moment s’allonge quand le serveur de développement
 * compile la page. `goto` et `reload` attendent donc que React ait pris la page (sa racine est posée sur le document) ;
 * React rejoue ensuite lui-même les clics arrivés pendant la fin de sa mise en route.
 */
const priseEnMain = async (p: Page, r: Response | null) => {
  if (!r || !(r.headers()['content-type'] ?? '').includes('text/html')) return;
  await p
    .waitForFunction(() => Object.keys(document).some((k) => k.startsWith('__reactContainer$')), undefined, { timeout: 30_000 })
    .catch(() => {}); // page sans React (fichier, erreur brute) : on n’attend pas plus.
};
const attendreReact = (p: Page) => {
  const goto = p.goto.bind(p);
  const reload = p.reload.bind(p);
  p.goto = async (...a) => { const r = await goto(...a); await priseEnMain(p, r); return r; };
  p.reload = async (...a) => { const r = await reload(...a); await priseEnMain(p, r); return r; };
};
const preparer = async (c: BrowserContext) => {
  c.on('page', attendreReact);
  // L’invitation à activer les notifications a son propre parcours ; ailleurs, elle est déjà remise à plus tard.
  await c.addInitScript(() => { try { if (!localStorage.getItem('coachos:push-plus-tard')) localStorage.setItem('coachos:push-plus-tard', String(Date.now())); } catch { /* page sans stockage */ } });
  await c.routeWebSocket(HMR, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => { if (!relecture(m)) ws.send(m); });
  });
};

export const test = base.extend<{ fermerLesFenetres: void }>({
  context: async ({ context }, use) => {
    await preparer(context);
    await use(context);
  },
  fermerLesFenetres: [
    async ({ browser }, use) => {
      const avant = new Set(browser.contexts());
      const ouvrir = browser.newContext.bind(browser);
      browser.newContext = async (...args) => {
        const c = await ouvrir(...args);
        await preparer(c);
        return c;
      };
      try {
        await use();
      } finally {
        browser.newContext = ouvrir;
      }
      await Promise.all(browser.contexts().filter((c) => !avant.has(c)).map((c) => c.close()));
    },
    { auto: true },
  ],
});
