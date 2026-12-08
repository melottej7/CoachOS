import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Retour ouvert depuis la conversation (Jérôme, 8 déc. 2026) : toucher la séance faite par l’élève dans le fil mène
 * à son retour, pas à la séance prévue ; la page montre d’abord ce qu’il a fait (durée, distance, allure, effort,
 * avec le prévu en repère), le prévu replié en une ligne dessous ; le lien de retour ramène à la conversation.
 * Coach sur téléphone (390 px) et ordinateur (1440 px). Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: RegExp, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: who }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

for (const [label, viewport] of [['390', { width: 390, height: 844 }], ['1440', { width: 1440, height: 900 }]] as const) {
  test(`coach ${label} px : la séance faite, touchée dans la conversation, ouvre le retour, le réalisé en premier`, async ({ browser }) => {
    const coach = await as(browser, /Marine Roy/, viewport);
    const camille = await as(browser, /Camille Laurent/, { width: 390, height: 844 });
    const title = `Footing retour ${label} ${Date.now().toString().slice(-5)}`;

    await coach.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${today()}&sport=running&titre=${encodeURIComponent(title)}&notation=${encodeURIComponent("45' Z2")}`);
    await coach.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await coach.waitForURL(/\/workouts\/[0-9a-f-]{36}\?notice=saved/);
    const sid = /\/workouts\/([0-9a-f-]{36})/.exec(coach.url())![1]!;
    await coach.getByRole('button', { name: 'Publier pour Camille' }).click();
    await coach.waitForURL(/notice=published/);

    await camille.goto(`/athlete/${WS_A}/workouts/${sid}/feedback`);
    await camille.locator('#state-completed').check();
    await camille.locator('#duration').fill('42');
    await camille.locator('#distance').fill('7,1');
    await camille.locator('#comment').fill('Jambes lourdes au début.');
    await camille.getByRole('button', { name: 'Envoyer le retour' }).click();
    await camille.waitForURL(/notice=sent/);

    // Dans la conversation, le titre de la séance mène au retour, plus à la séance prévue.
    await coach.goto(`/coach/${WS_A}/messages/${CAMILLE}`);
    const link = coach.getByRole('log', { name: 'Messages' }).getByRole('link', { name: new RegExp(title) });
    await expect(link).toHaveAttribute('href', new RegExp(`/coach/${WS_A}/review/[0-9a-f-]{36}\\?from=messages$`));
    await link.click();
    await coach.waitForURL(/\/review\/[0-9a-f-]{36}\?from=messages/);

    // Le réalisé d’abord, avec le prévu en repère ; le prévu complet replié dessous.
    const done = coach.getByRole('heading', { name: 'Fait par Camille' });
    const planned = coach.getByRole('heading', { name: 'Prévu', exact: true });
    await expect(done).toBeVisible();
    await expect(planned).toBeVisible();
    // Téléphone : le réalisé au-dessus ; ordinateur : à gauche, le prévu en regard.
    const [a, b] = [(await done.boundingBox())!, (await planned.boundingBox())!];
    expect(label === '390' ? a.y < b.y : a.x < b.x).toBe(true);
    const declared = coach.locator('section[aria-labelledby="declared"]');
    await expect(declared).toContainText('42');
    // Face au prévu : chaque mesure avec son repère et l’écart.
    const vs = declared.getByRole('region', { name: 'Face au prévu' });
    await expect(vs).toContainText('prévu 45 min');
    await expect(vs).toContainText('−3 min');
    await expect(vs).toContainText('Allure moyenne');
    await expect(declared).toContainText('7,1');
    await expect(declared).toContainText('5:55');
    await expect(declared).toContainText('Jambes lourdes au début.');
    const details = coach.locator('section[aria-labelledby="planned"] details');
    await expect(details).not.toHaveAttribute('open', '');
    await expect(details.locator('summary')).toContainText(`${title} · 45 min`);
    expect(await overflow(coach)).toBe(0);
    await shot(coach, `retour-depuis-messages-${label}`);
    await details.locator('summary').click();
    await expect(details).toHaveAttribute('open', '');

    // Le lien de retour ramène à la conversation.
    await coach.getByRole('link', { name: 'Conversation avec Camille' }).click();
    await coach.waitForURL(new RegExp(`/coach/${WS_A}/messages/${CAMILLE}$`));
  });
}
