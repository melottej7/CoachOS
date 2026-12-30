// Deux versions côte à côte, visitées en alternance : la charge du Mac pèse pareil sur les deux.
// Usage : node scripts/mesure/comparer.mjs [écrans]   (avant : port 3301 ; après : port 3300)
import { chromium } from '@playwright/test';
const WS = '10000000-0000-4000-8000-00000000000a', CAMILLE = '20000000-0000-4000-8000-000000000001';
const SITES = { avant: 'http://localhost:3301', apres: 'http://localhost:3300' };
const PAGES = { aujourdhui: ['Camille Laurent', `/athlete/${WS}/today`], accueil: ['Marine Roy', `/coach/${WS}/planning`], messages: ['Marine Roy', `/coach/${WS}/messages`], calendrier: ['Marine Roy', `/coach/${WS}/calendar?athlete=${CAMILLE}`] };
const only = process.argv[2]?.split(',') ?? Object.keys(PAGES);
const TURNS = Number(process.env.TOURS ?? 7);
const browser = await chromium.launch();
const median = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
const rows = [];
for (const name of only) {
  const [who, url] = PAGES[name]; const pages = {}; const seen = { avant: [], apres: [] };
  for (const [k, base] of Object.entries(SITES)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-BE' });
    await ctx.addInitScript(() => { window.__l = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__l = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); });
    const p = await ctx.newPage(); await p.goto(`${base}/demo`); await p.getByRole('button', { name: new RegExp(who) }).click(); await p.waitForURL((u) => !u.pathname.startsWith('/demo'));
    const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: 1179648, uploadThroughput: 393216 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    pages[k] = p; await p.goto(base + url, { waitUntil: 'load' });
  }
  for (let i = 0; i < TURNS; i++) for (const k of i % 2 ? ['apres', 'avant'] : ['avant', 'apres']) {
    const p = pages[k]; await p.goto(SITES[k] + url, { waitUntil: 'load' }); await p.waitForTimeout(250);
    seen[k].push(await p.evaluate(() => ({ lcp: window.__l, ttfb: performance.getEntriesByType('navigation')[0].responseStart })));
  }
  rows.push({ ecran: name, 'LCP avant': Math.round(median(seen.avant.map((x) => x.lcp))), 'LCP après': Math.round(median(seen.apres.map((x) => x.lcp))), 'serveur avant': Math.round(median(seen.avant.map((x) => x.ttfb))), 'serveur après': Math.round(median(seen.apres.map((x) => x.ttfb))) });
  for (const p of Object.values(pages)) await p.context().close();
}
await browser.close(); console.table(rows);
