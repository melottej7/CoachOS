import { expect, test, type Browser, type Page, type Request } from '@playwright/test';

/**
 * D-213 · « Mon cycle » : l’élève règle son carnet sur son téléphone, note son ressenti et prévient son coach. Le coach
 * voit « Pas de grosse séance » ces jours-là (calendrier, éditeur), jamais la raison. Aucune donnée du carnet ne quitte
 * le téléphone : seules des dates partent. Élève à 390 px, coach à 1440 px (et l’inverse pour la mise en page).
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}
const iso = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });
const plus = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const monday = (date: string) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

test('l’élève suit son cycle sur son téléphone ; le coach ne voit que « Pas de grosse séance »', async ({ browser }) => {
  // Élève : tout ce qui part vers le serveur est relevé.
  const camille = await as(browser, 'Camille Laurent', { width: 390, height: 844 });
  const sent: Request[] = [];
  camille.on('request', (r) => { if (r.method() !== 'GET') sent.push(r); });

  await camille.goto(`/athlete/${WS_A}/schedule`);
  await expect(camille.getByRole('heading', { name: 'Jours sans grosse séance' })).toBeVisible();
  await camille.getByRole('link', { name: 'Mon cycle' }).click();
  await camille.waitForURL(/\/cycle$/);
  await expect(camille.getByText('Ton carnet reste sur ce téléphone')).toBeVisible();

  // Dernières règles il y a 26 jours, cycle de 28 : prochaines règles dans 2 jours ; jours difficiles : 1er et 2e jour.
  await camille.getByLabel('Premier jour de tes dernières règles').fill(plus(-26));
  await camille.getByRole('button', { name: 'Commencer mon carnet' }).click();
  await expect(camille.getByText('Ton carnet est prêt. Il reste sur ce téléphone.')).toBeVisible();
  await expect(camille.getByRole('heading', { name: /^Prochaines règles vers le/ })).toBeVisible();
  await expect(camille.getByText('Jour 27 de ton cycle')).toBeVisible();

  // Ressenti du jour : gardé sur ce téléphone.
  // L’en-tête fixe recouvre parfois la pastille après défilement : clic envoyé à la case elle-même.
  await camille.getByRole('group', { name: /Ce que tu ressens/ }).getByRole('checkbox', { name: 'Fatigue' }).dispatchEvent('click');
  await expect(camille.getByRole('group', { name: /Ce que tu ressens/ }).getByRole('checkbox', { name: 'Fatigue' })).toBeChecked();
  const stored = await camille.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('coachos:cycle:')).map((k) => localStorage.getItem(k)).join(''));
  expect(stored).toContain('"fatigue"');

  // Prévenir son coach : ses jours difficiles des six semaines (deux cycles, deux jours chacun) partent, sans raison.
  const flagged = camille.waitForResponse((r) => r.url().endsWith('/day-flags') && r.status() === 200);
  await camille.getByRole('checkbox', { name: /^Signaler mes jours difficiles à mon coach/ }).dispatchEvent('click');
  await flagged;
  const list = camille.getByRole('list', { name: 'Jours signalés à ton coach' });
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(list).toContainText('Pas de grosse séance');
  expect(await overflow(camille)).toBe(0);
  await shot(camille, 'mon-cycle-eleve-390');

  // Rien du carnet n’a quitté le téléphone : des dates seulement.
  const bodies = sent.map((r) => ({ url: new URL(r.url()).pathname, body: r.postData() ?? '' }));
  for (const b of bodies) {
    expect(b.body).not.toMatch(/fatigue|cycle|regles|règles|hormonal|flow|symptom/i);
    if (b.url.endsWith('/day-flags')) expect(Object.keys(JSON.parse(b.body)).sort()).toEqual(['add', 'remove']);
  }
  expect(bodies.some((b) => b.url.endsWith('/day-flags'))).toBe(true);

  // Dans son programme : ses jours difficiles de la semaine, lus dans le carnet.
  await camille.goto(`/athlete/${WS_A}/schedule?week=${monday(plus(2))}`);
  await expect(camille.getByText(/jours difficiles : /)).toBeVisible();

  // Coach : bandeau, repère sur le jour, rien sur la raison.
  const marine = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await marine.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${monday(plus(2))}`);
  await expect(marine.getByText(/Camille a signalé 4 jours « pas de grosse séance »/)).toBeVisible();
  await expect(marine.locator(`[data-day="${plus(2)}"][data-flagged]`)).toContainText('Pas de grosse séance');
  await expect(marine.locator('main')).not.toContainText(/cycle|règles/i);
  expect(await overflow(marine)).toBe(0);
  await shot(marine, 'mon-cycle-coach-1440');

  // Éditeur de séance : la date choisie est signalée.
  await marine.goto(`/coach/${WS_A}/athletes/${CAMILLE}/workouts/new?date=${plus(2)}`);
  await expect(marine.locator('[data-flagged-day]')).toHaveText('Camille a signalé ce jour : pas de grosse séance.');

  // Le coach à 390 px : le repère reste lisible, sans défilement horizontal.
  await marine.setViewportSize({ width: 390, height: 844 });
  await marine.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${monday(plus(2))}`);
  await expect(marine.locator(`[data-day="${plus(2)}"][data-flagged]`)).toBeVisible();
  expect(await overflow(marine)).toBe(0);

  // L’élève à 1440 px, puis coupe le partage : les jours disparaissent chez le coach.
  await camille.setViewportSize({ width: 1440, height: 900 });
  await camille.goto(`/athlete/${WS_A}/cycle`);
  expect(await overflow(camille)).toBe(0);
  const off = camille.waitForResponse((r) => r.url().endsWith('/day-flags') && r.status() === 200);
  await camille.getByRole('checkbox', { name: /^Signaler mes jours difficiles à mon coach/ }).dispatchEvent('click');
  await off;
  await expect(camille.getByText('Aucun jour signalé à ton coach pour l’instant.')).toBeVisible();
  await marine.reload();
  await expect(marine.locator('[data-flagged]')).toHaveCount(0);

  // Un jour ajouté à la main (déplacement) : même repère chez le coach.
  await camille.goto(`/athlete/${WS_A}/schedule`);
  await camille.getByLabel('Ajouter un jour').fill(plus(5));
  await camille.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(camille.getByRole('list', { name: 'Jours signalés à ton coach' }).getByRole('listitem')).toHaveCount(1);
  await marine.goto(`/coach/${WS_A}/calendar?athlete=${CAMILLE}&week=${monday(plus(5))}`);
  await expect(marine.locator(`[data-day="${plus(5)}"][data-flagged]`)).toContainText('Pas de grosse séance');

  // Effacer le carnet : plus rien sur ce téléphone.
  await camille.goto(`/athlete/${WS_A}/cycle`);
  camille.once('dialog', (d) => void d.accept());
  await camille.getByRole('button', { name: 'Effacer mon carnet' }).click();
  await expect(camille.getByText('Ton carnet est effacé de ce téléphone.')).toBeVisible();
  expect(await camille.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('coachos:cycle:')).map((k) => localStorage.getItem(k)).join(''))).not.toContain('carnet":{');
});
