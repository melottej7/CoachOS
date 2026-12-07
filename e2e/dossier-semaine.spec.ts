import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * D-256 · Retour du fondateur : « on est sur la page principale et on ne voit pas la semaine de l’élève ». La vue d’ensemble
 * du dossier s’ouvre sur la semaine de l’élève (la grille du calendrier), avec semaine précédente et suivante. Coach à 1440 et 390 px.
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

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`dossier de l’élève à ${viewport.width} px : sa semaine en tête de la vue d’ensemble`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    await p.goto(`/coach/${WS_A}/athletes/${CAMILLE}`);

    const week = p.getByRole('region', { name: 'Semaine de Camille' });
    await expect(week).toBeVisible();
    // Sept jours, chacun avec son « Ajouter » ; entre les flèches « Cette semaine » est écrit, pas un bouton (D-269).
    await expect(week.getByRole('link', { name: /^Ajouter une séance le / })).toHaveCount(7);
    await expect(week.getByTestId('semaine-affichee')).toContainText('Cette semaine');
    await expect(week.getByRole('link', { name: 'Revenir à cette semaine' })).toHaveCount(0);
    await expect(week.getByRole('link', { name: 'Calendrier' })).toHaveAttribute('href', new RegExp(`/calendar\\?athlete=${CAMILLE}&week=`));
    // L’ancienne liste « Prochaines séances » laisse la place à la semaine.
    await expect(p.getByRole('heading', { name: 'Prochaines séances' })).toHaveCount(0);
    expect(await overflow(p)).toBe(0);
    await shot(p, `dossier-semaine-${viewport.width}`);

    // Semaine suivante, puis retour à cette semaine : on reste sur la vue d’ensemble, la semaine sous les yeux.
    await week.getByRole('link', { name: 'Semaine suivante' }).click();
    await p.waitForURL(/semaine=\d{4}-\d{2}-\d{2}#sa-semaine/);
    await expect(week.getByTestId('semaine-affichee')).toContainText('Semaine prochaine');
    await expect(week.getByRole('link', { name: /^Ajouter une séance le / })).toHaveCount(7);
    await week.getByRole('link', { name: 'Revenir à cette semaine' }).click();
    await expect(week.getByRole('link', { name: 'Revenir à cette semaine' })).toHaveCount(0);
    await expect(week.getByTestId('semaine-affichee')).toContainText('Cette semaine');
  });
}
