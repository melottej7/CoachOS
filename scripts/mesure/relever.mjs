// Relevé d’un écran : temps (téléphone moyen, 4G), échanges avec la base, poids, quantité de texte, captures.
// Usage : node scripts/mesure/relever.mjs avant|apres   (serveur : bash scripts/mesure/servir.sh)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const phase = process.argv[2] ?? 'avant';
const only = process.argv[3];
const BASE = process.env.BASE ?? 'http://localhost:3300';
const WS = '10000000-0000-4000-8000-00000000000a';
const CAMILLE = '20000000-0000-4000-8000-000000000001';
const out = path.resolve('.data/mesure', phase);
fs.mkdirSync(out, { recursive: true });

const ATHLETE = [['aujourdhui', `/athlete/${WS}/today`], ['programme', `/athlete/${WS}/schedule`], ['echanges', `/athlete/${WS}/messages`], ['progression', `/athlete/${WS}/progress`], ['profil', `/athlete/${WS}/setup`], ['zones', `/athlete/${WS}/zones`]];
const COACH = [['accueil', `/coach/${WS}/planning`], ['messages', `/coach/${WS}/messages`], ['conversation', `/coach/${WS}/messages/${CAMILLE}`], ['calendrier', `/coach/${WS}/calendar`], ['calendrier-eleve', `/coach/${WS}/calendar?athlete=${CAMILLE}`], ['eleves', `/coach/${WS}/athletes`], ['dossier', `/coach/${WS}/athletes/${CAMILLE}`], ['retour', null], ['editeur-nouveau', `/coach/${WS}/athletes/${CAMILLE}/workouts/new`], ['editeur-modif', 'edit'], ['bibliotheque', `/coach/${WS}/library`], ['bibliotheque-coachos', `/coach/${WS}/library#coachos`], ['stats-eleve', `/coach/${WS}/athletes/${CAMILLE}?onglet=progression`], ['parametres', `/coach/${WS}/settings`], ['a-preparer', `/coach/${WS}/to-plan`]];
const SIZES = { 390: { width: 390, height: 844 }, 1440: { width: 1440, height: 900 } };

const browser = await chromium.launch();
async function as(name, size) {
  const ctx = await browser.newContext({ viewport: SIZES[size], deviceScaleFactor: size === 390 ? 2 : 1, locale: 'fr-BE', timezoneId: 'Europe/Brussels', colorScheme: 'light', serviceWorkers: 'block', isMobile: size === 390, hasTouch: size === 390 });
  await ctx.addInitScript(() => {
    window.__m = { lcp: 0, cls: 0, el: '' };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__m.lcp = e.startTime; window.__m.el = (e.element?.tagName ?? '') + ' ' + (e.element?.textContent ?? '').slice(0, 40); } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/demo`);
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  return page;
}
/** Le premier retour à traiter (son adresse change à chaque base neuve). */
const firstReview = async (page) => { await page.goto(`${BASE}/coach/${WS}/review`); return page.locator('main a[href*="/review/"]').first().getAttribute('href'); };
/** Toujours la même séance de Camille, avec ses trois blocs, ouverte dans l’éditeur : sinon la mesure ne compare rien. */
const EDITED = 'VMA 10 × 400 m';
const someEdit = async (page) => {
  await page.goto(`${BASE}/coach/${WS}/calendar?athlete=${CAMILLE}`);
  const href = await page.locator('[data-workout]').filter({ hasText: EDITED }).locator('a[href*="/workouts/"]').first().getAttribute('href');
  return `${href.split('?')[0]}/edit`;
};
const count = async () => (await (await fetch(`${BASE}/api/mesure`)).json()).n;
const median = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];

async function measure(page, name, url, size) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  const slow = size === 390;
  if (slow) { // téléphone moyen : processeur 4 fois plus lent, 4G ordinaire
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const runs = [];
  for (let i = 0; i < (slow ? 3 : 1); i++) {
    let bytes = 0, js = 0; const types = new Map();
    const onR = (e) => types.set(e.requestId, e.type), onF = (e) => { bytes += e.encodedDataLength; if (types.get(e.requestId) === 'Script') js += e.encodedDataLength; };
    cdp.on('Network.responseReceived', onR); cdp.on('Network.loadingFinished', onF);
    await cdp.send('Network.clearBrowserCache');
    const before = await count();
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { ...window.__m, ttfb: n.responseStart - n.requestStart, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0 }; });
    runs.push({ ...m, bytes, js, db: (await count()) - before });
    cdp.off('Network.responseReceived', onR); cdp.off('Network.loadingFinished', onF);
  }
  if (slow) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }
  const text = await page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body;
    const vis = (el) => { if (!el.checkVisibility({ checkVisibilityCSS: true })) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[class*=visually],.sr-only'); };
    let words = 0, first = 0; const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const p = w.currentNode.parentElement; if (!p || ['SCRIPT', 'STYLE', 'OPTION'].includes(p.tagName) || !vis(p)) continue; const k = w.currentNode.textContent.trim().split(/\s+/).filter((t) => /[\p{L}\d]/u.test(t)).length; words += k; if (p.getBoundingClientRect().top < innerHeight) first += k; }
    const btn = [...main.querySelectorAll('a,button,input,select,summary')].filter(vis);
    return { words, first, controls: btn.length, screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(1) };
  });
  await page.screenshot({ path: path.join(out, `${name}-${size}.png`), fullPage: true });
  await page.screenshot({ path: path.join(out, `${name}-${size}-ecran.png`) });
  const r = { ecran: name, taille: size, ttfb: Math.round(median(runs.map((q) => q.ttfb))), fcp: Math.round(median(runs.map((q) => q.fcp))), lcp: Math.round(median(runs.map((q) => q.lcp))), cls: +Math.max(...runs.map((q) => q.cls)).toFixed(3), base: median(runs.map((q) => q.db)), ko: Math.round(median(runs.map((q) => q.bytes)) / 1024), js: Math.round(median(runs.map((q) => q.js)) / 1024), mots: text.words, 'mots 1er écran': text.first, commandes: text.controls, 'hauteurs d’écran': text.screens };
  return r;
}
const rows = [];
for (const size of [390, 1440]) {
  for (const [name, list] of [['Camille Laurent', ATHLETE], ['Marine Roy', COACH]]) {
    const page = await as(name, size);
    for (const [n, url] of list) if (!only || only.split(',').includes(n)) rows.push(await measure(page, n, url === 'edit' ? await someEdit(page) : url ?? await firstReview(page), size));
    await page.context().close();
  }
}
await browser.close();
console.table(rows);
fs.writeFileSync(path.join(out, 'mesures.json'), JSON.stringify(rows, null, 1));
