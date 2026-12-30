// Gestes de tous les jours : nombre de touchers, temps de réaction, retour en arrière (mêmes chemins avant et après).
// Usage : node scripts/mesure/gestes.mjs avant|apres   (serveur neuf : bash scripts/mesure/servir.sh)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const phase = process.argv[2] ?? 'avant';
const BASE = process.env.BASE ?? 'http://localhost:3300';
const WS = '10000000-0000-4000-8000-00000000000a';
const out = path.resolve('.data/mesure', phase); fs.mkdirSync(out, { recursive: true });
const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 };
const browser = await chromium.launch();
async function as(name, viewport) {
  const phone = viewport === PHONE;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, locale: 'fr-BE', timezoneId: 'Europe/Brussels', colorScheme: 'light', serviceWorkers: 'block', isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  await page.goto(`${BASE}/demo`);
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: 1179648, uploadThroughput: 393216 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  return page;
}
// Un toucher : compte 1, et mesure le temps jusqu’au premier changement visible de l’écran.
function hand(page) {
  const h = { n: 0, react: [], async tap(loc) {
    h.n++;
    await loc.scrollIntoViewIfNeeded();
    await page.evaluate(() => { window.__t = null; const mark = () => { if (window.__t && !window.__seen) window.__seen = performance.now() - window.__t; }; window.__seen = 0;
      window.__o?.disconnect(); window.__o = new MutationObserver(() => requestAnimationFrame(mark)); window.__o.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      addEventListener('click', () => { window.__t = performance.now(); }, { capture: true, once: true }); });
    await loc.click();
    const seen = await page.waitForFunction(() => window.__seen || 0, null, { timeout: 4000 }).then((x) => x.jsonValue()).catch(() => null); // page changée avant la mesure : rien à noter
    if (seen) h.react.push(Math.round(seen));
  } };
  return h;
}
const rows = [];
async function flow(name, viewport, who, steps) {
  const page = await as(who, viewport); const h = hand(page);
  const t = Date.now(); let note = '';
  try { note = (await steps(page, h, () => rows._start = Date.now())) ?? ''; } catch (e) { note = `ÉCHEC : ${String(e.message).split('\n')[0].slice(0, 110)}`; await page.screenshot({ path: path.join(out, `echec-${rows.length}.png`) }); }
  rows.push({ geste: name, touchers: h.n, 'réaction max (ms)': Math.max(0, ...h.react), 'durée machine (ms)': Date.now() - (rows._start ?? t), note }); rows._start = null;
  await page.context().close();
}
const has = async (l) => (await l.count()) > 0;

await flow('Élève : valider sa séance avec son ressenti', PHONE, 'Camille Laurent', async (p, h, start) => {
  await p.goto(`${BASE}/athlete/${WS}/today`); start();
  await h.tap(p.getByRole('button', { name: 'Faite', exact: true }).first());
  await h.tap(p.getByRole('button', { name: /^Difficile|^Dur$/ }).first());
  await p.getByText(/Bien noté|Retour envoyé|C’est envoyé/).first().waitFor();
});
await flow('Coach : répondre à un retour depuis l’Accueil', PHONE, 'Marine Roy', async (p, h, start) => {
  await p.goto(`${BASE}/coach/${WS}/planning`); start();
  const direct = p.getByRole('link', { name: /Lire et répondre|^Répondre : / }).or(p.getByRole('button', { name: /^Répondre/ })).first();
  await h.tap(direct);
  const field = p.locator('textarea:visible').first();
  if (!(await field.waitFor({ timeout: 2500 }).then(() => true, () => false))) await h.tap(p.getByRole('button', { name: /Répondre/ }).first());
  await field.fill('Bien vu, on garde ce rythme.');
  await h.tap(p.getByRole('button', { name: /Envoyer/ }).first());
  await p.waitForTimeout(600);
});
await flow('Coach : modifier une séance depuis le Calendrier', DESK, 'Marine Roy', async (p, h, start) => {
  await p.goto(`${BASE}/coach/${WS}/calendar?athlete=20000000-0000-4000-8000-000000000001`); start();
  await h.tap(p.locator('[data-workout] a[href*="/workouts/"]').last());
  const title = p.locator('#title, input[name=title]').first();
  if (!(await title.waitFor({ timeout: 2500 }).then(() => true, () => false))) await h.tap(p.getByRole('link', { name: /^Modifier/ }).or(p.getByRole('button', { name: /^Modifier/ })).first());
  await title.waitFor();
  await title.fill('Séance retouchée');
  await h.tap(p.getByRole('button', { name: /^Enregistrer|^Garder|^Publier/ }).first());
  await p.waitForTimeout(600);
});
await flow('Coach : retour en arrière, Élèves filtrés et descendus', DESK, 'Marine Roy', async (p, h, start) => {
  await p.goto(`${BASE}/coach/${WS}/athletes`); start();
  await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(200);
  const y = await p.evaluate(() => scrollY);
  await h.tap(p.locator('main a[href*="/athletes/40000000"]').nth(6));
  await p.waitForURL(/athletes\/4/); await p.waitForTimeout(400);
  await p.goBack(); await p.waitForTimeout(900);
  return `position ${y} → ${await p.evaluate(() => scrollY)}`;
});
await flow('Coach : retour en arrière, texte commencé dans un message', PHONE, 'Marine Roy', async (p, h, start) => {
  await p.goto(`${BASE}/coach/${WS}/messages/20000000-0000-4000-8000-000000000001`); start();
  await p.locator('textarea:visible').first().fill('Texte commencé');
  await p.goto(`${BASE}/coach/${WS}/planning`); await p.goto(`${BASE}/coach/${WS}/messages/20000000-0000-4000-8000-000000000001`); await p.waitForTimeout(900);
  return `retrouvé : « ${await p.locator('textarea:visible').first().inputValue()} »`;
});
await browser.close();
console.table(rows.map((r) => ({ ...r })));
fs.writeFileSync(path.join(out, 'gestes.json'), JSON.stringify(rows, null, 1));
