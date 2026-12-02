import { expect, test, type Browser, type Page } from './contextes';

/**
 * IA-5 (D-193) · En simulation : au téléphone (390 px), une photo envoyée depuis l’import de programme remplit le texte et
 * l’aperçu habituel prend la suite ; sur ordinateur (1440 px), « Proposer les consignes » d’un nouvel exercice donne un
 * texte « À relire » que le coach reprend dans le champ. Photos si SHOTS est défini.
 */

const WS_A = '10000000-0000-4000-8000-00000000000a';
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
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

test('photo d’un programme, puis consignes d’un exercice', async ({ browser }) => {
  const coach = await as(browser, 'Marine Roy', { width: 390, height: 844 });
  await coach.goto(`/coach/${WS_A}/library/import?mode=programme`);
  const files = coach.getByTestId('import-files');
  const jpg = { name: 'IMG_10.png', mimeType: 'image/png', buffer: PNG };
  await files.setInputFiles([jpg, { ...jpg, name: 'IMG_9.png' }]);
  await expect(coach.getByRole('list', { name: 'Fichiers à lire' }).getByRole('listitem')).toContainText(['IMG_9.png', 'IMG_10.png']); // rangés par numéro
  await coach.getByRole('button', { name: 'Retirer IMG_9.png' }).click();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'import-fichiers-390');
  await coach.getByRole('button', { name: 'Lire mon fichier' }).click();
  await expect(coach.getByText(/IA simulée : relis le texte et l’aperçu/)).toBeVisible();
  await expect(coach.locator('#pimp-text')).toHaveValue(/^S1\nLun · Footing 40' Z2/);
  await expect(coach.getByRole('heading', { name: 'Aperçu' })).toBeVisible();
  expect(await overflow(coach)).toBe(0);
  await shot(coach, 'import-photo-390');
  // Un texte déjà clair se lit sans IA et s’ajoute à la suite ; un fichier illisible est nommé, sans bloquer les autres.
  await coach.getByRole('button', { name: 'Effacer' }).click();
  await files.setInputFiles([
    { name: 'programme.txt', mimeType: 'text/plain', buffer: Buffer.from("S1\nMar · Footing 45' Z2\nJeu · Fractionné : 15' Z1 + 8×(200m Z5 + R200m) + 10' Z1") },
    { name: 'film.mp4', mimeType: 'video/mp4', buffer: Buffer.from('\0\0\0 ftypisom', 'latin1') },
  ]);
  await coach.getByRole('button', { name: 'Lire mes 2 fichiers' }).click();
  await expect(coach.getByText('« film.mp4 » : une vidéo ou un son ne se lit pas ici.')).toBeVisible();
  await expect(coach.locator('#pimp-text')).toHaveValue(/^S1\nMar · Footing 45' Z2/);
  await expect(coach.getByText('1 semaine · 2 séances')).toBeVisible();

  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  await desk.goto(`/coach/${WS_A}/exercises`);
  await desk.getByRole('button', { name: 'Nouvel exercice' }).click();
  const form = desk.getByRole('form', { name: 'Nouvel exercice' });
  await form.getByLabel('Nom').fill(`Squat sauté ${Date.now().toString(36)}`);
  await form.getByRole('button', { name: 'Proposer les consignes' }).click();
  await expect(form.getByText('À relire').first()).toBeVisible();
  await form.getByRole('button', { name: 'Reprendre dans les consignes' }).click();
  await expect(form.getByLabel('Consignes')).toHaveValue(/^• /);
  await expect(form.getByText('À relire')).toBeVisible();
  expect(await overflow(desk)).toBe(0);
  await shot(desk, 'consignes-1440');
});

test('sur ordinateur : longue capture coupée, photos allégées, fichiers glissés, Word lu sans IA (D-232)', async ({ browser }) => {
  const desk = await as(browser, 'Marine Roy', { width: 1440, height: 900 });
  // Une vraie capture de téléphone, très longue.
  const draw = await desk.context().newPage();
  await draw.setViewportSize({ width: 390, height: 2400 });
  await draw.setContent("<body style='background:#fff;font:20px sans-serif'><h1>Semaine 1</h1>" + "<p>Mardi · Footing 45 min Z2</p>".repeat(40));
  const tall = await draw.screenshot({ type: 'png' });
  await draw.close();
  await desk.goto(`/coach/${WS_A}/library/import?mode=programme`);
  const zone = desk.getByText('Tu peux aussi les glisser ou les coller ici.');
  await expect(zone).toBeVisible();

  const sent: string[] = [];
  await desk.route('**/ai-import', async (r) => {
    sent.push(r.request().postDataBuffer()!.toString('latin1'));
    await r.fulfill({ json: { suggestionId: '00000000-0000-4000-8000-000000000000', source: 'claude', status: 'ready', text: sent.length === 1 ? "S1\nMar · Footing 45' Z2" : "Jeu · Footing 50' Z2", note: '' } });
  });
  // Glisser : la même zone accepte un fichier déposé.
  const data = await desk.evaluateHandle((b64) => {
    const t = new DataTransfer();
    t.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'capture.png', { type: 'image/png' }));
    return t;
  }, tall.toString('base64'));
  await zone.dispatchEvent('drop', { dataTransfer: data });
  await expect(desk.getByRole('list', { name: 'Fichiers à lire' })).toContainText('capture.png');
  // Dix photos de plus : plusieurs envois, le texte se suit.
  await desk.getByTestId('import-files').setInputFiles(Array.from({ length: 10 }, (_, i) => ({ name: `photo-${i + 1}.png`, mimeType: 'image/png', buffer: PNG })));
  await shot(desk, 'import-fichiers-1440');
  await desk.getByRole('button', { name: 'Lire mes 11 fichiers' }).click();
  await expect(desk.getByText(/Recopié : relis le texte/)).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent.map((x) => x.split('name="part"').length - 1)).toEqual([8, 6]); // 4 morceaux de la capture et 10 photos
  expect(sent[0]).toContain('image/jpeg');
  expect(sent[1]).toContain('name="before"');
  await expect(desk.locator('#pimp-text')).toHaveValue("S1\nMar · Footing 45' Z2\nJeu · Footing 50' Z2");
  await expect(desk.getByText('1 semaine · 2 séances')).toBeVisible();
  expect(await overflow(desk)).toBe(0);
  await shot(desk, 'import-lu-1440');

  // Séances : un fichier sans texte est refusé avec la bonne porte.
  await desk.goto(`/coach/${WS_A}/library/import`);
  await desk.locator('input[type="file"]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: PNG });
  await expect(desk.getByText(/passe par « Un programme entier »/)).toBeVisible();
});
