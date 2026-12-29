#!/usr/bin/env node
/*
 * Accueil privé du fondateur : rend ETAT.md, les décisions et les autres documents de docs/execution en pages HTML
 * lisibles dans le navigateur, sans Terminal. Sortie dans .ouvrir/ (hors Git), point d’entrée .ouvrir/index.html.
 * Lancer : `npm run ouvrir`, ou double-clic sur Ouvrir.command à la racine du dossier.
 */
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docs = join(root, 'docs', 'execution');
const out = join(root, '.ouvrir');
mkdirSync(out, { recursive: true });

const SITE = 'https://coach-os-xi-kohl.vercel.app';

/* ---------- Fichiers rendus : chaque .md de docs/execution et de decisions/ devient une page ---------- */
const sources = [];
for (const name of readdirSync(docs)) {
  const p = join(docs, name);
  if (name.endsWith('.md') && statSync(p).isFile()) sources.push({ path: p, html: name.replace(/\.md$/, '.html') });
}
const docsRoot = join(root, 'docs');
for (const name of readdirSync(docsRoot)) {
  const p = join(docsRoot, name);
  if (name.endsWith('.md') && statSync(p).isFile()) sources.push({ path: p, html: `docs-${name.replace(/\.md$/, '.html')}` });
}
const decisionsDir = join(docs, 'decisions');
const decisions = readdirSync(decisionsDir).filter((n) => /^\d{4}-\d{2}-\d{2}-.*\.md$/.test(n)).sort().reverse();
for (const name of decisions) sources.push({ path: join(decisionsDir, name), html: `decision-${name.replace(/\.md$/, '.html')}` });
sources.push({ path: join(decisionsDir, 'README.md'), html: 'decisions-README.html' });
const htmlFor = new Map(sources.map((s) => [s.path, s.html]));

/* ---------- Markdown minimal → HTML (titres, listes, code, citations, liens, gras, tableaux) ---------- */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function link(href, fromFile) {
  if (/^(https?:|mailto:|#)/.test(href)) return esc(href);
  const [file, anchor] = href.split('#');
  const target = resolve(dirname(fromFile), file || '.');
  const page = htmlFor.get(target);
  if (page) return page + (anchor ? `#${anchor}` : '');
  return `file://${target}`;
}

function inline(text, fromFile) {
  const codes = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => `<a href="${link(h, fromFile)}">${t}</a>`);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(«])\*([^*\n]+)\*(?=[\s).,;:!?»]|$)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, pre, u) => `${pre}<a href="${u}">${u}</a>`);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

function markdown(md, fromFile) {
  const lines = md.replace(/\r/g, '').split('\n');
  const html = [];
  let i = 0;
  const listStack = [];
  const closeLists = (depth = 0) => { while (listStack.length > depth) html.push(`</${listStack.pop()}>`); };
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      closeLists();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      html.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { closeLists(); const lvl = h[1].length; const t = h[2].trim(); html.push(`<h${lvl} id="${slug(t)}">${inline(t, fromFile)}</h${lvl}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { closeLists(); html.push('<hr>'); i++; continue; }
    if (/^\|/.test(line)) {
      closeLists();
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|\s*:?-{2,}/.test(r));
      const [head, ...rest] = body;
      html.push('<table>', `<tr>${cells(head).map((c) => `<th>${inline(c, fromFile)}</th>`).join('')}</tr>`,
        ...rest.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c, fromFile)}</td>`).join('')}</tr>`), '</table>');
      continue;
    }
    const q = /^>\s?(.*)$/.exec(line);
    if (q) {
      closeLists();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      html.push(`<blockquote>${inline(buf.join(' '), fromFile)}</blockquote>`);
      continue;
    }
    const li = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const depth = Math.floor(li[1].replace(/\t/g, '  ').length / 2) + 1;
      const kind = /^\d/.test(li[2]) ? 'ol' : 'ul';
      while (listStack.length > depth) html.push(`</${listStack.pop()}>`);
      while (listStack.length < depth) { html.push(`<${kind}>`); listStack.push(kind); }
      let text = li[3];
      // Lignes de suite indentées sous le même point.
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1]) && !/^\s*([-*]|\d+[.)])\s+/.test(lines[i + 1])) text += ' ' + lines[++i].trim();
      html.push(`<li>${inline(text, fromFile)}</li>`);
      i++;
      continue;
    }
    if (!line.trim()) { closeLists(); i++; continue; }
    closeLists();
    const buf = [line];
    while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,6}\s|```|>|\||\s*([-*]|\d+[.)])\s)/.test(lines[i + 1])) buf.push(lines[++i]);
    html.push(`<p>${inline(buf.join(' '), fromFile)}</p>`);
    i++;
  }
  closeLists();
  return html.join('\n');
}

/* ---------- Habillage ---------- */
const CSS = `
:root{--bg:#f5f3ee;--ink:#1d2a33;--muted:#5d6a73;--card:#fff;--accent:#1f4f7a;--line:#e2ddd3}
*{box-sizing:border-box}body{background:var(--bg);color:var(--ink);font:17px/1.55 Inter,system-ui,-apple-system,sans-serif;max-width:760px;margin:0 auto;padding:28px 20px 80px}
h1{font:600 38px/1.15 Georgia,serif;margin:6px 0 10px}h2{font-size:24px;margin:38px 0 10px;padding-top:14px;border-top:1px solid var(--line)}h3{font-size:19px;margin:26px 0 6px}
small.kicker{letter-spacing:.14em;font-size:12px;color:var(--muted);text-transform:uppercase}p{margin:10px 0}li{margin:6px 0}ul,ol{padding-left:22px}
a{color:var(--accent)}a.card{display:block;color:inherit;background:var(--card);margin:12px 0;padding:18px 20px;border-radius:14px;text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.05),0 6px 18px rgba(0,0,0,.04)}
a.card:hover{outline:2px solid #b9c7d4}a.card.main{background:var(--accent);color:#fff}a.card b{display:block;font-size:20px;margin-bottom:4px}a.card span{color:inherit;opacity:.85;font-size:15px}
code{background:#eceae4;padding:1px 5px;border-radius:5px;font-size:.92em}pre{background:#1e2430;color:#e9edf3;padding:14px 16px;border-radius:12px;overflow:auto;font-size:14px}pre code{background:none;color:inherit;padding:0}
blockquote{border-left:3px solid #c9d3dc;margin:12px 0;padding:4px 14px;color:var(--muted)}table{border-collapse:collapse;width:100%;font-size:15px}th,td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}th{background:#ece9e2}
nav.top{display:flex;gap:14px;flex-wrap:wrap;font-size:15px;margin-bottom:18px}nav.top a{text-decoration:none}
.meta{color:var(--muted);font-size:14px}.section{background:var(--card);border-radius:14px;padding:6px 20px 14px;margin:14px 0;box-shadow:0 1px 2px rgba(0,0,0,.05),0 6px 18px rgba(0,0,0,.04)}
.section h2{border:0;margin-top:14px;padding-top:0}.warn{background:#fff7e6;border-radius:12px;padding:10px 14px;font-size:15px}
@media (max-width:480px){body{font-size:16px;padding:18px 14px 60px}h1{font-size:30px}a.card{padding:15px 16px}}`;

const page = (title, body, { home = true } = {}) => `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · CoachOS</title><style>${CSS}</style>
${home ? '<nav class="top"><a href="index.html">← Accueil</a><a href="ETAT.html">État</a><a href="decisions.html">Décisions</a><a href="' + SITE + '">CoachOS en ligne ↗</a></nav>' : ''}
${body}</html>`;

/* ---------- Rendu de chaque document ---------- */
for (const s of sources) {
  const md = readFileSync(s.path, 'utf8');
  const title = (/^#\s+(.*)$/m.exec(md)?.[1] ?? relative(docs, s.path)).replace(/[*`]/g, '');
  writeFileSync(join(out, s.html), page(title, `<small class="kicker">${esc(relative(root, s.path))}</small>\n${markdown(md, s.path)}`));
}

/* ---------- Index des décisions, la plus récente d’abord ---------- */
const decisionItems = decisions.map((name) => {
  const md = readFileSync(join(decisionsDir, name), 'utf8');
  const title = (/^#\s+(.*)$/m.exec(md)?.[1] ?? name).replace(/[*`]/g, '').replace(/\s*·\s*\d{4}-\d{2}-\d{2}\s*$/, '');
  const date = name.slice(0, 10).split('-').reverse().join('/');
  return `<li><a href="decision-${name.replace(/\.md$/, '.html')}">${esc(title)}</a> <span class="meta">· ${date}</span></li>`;
});
writeFileSync(join(out, 'decisions.html'), page('Décisions', `<small class="kicker">docs/execution/decisions</small><h1>Décisions</h1>
<p class="meta">${decisions.length} décisions depuis le 7 décembre 2026, la plus récente en premier. Les décisions D-001 à D-282 d’avant sont dans <a href="DECISIONS.html">DECISIONS.md</a>. <a href="decisions-README.html">Format d’une décision</a>.</p>
<ul>${decisionItems.join('\n')}</ul>`));

/* ---------- Accueil ---------- */
const etat = readFileSync(join(docs, 'ETAT.md'), 'utf8');
function section(md, heading) {
  const start = md.indexOf(`\n## ${heading}`);
  if (start < 0) return '';
  const rest = md.slice(start + 1);
  const end = rest.indexOf('\n## ', 1);
  return end < 0 ? rest : rest.slice(0, end);
}
const pourLeFondateur = section(etat, 'Pour le fondateur');
const enCours = section(etat, 'En cours et à suivre');
const ouEnEst = section(etat, 'Où en est CoachOS');
const points = (pourLeFondateur.match(/^- /gm) ?? []).length;

const git = (cmd) => { try { return execSync(cmd, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const lastCommit = git('git log -1 --date=format:"%d/%m/%Y %H:%M" --format="%ad · %s"');
const branch = git('git rev-parse --abbrev-ref HEAD');
const behind = git('git rev-list --count HEAD..origin/main');
const now = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

const freshness = branch !== 'main' ? `<p class="warn">Le dossier est sur la branche <code>${esc(branch)}</code>, pas sur <code>main</code> : cette page peut montrer un travail en cours.</p>`
  : behind && behind !== '0' ? `<p class="warn">GitHub a ${behind} changement(s) de plus que ce dossier. Relance Ouvrir.command avec le Wi-Fi pour les récupérer.</p>` : '';

const hub = `<small class="kicker">Espace privé · Mac</small><h1>CoachOS</h1>
<p class="meta">Page faite le ${now} depuis les fichiers du dossier. Dernier changement : ${esc(lastCommit) || 'inconnu'}.</p>
${freshness}
<a class="card main" href="${SITE}"><b>Ouvrir CoachOS en ligne ↗</b><span>Ton espace coach, celui de tes élèves. L’adresse : coach-os-xi-kohl.vercel.app</span></a>
<a class="card" href="ETAT.html#pour-le-fondateur"><b>Ce qui t’attend ↗</b><span>${points} points : réglages à faire une fois, contenus que toi seul peux fournir, questions, choses à essayer. Aussi en bas de cette page.</span></a>
<a class="card" href="ETAT.html"><b>Où en est CoachOS ↗</b><span>L’état complet : ce qui est en ligne, ce qui n’est pas prouvé, ce qui est en cours, comment lancer en local.</span></a>
<a class="card" href="decisions.html"><b>Les décisions ↗</b><span>${decisions.length} décisions courtes depuis le 7 décembre, la plus récente d’abord : ce qui a été fait, vérifié ou non, et pourquoi.</span></a>
<a class="card" href="COUVERTURE.html"><b>Ce que le produit fait ↗</b><span>La matrice de couverture : cible coach et élève, fonction par fonction.</span></a>
<a class="card" href="${SITE}/api/health"><b>Le site répond-il ? ↗</b><span>Doit afficher « ok »:true. Sinon, dis-le-moi.</span></a>
<a class="card" href="https://github.com/melottej7/coachos/pulls"><b>Pull Requests sur GitHub ↗</b><span>Ce qui attend d’être fusionné.</span></a>
<div class="section"><h2 id="ou-en-est">Où en est CoachOS</h2>${markdown(ouEnEst.replace(/^## .*\n/, ''), join(docs, 'ETAT.md'))}</div>
<div class="section"><h2 id="en-cours">En cours et à suivre</h2>${markdown(enCours.replace(/^## .*\n/, ''), join(docs, 'ETAT.md'))}</div>
<div class="section"><h2 id="pour-le-fondateur">Pour le fondateur</h2>${markdown(pourLeFondateur.replace(/^## .*\n/, ''), join(docs, 'ETAT.md'))}</div>
<p class="meta">Autres documents : ${sources.filter((s) => !s.html.startsWith('decision') && !['ETAT.html', 'COUVERTURE.html'].includes(s.html)).map((s) => `<a href="${s.html}">${esc(s.html.replace(/\.html$/, ''))}</a>`).join(' · ')}.</p>
<p class="meta">Pour remettre cette page à jour : double-clique sur <b>Ouvrir.command</b> à la racine du dossier CoachOS. Elle récupère d’abord les derniers changements de GitHub.</p>`;
writeFileSync(join(out, 'index.html'), page('Accueil privé', hub, { home: false }));

console.log(`${sources.length + 2} pages écrites dans ${relative(root, out)}/ · ouvrir ${join(out, 'index.html')}`);
