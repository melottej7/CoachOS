import { expect, test, type Browser, type Page } from './contextes';

/**
 * D-212 · Journée réelle (plan D-200, étape 2) : un « En partie » ou un « Pas faite » dit pourquoi en un toucher,
 * le coach le lit dès la file et ne se voit plus proposer « Bravo ! ». Élève sur téléphone (390 px), coach sur
 * ordinateur (1440 px). Le sport habituel proposé pour une nouvelle séance se vérifie dans aa-fluidite (D-278).
 */
const WS_A = '10000000-0000-4000-8000-00000000000a';
const NOAH = '20000000-0000-4000-8000-000000000002';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

async function as(browser: Browser, name: RegExp, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const page = await context.newPage();
  await page.goto('/demo');
  await page.getByRole('button', { name }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}

test('élève : « Pas faite » attend quand on touche une raison, « En partie » part avec ce qui a changé et pourquoi', async ({ browser }) => {
  const n = await as(browser, /Noah Dubois/, PHONE);
  await n.goto(`/athlete/${WS_A}/today`);
  await expect(n.getByRole('heading', { name: 'Sortie souple' })).toBeVisible();

  // « Pas faite » : toucher une raison arrête le compte à rebours ; rien ne part sans « Envoyer ».
  await n.getByRole('button', { name: 'Pas faite', exact: true }).click();
  await expect(n.getByText(/Envoi à ton coach dans \d s/)).toBeVisible();
  await n.getByRole('checkbox', { name: 'Fatigue' }).check();
  await expect(n.getByText('Touche « Envoyer » quand c’est bon.')).toBeVisible();
  await n.waitForTimeout(6000);
  await expect(n.getByText('Retour envoyé')).toHaveCount(0);
  await expect(n.getByRole('button', { name: 'Envoyer', exact: true })).toBeVisible();
  await n.getByRole('button', { name: 'Annuler', exact: true }).click();

  // « En partie » : ce qui a changé et pourquoi, puis le ressenti envoie.
  await n.getByRole('button', { name: 'En partie', exact: true }).click();
  await n.getByRole('checkbox', { name: 'Plus courte' }).check();
  await n.getByRole('checkbox', { name: 'Manque de temps' }).check();
  await n.getByRole('button', { name: 'Moyen', exact: true }).click();
  await expect(n.getByText('Retour envoyé')).toBeVisible();
  await expect(n.getByText('En partie · Moyen', { exact: true })).toBeVisible();
});

test('coach : la raison se lit dans la file, les réponses rapides suivent l’état', async ({ browser }) => {
  const c = await as(browser, /Marine Roy/, DESKTOP);
  await c.goto(`/coach/${WS_A}/review`);
  const row = c.getByRole('link', { name: /Noah Dubois · Sortie souple/ });
  await expect(row).toContainText('En partie · plus courte · manque de temps · effort 6/10');
  await row.click();
  await expect(c.getByRole('heading', { name: 'Retour de Noah' })).toBeVisible();
  // Décision 2026-12-13-reponse-et-retour-lisibles : les réponses rapides sont repliées sous le champ.
  await c.getByRole('button', { name: 'Réponses rapides' }).click();
  // Jamais « Bravo ! » sous une séance faite en partie ; la raison est connue, donc pas de « Qu’est-ce qui… ».
  await expect(c.getByRole('button', { name: /^Bravo/ })).toHaveCount(0);
  await expect(c.getByRole('button', { name: /^Qu’est-ce qui/ })).toHaveCount(0);
  await c.getByRole('button', { name: 'Pas de souci, j’adapte la suite.' }).click();
  await c.getByRole('button', { name: 'Envoyer et traiter' }).click();
  await expect(c.getByText(/voici le suivant|plus aucun retour à traiter/)).toBeVisible();

  // L’élève lit la réponse dans ses échanges.
  const n = await as(browser, /Noah Dubois/, PHONE);
  await n.goto(`/athlete/${WS_A}/messages/coach`);
  await expect(n.getByText('Pas de souci, j’adapte la suite.')).toBeVisible();
});

// D-215 · choix du fondateur : la sensation à côté de la zone sans VMA ni FTP ; le prénom du coach dans les échanges.
test('sans FTP, la zone porte sa sensation ; l’élève lit « Marine · Atelier Endurance » dans ses échanges', async ({ browser }) => {
  const c = await as(browser, /Marine Roy/, DESKTOP);
  const notation = encodeURIComponent("15' Z1 + 3×(8' Z3 + R4') + 10' Z1");
  await c.goto(`/coach/${WS_A}/athletes/${NOAH}/workouts/new?date=2026-12-30&sport=cycling&titre=Tempo&notation=${notation}`);
  await c.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await c.waitForURL(/notice=saved/);
  await c.getByRole('button', { name: 'Publier pour Noah' }).click();
  await expect(c.getByText('Sensation : tu parles par bouts de phrase')).toBeVisible();
  const sid = c.url().match(/workouts\/([0-9a-f-]{36})/)![1];

  const n = await as(browser, /Noah Dubois/, PHONE);
  await n.goto(`/athlete/${WS_A}/workouts/${sid}`);
  await expect(n.getByText('Sensation : tu parles par bouts de phrase')).toBeVisible();
  await expect(n.getByText('Sensation : très facile').first()).toBeVisible();
  await n.goto(`/athlete/${WS_A}/messages/coach`);
  await expect(n.getByRole('heading', { name: 'Marine · Atelier Endurance' })).toBeVisible();
});
