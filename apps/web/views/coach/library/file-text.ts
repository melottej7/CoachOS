/**
 * D-232 · Texte d’un fichier déposé à l’import, lu dans le navigateur, sans dépendance : Word, Excel, PowerPoint,
 * OpenDocument, RTF, page web, texte et CSV. Le type se lit dans les premiers octets, jamais d’après le nom seul.
 * Les photos et les PDF ne se lisent pas ici : ils partent à l’IA (voir import-files.ts).
 */

export type FileKind = 'image' | 'pdf' | 'zip' | 'rtf' | 'html' | 'text' | 'old-office' | 'media' | 'unknown';

const starts = (b: Uint8Array, ...xs: number[]) => xs.every((x, i) => b[i] === x);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

export function fileKind(b: Uint8Array, name = ''): FileKind {
  if (starts(b, 0x25, 0x50, 0x44, 0x46)) return 'pdf';
  if (starts(b, 0x89, 0x50, 0x4e, 0x47) || starts(b, 0xff, 0xd8, 0xff) || ascii(b, 0, 4) === 'GIF8' || (ascii(b, 0, 2) === 'BM' && b[5] === 0 && b[6] === 0)
    || starts(b, 0x49, 0x49, 0x2a, 0) || starts(b, 0x4d, 0x4d, 0, 0x2a) || (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP')) return 'image';
  if (ascii(b, 4, 8) === 'ftyp') return /hei|hev|mif1|msf1|avif/.test(ascii(b, 8, 12)) ? 'image' : 'media';
  if (starts(b, 0x50, 0x4b, 3, 4)) return 'zip';
  if (starts(b, 0xd0, 0xcf, 0x11, 0xe0)) return 'old-office';
  if (ascii(b, 0, 5) === '{\\rtf') return 'rtf';
  if (ascii(b, 0, 3) === 'ID3' || ascii(b, 0, 4) === 'OggS' || ascii(b, 0, 4) === 'RIFF' || starts(b, 0x1a, 0x45, 0xdf, 0xa3)) return 'media';
  const utf16 = starts(b, 0xff, 0xfe) || starts(b, 0xfe, 0xff);
  if (!utf16 && b.subarray(0, 4000).includes(0)) return 'unknown';
  if (/\.html?$/i.test(name) || /^\s*<(!doctype html|html)/i.test(ascii(b, 0, 60))) return 'html';
  return 'text';
}

/** UTF-8 ou UTF-16, sinon Windows-1252 (CSV d’Excel en français). */
export function decodeText(b: Uint8Array): string {
  if (starts(b, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(b);
  if (starts(b, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

// ---------- Archives (Word, Excel… sont des fichiers zip) ----------

const MAX_ENTRY = 20 * 1024 * 1024;
export interface ZipEntry { name: string; read: () => Promise<Uint8Array> }

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_ENTRY) { await reader.cancel(); throw new Error('entrée trop lourde'); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Entrées d’un zip, par son répertoire central. Lève une erreur si le fichier est abîmé ou protégé. */
export function zipEntries(b: Uint8Array): ZipEntry[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && end > b.length - 66_000 && v.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw new Error('zip illisible');
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('zip illisible');
    const flags = v.getUint16(at + 8, true), method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true);
    const nameLen = v.getUint16(at + 28, true), skip = v.getUint16(at + 30, true) + v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
    const name = decodeText(b.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + skip;
    if (name.endsWith('/')) continue;
    out.push({ name, read: async () => {
      if (flags & 1) throw new Error('zip protégé');
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = b.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflate(data);
      throw new Error('compression inconnue');
    } });
  }
  return out;
}

// ---------- Balises ----------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', rsquo: '’', times: '×', ndash: '–', mdash: '—' };
const point = (n: number, raw: string) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw);
export const unescapeXml = (t: string) => t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (raw, e: string) => (
  e[0] === '#' ? point(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)), raw) : ENTITIES[e] ?? raw));

/** Parcourt un XML : `open(nom, attributs)`, `close(nom)`, `text(texte)`. */
function walk(xml: string, on: { open?: (n: string, attrs: string) => void; close?: (n: string) => void; text?: (t: string) => void }) {
  for (const m of xml.matchAll(/<(\/?)([\w:.-]+)([^>]*?)(\/?)>|<[!?][^>]*>|([^<]+)/g)) {
    if (m[5] !== undefined) on.text?.(unescapeXml(m[5]));
    else if (m[2] && m[1]) on.close?.(m[2]);
    else if (m[2]) { on.open?.(m[2], m[3] ?? ''); if (m[4]) on.close?.(m[2]); }
  }
}
const attr = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];
const tidy = (t: string) => t.replace(/[  ]+\n/g, '\n').replace(/\t+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Paragraphes et tableaux : une ligne par paragraphe, une ligne par rangée avec une tabulation entre les cellules. */
function flowText(xml: string, t: { p: string[]; cell: string[]; row: string[]; tab: string[]; br: string[]; run: string | null }): string {
  let out = '', cells = 0, reading = t.run === null;
  const end = () => { if (!out.endsWith('\n') && out) out += '\n'; };
  walk(xml, {
    open(n) { if (t.cell.includes(n)) cells += 1; if (n === t.run) reading = true; if (t.tab.includes(n)) out += '\t'; if (t.br.includes(n)) { if (cells) out += ' '; else end(); } },
    close(n) {
      if (n === t.run) reading = false;
      if (t.cell.includes(n)) { cells = Math.max(0, cells - 1); out = `${out.replace(/ +$/, '')}\t`; } else if (t.row.includes(n)) { out = out.replace(/\t+$/, ''); end(); } else if (t.p.includes(n)) { if (cells) out += ' '; else end(); }
    },
    text(x) { if (reading) out += x; },
  });
  return tidy(out);
}

const WORD = { p: ['w:p'], cell: ['w:tc'], row: ['w:tr'], tab: ['w:tab'], br: ['w:br', 'w:cr'], run: 'w:t' };
const SLIDE = { p: ['a:p'], cell: ['a:tc'], row: ['a:tr'], tab: [], br: ['a:br'], run: 'a:t' };
const ODF = { p: ['text:p', 'text:h'], cell: ['table:table-cell'], row: ['table:table-row'], tab: ['text:tab'], br: ['text:line-break'], run: null };

const column = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const excelDate = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86_400_000).toLocaleDateString('fr-FR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });

function dateStyles(styles: string): Set<number> {
  const custom = new Set<number>(), out = new Set<number>();
  let inXfs = false, i = 0;
  walk(styles, {
    open(n, a) {
      if (n === 'numFmt' && /[dy]/i.test((attr(a, 'formatCode') ?? '').replace(/\[[^\]]*\]|&quot;.*?&quot;|"[^"]*"/g, ''))) custom.add(Number(attr(a, 'numFmtId')));
      if (n === 'cellXfs') inXfs = true;
      if (n === 'xf' && inXfs) { const id = Number(attr(a, 'numFmtId') ?? 0); if ((id >= 14 && id <= 17) || id === 22 || custom.has(id)) out.add(i); i += 1; }
    },
    close(n) { if (n === 'cellXfs') inXfs = false; },
  });
  return out;
}

function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  let cur = '', on = false, phonetic = false;
  walk(xml, {
    open(n) { if (n === 'si') cur = ''; if (n === 't') on = true; if (n === 'rPh') phonetic = true; },
    close(n) { if (n === 'si') out.push(cur); if (n === 't') on = false; if (n === 'rPh') phonetic = false; },
    text(t) { if (on && !phonetic) cur += t; },
  });
  return out;
}

function sheetText(xml: string, shared: string[], dates: Set<number>): string {
  const lines: string[] = [];
  let row: string[] = [], col = 0, type = '', style = 0, val = '', on = false;
  walk(xml, {
    open(n, a) {
      if (n === 'row') row = [];
      if (n === 'c') { const ref = attr(a, 'r'); col = ref ? Math.min(column(ref), 200) : row.length; type = attr(a, 't') ?? ''; style = Number(attr(a, 's') ?? 0); val = ''; }
      if (n === 'v' || n === 't') on = true;
    },
    close(n) {
      if (n === 'v' || n === 't') on = false;
      if (n === 'c' && val) row[col] = (type === 's' ? shared[Number(val)] ?? '' : !type && dates.has(style) && Number(val) > 1 ? excelDate(Number(val)) : val).replace(/\s*\n\s*/g, ' / ');
      if (n === 'row') lines.push(Array.from(row, (x) => x ?? '').join('\t').trimEnd());
    },
    text(t) { if (on) val += t; },
  });
  return tidy(lines.join('\n'));
}

const numbered = (es: ZipEntry[], re: RegExp) => es.filter((e) => re.test(e.name)).sort((a, b) => Number(re.exec(a.name)![1]) - Number(re.exec(b.name)![1]));

/** Texte d’un document Word, Excel, PowerPoint ou OpenDocument ; null si ce zip n’en est pas un. */
export async function officeText(entries: ZipEntry[]): Promise<string | null> {
  const get = async (name: string) => { const e = entries.find((x) => x.name === name); return e ? decodeText(await e.read()) : ''; };
  if (entries.some((e) => e.name === 'word/document.xml')) return flowText(await get('word/document.xml'), WORD);
  if (entries.some((e) => e.name === 'xl/workbook.xml')) {
    const shared = sharedStrings(await get('xl/sharedStrings.xml'));
    const dates = dateStyles(await get('xl/styles.xml'));
    const sheets: string[] = [];
    for (const e of numbered(entries, /^xl\/worksheets\/sheet(\d+)\.xml$/)) { const t = sheetText(decodeText(await e.read()), shared, dates); if (t) sheets.push(t); }
    return sheets.join('\n\n');
  }
  if (entries.some((e) => e.name === 'ppt/presentation.xml')) {
    const slides: string[] = [];
    for (const e of numbered(entries, /^ppt\/slides\/slide(\d+)\.xml$/)) slides.push(flowText(decodeText(await e.read()), SLIDE));
    return slides.filter(Boolean).join('\n\n');
  }
  if (entries.some((e) => e.name === 'mimetype') && entries.some((e) => e.name === 'content.xml')) {
    return flowText((await get('content.xml')).replace(/<office:(automatic-styles|font-face-decls)[\s\S]*?<\/office:\1>/g, ''), ODF);
  }
  return null;
}

export function htmlText(html: string): string {
  return flowText(html.replace(/<(script|style|head|title)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, ' ').replace(/<(\/?)([a-z][\w-]*)/gi, (_m, c: string, n: string) => `<${c}${n.toLowerCase()}`), {
    p: ['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article'], cell: ['td', 'th'], row: ['tr'], tab: [], br: ['br'], run: null,
  });
}

export function rtfText(rtf: string): string {
  // Groupes sans texte (polices, couleurs, images…) retirés, du plus profond au plus large.
  let t = rtf;
  for (let i = 0, before = ''; i < 8 && before !== t; i += 1) { before = t; t = t.replace(/\{\\(?:\*|fonttbl|colortbl|stylesheet|info|pict|header|footer|listtable|generator)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, ''); }
  return tidy(t
    .replace(/\r?\n/g, '')
    .replace(/\\u(-?\d+) ?\??/g, (_m, n: string) => String.fromCharCode((Number(n) + 65_536) % 65_536))
    .replace(/\\'([0-9a-f]{2})/gi, (_m, h: string) => new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(h, 16)])))
    .replace(/\\(par|line|row)\b ?/g, '\n').replace(/\\(tab|cell)\b ?/g, '\t')
    .replace(/\\[a-z]+-?\d* ?/gi, '').replace(/\\([{}\\])/g, '$1').replace(/[{}]/g, ''));
}
