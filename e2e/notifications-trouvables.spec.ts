import { expect, test } from './contextes';

/** Le coach trouve où activer les notifications, même en mode simple (onglet masqué) : menu du compte, au téléphone et à l’ordinateur. */
for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`coach ${viewport.width} px : « Notifications » depuis le menu du compte`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
    const p = await context.newPage();
    await p.goto('/demo');
    await p.getByRole('button', { name: /Marine Roy/ }).click();
    await p.waitForURL(/\/planning/);
    await p.locator('summary[aria-label^="Menu du compte"]:visible').click();
    await p.locator('a:visible', { hasText: /^Notifications$/ }).click();
    await p.waitForURL(/\/notifications$/);
    // Les réglages sont en haut, repliés en une ligne qui dit l’état (retour du fondateur, 9 déc. 2026).
    await p.getByText(/^Réglages · alertes/).click();
    await expect(p.getByRole('heading', { name: 'Sur cet appareil' })).toBeVisible();
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notif-${viewport.width}.png` });
    await context.close();
  });
}
