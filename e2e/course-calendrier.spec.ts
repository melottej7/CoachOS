import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-257 · « Ajouter une course dans le calendrier doit être facile » : trois champs (nom, date, sport) depuis la semaine
 * de l’élève, et « Une course ce jour-là ? » depuis « Ajouter » d’un jour. La course s’affiche sur son jour. 1440 et 390 px.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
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
/** Un jour à `days` d’aujourd’hui, à Bruxelles (AAAA-MM-JJ). */
const dayIn = (days: number) => new Date(Date.now() + days * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`course au calendrier à ${viewport.width} px : trois champs, puis sur son jour`, async ({ browser }) => {
    const p = await as(browser, 'Marine Roy', viewport);
    const date = dayIn(viewport.width === 1440 ? 16 : 23);
    const name = `10 km de Namur en moins de 50 min (${viewport.width})`;
    await p.goto(`/coach/${WS_A}/calendar?athlete=${NOAH}`);
    // L’essentiel d’abord : au téléphone, course, programme et copies sont repliés en une ligne.
    if (viewport.width < 560) await p.getByText('Course, programme, copier la semaine').click();
    // D-259 : un programme se crée aussi depuis la semaine de l’élève.
    await expect(p.getByRole('link', { name: 'Nouveau programme' })).toHaveAttribute('href', `/coach/${WS_A}/athletes/${NOAH}/creer-programme`);

    await p.getByText('Ajouter une course', { exact: true }).click();
    const form = p.getByRole('form', { name: 'Ajouter une course' });
    await expect(form).toBeVisible();
    // Le petit formulaire reste dans l’écran, même au téléphone.
    const box = (await form.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    await form.getByLabel('Nom de la course').fill(name);
    await form.getByLabel('Date').fill(date);
    await shot(p, `course-formulaire-${viewport.width}`);
    await form.getByRole('button', { name: 'Ajouter la course' }).click();

    // La page passe à la semaine de la course ; la course est sur son jour.
    const race = p.locator(`li[data-day="${date}"]`).getByRole('link', { name: new RegExp(`^Course : ${name.replace(/[()]/g, '\\$&')}`) });
    await expect(race).toBeVisible();
    expect(await overflow(p)).toBe(0);
    await shot(p, `course-calendrier-${viewport.width}`);

    // Même semaine dans le dossier de l’élève.
    await p.goto(`/coach/${WS_A}/athletes/${NOAH}?semaine=${date}`);
    await expect(p.getByRole('region', { name: 'Semaine de Noah' }).getByRole('link', { name: new RegExp(`^Course : `) })).toHaveCount(1);
  });
}

test('« Une course ce jour-là ? » depuis « Ajouter » d’un jour : la date est déjà la bonne', async ({ browser }) => {
  const p = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  const date = dayIn(30);
  await p.goto(`/coach/${WS_A}/athletes/${NOAH}/workouts/new?date=${date}`);
  await expect(p.getByText('Une course ce jour-là ?')).toBeVisible();
  await p.getByText('Ajouter une course', { exact: true }).click();
  const form = p.getByRole('form', { name: 'Ajouter une course' });
  await expect(form.getByLabel('Date')).toHaveValue(date);
  await form.getByLabel('Nom de la course').fill('Trail des Crêtes');
  await form.getByRole('button', { name: 'Ajouter la course' }).click();
  await p.waitForURL(/\/calendar\?athlete=.*&week=/);
  await expect(p.locator(`li[data-day="${date}"]`).getByRole('link', { name: /^Course : Trail des Crêtes/ })).toBeVisible();
});
