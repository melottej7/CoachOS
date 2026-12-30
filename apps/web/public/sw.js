/*
 * CoachOS · lecture hors ligne de l’espace élève (CE-E-06, D-080).
 * Réseau d’abord, toujours : la page à jour est servie dès que le réseau répond, et gardée.
 * Sans réseau, la dernière version gardée de la page de l’élève s’affiche avec un bandeau « hors ligne ».
 * Seules les pages de l’élève (/athlete/…) et les fichiers de l’application sont gardés ; jamais l’API,
 * jamais l’espace coach. Tout est effacé à la déconnexion ou au changement d’identité.
 */
const PAGES = 'coachos-pages-v1';
const ASSETS = 'coachos-assets-v1';
const MAX_PAGES = 40;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== PAGES && k !== ASSETS) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function forgetPush() {
  try { const sub = await self.registration.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch { /* rien d’abonné ici */ }
}
const clearAll = () => Promise.all([caches.delete(PAGES), caches.delete(ASSETS)]);

const isAthletePage = (url) => /^\/athlete\/[^/]+\/(today|schedule|workouts|progress|coach|setup)(\/|$)/.test(url.pathname);

/** Garde une page de l’élève telle que reçue ; faux si la session n’est plus valable. */
async function keepPage(key, res) {
  if (res.redirected && /^\/(login|demo)\b/.test(new URL(res.url).pathname)) { await clearAll(); return false; }
  if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
    const body = await res.clone().text();
    const c = await caches.open(PAGES);
    await c.delete(key);
    await c.put(key, new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-saved-at': new Date().toISOString() } }));
  }
  return true;
}

self.addEventListener('message', (event) => {
  if (event.data === 'clear') event.waitUntil(clearAll());
  // D-179 : séances de la semaine gardées d’avance (consignes et animations sont dans la page), 16 au plus.
  if (event.data && event.data.type === 'coachos-keep' && Array.isArray(event.data.urls)) {
    event.waitUntil((async () => {
      for (const raw of event.data.urls.slice(0, 16)) {
        let url;
        try { url = new URL(raw, self.location.origin); } catch { continue; }
        if (url.origin !== self.location.origin || !isAthletePage(url)) continue;
        try { if (!(await keepPage(url.href, await fetch(url.href, { credentials: 'same-origin' })))) return; } catch { return; }
      }
      await trim(PAGES, MAX_PAGES);
    })());
  }
});
const isAsset = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/apple-touch-icon.png' || url.pathname === '/manifest.webmanifest';

const MAX_ASSETS = 200;
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
}

function offlinePage(html, savedAt) {
  const when = savedAt ? new Date(savedAt).toLocaleString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  const banner = `<div role="status" style="position:sticky;top:0;z-index:1000;background:#7a4b00;color:#fff;padding:8px 14px;font:600 14px/1.4 system-ui,sans-serif;text-align:center">Hors ligne · page enregistrée${when ? ` le ${when}` : ''}. Pour envoyer un retour, attends le réseau.</div>`;
  return html.replace(/<body([^>]*)>/i, (m) => `${m}${banner}`);
}

const FALLBACK = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors ligne · CoachOS</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1d24;color:#e8f0f2;font:16px/1.5 system-ui,sans-serif;padding:16px}main{max-width:420px;text-align:center}a{color:#5fd3b5}</style></head>
<body><main><h1>Pas de réseau</h1><p>Cette page n’a pas encore été ouverte sur ce téléphone, elle n’est donc pas disponible hors ligne.</p><p>Les pages déjà consultées (Aujourd’hui, Programme, tes séances) restent lisibles sans réseau.</p><p><a href="javascript:location.reload()">Réessayer</a></p></main></body></html>`;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Déconnexion et changement d’identité : rien ne reste sur l’appareil.
  if ((req.method === 'POST' && url.pathname === '/auth/signout') || (req.mode === 'navigate' && (url.pathname === '/login' || url.pathname === '/demo'))) {
    event.waitUntil(clearAll());
    // Déconnexion demandée : cet appareil ne montre plus les notifications de la personne. Son prochain passage les remet.
    if (req.method === 'POST') event.waitUntil(forgetPush());
    return;
  }
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate' && isAthletePage(url)) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        // Une redirection vers la connexion veut dire : plus de session ; on n’affichera plus rien de gardé.
        if (await keepPage(req.url, res)) event.waitUntil(trim(PAGES, MAX_PAGES));
        return res;
      } catch {
        const c = await caches.open(PAGES);
        const hit = await c.match(req.url, { ignoreSearch: false }) || await c.match(url.origin + url.pathname, { ignoreSearch: true });
        if (hit) return new Response(offlinePage(await hit.text(), hit.headers.get('x-saved-at')), { headers: { 'content-type': 'text/html; charset=utf-8' } });
        return new Response(FALLBACK, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (isAsset(url) && !url.searchParams.has('v')) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) { const c = await caches.open(ASSETS); await c.put(req, res.clone()); event.waitUntil(trim(ASSETS, MAX_ASSETS)); }
        return res;
      } catch {
        const hit = await caches.match(req);
        if (hit) return hit;
        throw new Error('hors ligne');
      }
    })());
  }
});

/*
 * D-118 · Rappels push : une alerte courte (titre, phrase, lien), jamais le texte d’un message. Le clic ouvre
 * l’écran utile par le résolveur de notification, qui revérifie les droits.
 */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === 'string' && data.title ? data.title : 'CoachOS';
  const options = {
    body: typeof data.body === 'string' ? data.body : '',
    icon: '/icons/192.png',
    badge: '/icons/192.png',
    tag: typeof data.tag === 'string' && data.tag ? data.tag : undefined,
    // Une alerte du même type remplace la précédente : sans « renotify », le téléphone la remplace sans sonner ni s’allumer.
    renotify: Boolean(typeof data.tag === 'string' && data.tag),
    data: { url: typeof data.url === 'string' ? data.url : '/' },
  };
  event.waitUntil((async () => {
    let shown = true;
    try { await self.registration.showNotification(title, options); } catch { shown = false; }
    // La page ouverte sait ainsi que l’appareil l’a reçue, et s’il a pu l’afficher (bouton « Tester »). Jamais le contenu.
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'coachos-push', tag: options.tag || null, shown });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of windows) {
      if ('focus' in c) {
        await c.focus();
        if ('navigate' in c) { await c.navigate(target.href); return; }
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
