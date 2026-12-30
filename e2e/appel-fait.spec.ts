import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-248 · L’appel de bienvenue se passe hors de l’app (téléphone, salle) : le coach dit lui-même « Fait », sur ordinateur
 * comme sur téléphone, et la tâche quitte son accueil.
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const ORIGIN = `http://localhost:${Number(process.env.E2E_PORT) || 3100}`;
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

async function as(browser: Browser, who: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const p = await context.newPage();
  await p.goto('/demo');
  await p.getByRole('button', { name: new RegExp(who) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return p;
}

/** Ouvre la ligne de Noah dans « Qui a besoin de toi » (derrière « Voir les autres » s’il y a du monde). */
async function noahLine(p: Page) {
  const list = p.getByRole('region', { name: /^Qui a besoin de toi/ });
  const more = list.getByRole('button', { name: /^Voir (les \d+ autres|le suivant)/ });
  if (await more.isVisible()) await more.click();
  const line = list.getByRole('button', { expanded: false }).filter({ hasText: 'Noah Dubois' }).first();
  if (await line.isVisible()) await line.click();
}

test('appel de bienvenue fait hors de l’app : « Fait » range la tâche', async ({ browser }) => {
  // Noah envoie son questionnaire : l’appel de bienvenue apparaît chez son coach.
  const noah = await as(browser, 'Noah Dubois', { width: 390, height: 844 });
  const r = await noah.request.put(`/api/v1/workspaces/${WS_A}/athlete-profile`, {
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: ORIGIN },
    data: { sport: 'running', practiceStatus: 'resumed', breakLength: '6to12m', resumedSince: '1to3m', experience: '1to3', weeklySessions: '2to3', longestRecent: '45to60', level: 'intermediate', mainGoal: 'Courir un 10 km' },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);

  const coach = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/planning`);
  // Une ligne par élève : toucher celle de Noah montre ce qui l’attend.
  await noahLine(coach);
  const done = coach.getByRole('button', { name: 'Fait : Planifier l’appel de bienvenue · Noah Dubois' });
  await expect(done).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Planifier l’appel : Planifier l’appel de bienvenue · Noah Dubois' })).toBeVisible();
  // D-254 : pas de dépliage ; « Plus tard » et « Annuler » à droite, toucher le titre ouvre le dossier.
  await expect(coach.getByLabel('Plus tard : Planifier l’appel de bienvenue · Noah Dubois')).toBeVisible();
  await expect(coach.getByRole('button', { name: 'Annuler : Planifier l’appel de bienvenue · Noah Dubois' })).toBeVisible();
  await expect(coach.getByRole('link', { name: /Planifier l’appel de bienvenue · Noah Dubois/ })).toHaveAttribute('href', /athletes\//);
  await shot(coach, 'appel-fait-390');
  await done.click();
  await expect(coach.getByText('Planifier l’appel de bienvenue · Noah Dubois')).toHaveCount(0);
  // Rechargée, la page ne la montre plus : rangée pour de bon.
  await coach.reload();
  await noahLine(coach);
  await expect(coach.getByText('Planifier l’appel de bienvenue · Noah Dubois')).toHaveCount(0);
});
