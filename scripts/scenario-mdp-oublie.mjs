// « Mot de passe oublié » de bout en bout avec l’e-mail PAR DÉFAUT de Supabase (celui de la base en ligne) : demande dans
// un navigateur (Chromium), lien ouvert dans un autre (WebKit, moteur de Safari). Supabase local et comptes fictifs seulement.
// BASE=http://localhost:3341 MAIL=http://127.0.0.1:55324 node scripts/scenario-mdp-oublie.mjs [dossier photos]
import { chromium, webkit } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3000';
const MAIL = process.env.MAIL ?? 'http://127.0.0.1:54324';
if (![BASE, MAIL].every((u) => ['localhost', '127.0.0.1'].includes(new URL(u).hostname))) throw new Error('Refus : local uniquement.');
const out = process.argv[2];
const PASSWORD = `Essai-${Date.now()}`;
let failed = 0;
const check = (label, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK ' : 'ÉCHEC'} ${label} ${detail}`); };

const seen = new Set();
async function link(email) {
  for (let i = 0; i < 40; i++) {
    const { messages = [] } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const m = messages.find((x) => !seen.has(x.ID));
    if (m) {
      seen.add(m.ID);
      const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      return /href="([^"]*)"/.exec(HTML)[1].replaceAll('&amp;', '&');
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`aucun e-mail pour ${email}`);
}
for (const m of (await (await fetch(`${MAIL}/api/v1/messages?limit=500`)).json()).messages ?? []) seen.add(m.ID);

const [cr, wk] = await Promise.all([chromium.launch(), webkit.launch()]);
const phone = { viewport: { width: 390, height: 844 }, locale: 'fr-BE', serviceWorkers: 'block' };
const desk = { viewport: { width: 1440, height: 900 }, locale: 'fr-BE', serviceWorkers: 'block' };
const page = async (b, o) => (await b.newContext(o)).newPage().then((p) => (p.setDefaultTimeout(8000), p));
const at = (p) => { const u = new URL(p.url()); return u.pathname + u.search + u.hash; };

async function ask(email, o) {
  const p = await page(cr, o);
  await p.goto(`${BASE}/forgot-password`);
  await p.getByLabel('Adresse e-mail').fill(email);
  await p.getByRole('button', { name: 'Recevoir un e-mail' }).click();
  await p.getByText('Vérifie ta boîte e-mail').waitFor();
  return p;
}

for (const [role, email, o] of [['élève 390', 'camille.laurent@demo.coachos.test', phone], ['coach 1440', 'marine.roy@demo.coachos.test', desk]]) {
  const asked = await ask(email, o);
  if (out) await asked.screenshot({ path: `${out}/demande-${o.viewport.width}.png` });
  const url = await link(email);
  check(`${role} · e-mail par défaut de Supabase`, url.includes('/auth/v1/verify'));
  const other = await page(wk, o);
  await other.goto(url);
  await other.waitForURL('**/reset-password');
  check(`${role} · lien ouvert dans un autre navigateur`, at(other) === '/reset-password', at(other));
  check(`${role} · adresse du compte affichée`, (await other.locator('main').innerText()).includes(email));
  if (out) await other.screenshot({ path: `${out}/nouveau-${o.viewport.width}.png` });
  await other.locator('#password').fill(PASSWORD);
  await other.getByRole('button', { name: 'Enregistrer' }).click();
  await other.getByText('Mot de passe modifié').waitFor();
  const login = await page(cr, o);
  await login.goto(`${BASE}/login`);
  await login.getByLabel('Adresse e-mail').fill(email);
  await login.locator('#password').fill(PASSWORD);
  await login.getByRole('button', { name: 'Se connecter' }).click();
  await login.waitForURL((u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/auth'));
  check(`${role} · connexion avec le nouveau mot de passe`, !at(login).includes('error'), at(login));
  const again = await page(wk, o);
  await again.goto(url);
  await again.waitForURL('**/forgot-password?**');
  check(`${role} · lien touché une seconde fois`, at(again).startsWith('/forgot-password?error=expired'), at(again));
  if (out) await again.screenshot({ path: `${out}/deja-servi-${o.viewport.width}.png` });
}

const p = await page(wk, phone);
await p.goto(`${BASE}/auth/callback?code=00000000-0000-4000-8000-000000000000&next=%2Freset-password`);
check('ancien e-mail, autre navigateur', at(p) === '/forgot-password?error=browser', at(p));
await p.goto(`${BASE}/auth/callback?next=%2Freset-password`);
await p.waitForURL('**/forgot-password?**');
check('lien sans contenu', at(p) === '/forgot-password?error=incomplete', at(p));
await p.goto(`${BASE}/auth/callback?next=%2Freset-password#access_token=faux&refresh_token=faux&type=recovery`);
await p.waitForURL('**/forgot-password?**');
check('jeton inventé refusé', at(p) === '/forgot-password?error=expired', at(p));
const foreign = await fetch(`${BASE}/auth/recover`, { method: 'POST', headers: { origin: 'https://ailleurs.example' }, body: new URLSearchParams({ access_token: 'a', refresh_token: 'b' }) });
check('envoi depuis un autre site refusé', foreign.status === 403, String(foreign.status));
await Promise.all([cr.close(), wk.close()]);
process.exit(failed ? 1 : 0);
