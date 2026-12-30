// Plusieurs captures côte à côte dans une image. Usage : node scripts/mesure/planche.mjs <sortie.png> <hauteur> <titre=image.png…>
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [out, height, ...items] = process.argv.slice(2);
const html = `<body style="margin:0;padding:24px;display:flex;gap:28px;align-items:flex-start;background:#d9dbd6;font:600 20px system-ui;width:max-content">${items.map((x) => {
  const i = x.lastIndexOf('='); return `<figure style="margin:0"><figcaption style="padding:0 0 10px">${x.slice(0, i)}</figcaption><img style="height:${height}px;display:block;border-radius:10px;box-shadow:0 2px 10px #0003" src="data:image/png;base64,${fs.readFileSync(x.slice(i + 1)).toString('base64')}"></figure>`;
}).join('')}</body>`;
const b = await chromium.launch(); const p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' });
await p.locator('body').screenshot({ path: out }); await b.close();
