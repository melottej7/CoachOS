import { expect, test, type Browser, type Page } from './contextes';

/**
 * Décision 2026-12-30-bilan-approfondi · « Pour aller plus loin ». Inès arrive par le lien de l’espace (390 px), envoie l’essentiel, puis répond à la
 * suite : un marathon déjà couru, une course en vue juste avant l’objectif, ses mots. Son coach (1440 px) lit ce qu’il y a
 * à creuser, met la course au calendrier et complète en entretien ; il relit au téléphone. Photos si SHOTS est défini.
 */

const WS_B = '10000000-0000-4000-8000-00000000000b';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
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
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test('« Pour aller plus loin » : élève au téléphone, puis coach en entretien', async ({ browser }) => {
  const year = new Date().getFullYear() - 1;
  // Une élève neuve : les autres parcours partagent la base et comptent sur les élèves de démonstration.
  const hugo = await as(browser, 'Hugo Petit', DESKTOP);
  await hugo.goto(`/coach/${WS_B}/athletes`);
  const link = hugo.locator('#join-link');
  const create = hugo.getByRole('button', { name: 'Créer le lien' });
  await expect(create.or(link)).toBeVisible();
  if (await create.isVisible()) await create.click();
  await expect(link).toHaveValue(/rejoindre/);
  const context = await browser.newContext({ viewport: PHONE, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  const ines = await context.newPage();
  await ines.goto(await link.inputValue());
  await ines.locator('#firstName').fill('Inès');
  await ines.locator('#lastName').fill('Suite');
  await ines.locator('#email').fill(`ines.${Date.now().toString(36)}@demo.coachos.test`);
  await ines.locator('#password').fill('motdepasse-ines');
  await ines.getByText(/J’ai lu la/).click();
  await ines.getByRole('button', { name: 'Créer mon compte et rejoindre' }).click();
  const answer = (name: RegExp) => ines.getByRole('button', { name }).click();
  const next = () => ines.getByRole('button', { name: /^(Suivant|Passer cette question)$/ }).click();
  const title = (name: RegExp | string) => expect(ines.getByRole('heading', { level: 2, name })).toBeVisible();

  // L’essentiel, à l’arrivée.
  await ines.waitForURL(new RegExp(`/athlete/${WS_B}/setup\\?first=1`));
  await answer(/^Course à pied/);
  await next();
  await answer(/^J’ai repris après un arrêt/);
  await answer(/^1 à 3 ans/);
  await answer(/^3 à 6 mois/);
  await answer(/^Depuis 1 à 3 mois/);
  await answer(/^2 ou 3 fois/);
  await answer(/^2 à 4 h/);
  await answer(/^45 minutes à 1 h/);
  await answer(/^Intermédiaire/);
  await answer(/^Je n’ai pas de repère/);
  await answer(/^4 à 6 h/);
  for (const d of ['Mar.', 'Jeu.', 'Dim.']) await ines.getByRole('checkbox', { name: d }).check();
  await next(); await next(); await next(); // jours, temps, matériel
  await ines.getByRole('radio', { name: /^Un objectif précis et daté/ }).check();
  await ines.getByRole('radio', { name: 'Marathon', exact: true }).check();
  await ines.locator('#bilan-goal-date').fill(inDays(110));
  await ines.locator('#bilan-goal-chrono').fill('3h30');
  await next();
  await answer(/^Sérieux/);
  await ines.getByRole('button', { name: 'Envoyer mon bilan à mon coach' }).click();

  // La suite s’ouvre d’elle-même, et peut attendre.
  await ines.waitForURL(/\/setup\/parcours\?first=1/);
  await expect(ines.getByText('Bilan envoyé à ton coach')).toBeVisible();
  await expect(ines.getByRole('link', { name: 'Plus tard' })).toBeVisible();
  await title('As-tu déjà participé à des courses ?');
  expect(await overflow(ines)).toBe(0);
  await shot(ines, 'approfondi-arrivee-390');
  await answer(/^Oui$/);
  // Une course incomplète se signale ; complète, elle passe.
  await ines.locator('#past-1-event').selectOption('marathon');
  await next();
  await expect(ines.getByText('Choisis l’année')).toBeVisible();
  await ines.locator('#past-1-year').selectOption(String(year));
  await ines.locator('#past-1-chrono').fill('4h05');
  await ines.locator('#past-1-name').fill('Marathon de Gand');
  expect(await overflow(ines)).toBe(0);
  await shot(ines, 'approfondi-courses-390');
  await next();
  await title(/plus grosse période/);
  await ines.getByRole('radio', { name: '6 à 10 h' }).check();
  await ines.getByRole('radio', { name: 'Il y a 1 à 3 ans' }).check();
  await next();
  await title(/Quels sports/);
  await ines.getByRole('checkbox', { name: 'Sport collectif' }).check();
  await ines.getByRole('radio', { name: '5 à 10 ans' }).check();
  await next();
  await title('As-tu déjà suivi un programme ?');
  await answer(/^Non, c’est la première fois/);
  await title(/Pourquoi t’étais-tu arrêté/);
  await ines.getByRole('checkbox', { name: 'Manque de temps' }).check();
  await next();
  await title('Pourquoi cet objectif compte pour toi ?');
  await ines.getByLabel('Avec tes mots').fill('Le courir avec ma sœur');
  await next();
  await title(/qu’est-ce qui compte le plus/);
  await answer(/^Battre un chrono/);
  // Marathon déjà cité : on ne redemande pas s’il a été fait.
  await title(/à quel point y crois-tu/);

  // Elle s’arrête, revient par son Profil : la reprise est à la bonne question.
  await expect(ines.getByText('Réponses enregistrées')).toBeVisible();
  await ines.goto(`/athlete/${WS_B}/today`);
  await ines.getByRole('link', { name: /Ton bilan : pour aller plus loin/ }).click();
  await title(/à quel point y crois-tu/);
  await ines.getByRole('radio', { name: '2', exact: true }).check();
  await next();
  await title('D’autres courses en vue ?');
  await answer(/^Ajouter une course/);
  await ines.locator('#next-1-name').fill('Semi de Namur');
  await ines.locator('#next-1-date').fill(inDays(100));
  await ines.locator('#next-1-event').selectOption('half');
  await next();
  await title('Toi, au quotidien');
  await ines.getByRole('radio', { name: '30 à 39 ans' }).check();
  await ines.getByRole('radio', { name: '5', exact: true }).check();
  await ines.locator('#weekly-km').fill('beaucoup');
  await next();
  await title('Toi, au quotidien');
  await expect(ines.getByText('Un nombre entier, par exemple 25')).toBeVisible();
  await ines.locator('#weekly-km').fill('25');
  expect(await overflow(ines)).toBe(0);
  await shot(ines, 'approfondi-quotidien-390');
  await next();
  await title('Ce qui te fait avancer');
  await ines.getByRole('checkbox', { name: 'Voir mes progrès' }).check();
  await ines.getByRole('checkbox', { name: 'Les imprévus' }).check();
  await ines.getByRole('radio', { name: 'Explique-moi le pourquoi' }).check();
  await next();
  await title('Tes réponses, avant de finir');
  await expect(ines.getByText(`Marathon de Gand · ${year} · 4 h 05`)).toBeVisible();
  expect(await overflow(ines)).toBe(0);
  await shot(ines, 'approfondi-recap-390');
  // Une ligne se modifie, puis on revient au récapitulatif.
  await ines.getByRole('button', { name: /^Confiance/ }).click();
  await ines.getByRole('radio', { name: '1, Pas vraiment' }).check();
  await next();
  await expect(ines.getByText('1 sur 5')).toBeVisible();
  await ines.getByRole('button', { name: 'Envoyer à mon coach' }).click();
  await ines.waitForURL(/\/setup\?notice=parcours/);
  await expect(ines.getByText('Réponses envoyées à ton coach')).toBeVisible();
  await expect(ines.getByRole('link', { name: /Pour aller plus loin/ })).toContainText('11 sur 11');
  await ines.goto(`/athlete/${WS_B}/today`);
  await expect(ines.getByRole('link', { name: /pour aller plus loin/i })).toHaveCount(0);

  // Coach, sur ordinateur : ce qu’il y a à creuser d’abord.
  await hugo.goto(`/coach/${WS_B}/athletes?q=${encodeURIComponent('Inès')}`);
  const file = await hugo.getByRole('link', { name: 'Inès Suite', exact: true }).getAttribute('href');
  const AID = /\/athletes\/([0-9a-f-]{36})/.exec(file!)![1]!;
  await hugo.goto(`/coach/${WS_B}/athletes/${AID}?onglet=bilan`);
  const section = hugo.getByRole('region', { name: 'Pour aller plus loin' });
  const dig = hugo.getByRole('region', { name: 'À creuser avec Inès' });
  await expect(dig.getByText(`Gros écart de chrono : vise 3 h 30, meilleur chrono 4 h 05 en ${year} (14 % de mieux). Prévois une étape.`)).toBeVisible();
  await expect(dig.getByText(/Souhaite 5 séances par semaine, en fait 2 ou 3 aujourd’hui et a 3 jours disponibles/)).toBeVisible();
  await expect(dig.getByText(/« Semi de Namur » tombe 10 jours avant l’objectif/)).toBeVisible();
  await expect(section.getByText('« Le courir avec ma sœur »')).toBeVisible();
  expect(await overflow(hugo)).toBe(0);
  await shot(hugo, 'approfondi-coach-1440');
  await section.getByRole('button', { name: 'Ajouter au calendrier : Semi de Namur' }).click();
  await expect(section.getByText('Au calendrier', { exact: true })).toBeVisible({ timeout: 30_000 });

  // Entretien : à la troisième personne, marqué « entretien ».
  await section.getByRole('link', { name: 'Poser ces questions' }).click();
  await hugo.waitForURL(/\/bilan\/parcours$/);
  await expect(hugo.getByRole('heading', { level: 2, name: 'Réponses · Inès' })).toBeVisible();
  await hugo.getByRole('button', { name: /^Confiance/ }).click();
  await expect(hugo.getByRole('heading', { level: 2, name: 'À quel point Inès y croit ?' })).toBeVisible();
  await hugo.getByRole('radio', { name: '4', exact: true }).check();
  await hugo.getByRole('button', { name: 'Suivant' }).click();
  await shot(hugo, 'approfondi-entretien-1440');
  await hugo.getByRole('button', { name: 'Terminer' }).click();
  await hugo.waitForURL(/onglet=bilan&notice=parcours/);
  await expect(hugo.getByText('4 sur 5')).toContainText('Entretien');

  const phone = await as(browser, 'Hugo Petit', PHONE);
  await phone.goto(`/coach/${WS_B}/athletes/${AID}?onglet=bilan`);
  await expect(phone.getByRole('heading', { name: 'À creuser avec Inès' })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await shot(phone, 'approfondi-coach-390');

  // Élève sur ordinateur : elle retrouve ses réponses et celle de l’entretien.
  const big = ines;
  await big.setViewportSize(DESKTOP);
  await big.goto(`/athlete/${WS_B}/setup/parcours`);
  await expect(big.getByText('4 sur 5')).toBeVisible();
  expect(await overflow(big)).toBe(0);
  await shot(big, 'approfondi-eleve-1440');
});
