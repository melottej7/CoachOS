import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * D-125 · Tests de bout en bout dans un vrai navigateur. Serveur de développement isolé : port 3100, base PGlite neuve
 * avec le jeu fictif (dossier .data/e2e-pglite, effacé à chaque lancement), aucune variable Supabase, e-mail ou IA.
 * Ni Supabase local ni la base en ligne ne sont jamais touchés.
 */
// Plusieurs copies de travail peuvent lancer leurs parcours en même temps : `E2E_PORT=3110 npx playwright test`.
const PORT = Number(process.env.E2E_PORT) || 3100;
const dataDir = path.join(root, '.data', 'e2e-pglite');

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  // Mac très chargé par plusieurs conversations : E2E_EXPECT=45000 évite les faux échecs ; GitHub garde 15 s.
  expect: { timeout: Number(process.env.E2E_EXPECT) || 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // « github » : le nom du parcours en échec s’affiche sur la page du contrôle, sans ouvrir le journal.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-BE',
    timezoneId: 'Europe/Brussels',
    // Un geste impossible (élément absent ou caché) échoue en une minute, au lieu d’occuper tout le temps du parcours.
    actionTimeout: 60_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `rm -rf "${dataDir}" && npx next dev --port ${PORT}`,
    cwd: path.join(root, 'apps', 'web'),
    url: `http://localhost:${PORT}/demo`,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      COACHOS_DEMO_AUTH: '1',
      COACHOS_PGLITE_DIR: dataDir,
      COACHOS_DIST_DIR: '.next-e2e',
      // Vides : Next ne les remplace pas par celles de .env.local, l’app repasse en mode démonstration.
      DATABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      MAILPIT_URL: '',
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
      ANTHROPIC_API_KEY: '',
      // Brouillon de l’IA pour un message : éteint en production, allumé ici pour son parcours (IA simulée).
      COACHOS_AI_MESSAGE_REPLY: '1',
      // Clé publique d’essai : l’écran propose les notifications (e2e/notifications-appareil) ; sans clé privée, rien ne part.
      VAPID_PUBLIC_KEY: 'BKhcSsQqOd-wXD07y8zKtrYWh0j_uexDpvlxweT01D5VdlSZWw-hF8H9VGGFa9b5NsesWJcX3xHF2jSM3aEDiRw',
      VAPID_PRIVATE_KEY: '',
      NEXT_TELEMETRY_DISABLED: '1',
      // D-211 : Hugo Petit (coach de l’espace B) tient le rôle du fondateur, qui lit les messages de tous les espaces.
      COACHOS_FOUNDER_IDS: '00000000-0000-4000-8000-000000000004',
      COACHOS_FOUNDER_EMAILS: '',
    },
  },
});
