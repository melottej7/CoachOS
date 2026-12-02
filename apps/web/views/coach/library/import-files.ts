import { AI_IMPORT_MAX_BYTES, AI_IMPORT_MAX_PARTS, AI_IMPORT_MAX_TEXT } from '@coachos/domain';
import { decodeText, fileKind, htmlText, officeText, rtfText, zipEntries } from './file-text';

/**
 * D-232 · Fichiers déposés à l’import : chacun devient du texte (lu ici) ou une pièce pour l’IA (photo, PDF).
 * Les photos sont allégées avant l’envoi et les longues captures coupées en morceaux lisibles.
 */

export type Piece = { kind: 'text'; text: string } | { kind: 'file'; blob: Blob };
export interface ReadResult { pieces: Piece[]; problems: string[] }

const PIECE_MAX = AI_IMPORT_MAX_BYTES - 64 * 1024;
const LONG_EDGE = 2200;
const TILE = { ratio: 2.4, height: 2, overlap: 0.08, max: 12 };
const ZIP_MAX = 40;

const EXPORT_PDF = 'ouvre-le et enregistre-le en PDF, ou fais des captures d’écran';

async function decodeImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); }
}

const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.85));

async function imagePieces(blob: Blob): Promise<Blob[]> {
  const img = await decodeImage(blob);
  const w = img.naturalWidth, h = img.naturalHeight;
  const tall = h / w > TILE.ratio;
  const step = tall ? w * TILE.height : h;
  const count = tall ? Math.min(TILE.max, Math.ceil(h / (step * (1 - TILE.overlap)))) : 1;
  const out: Blob[] = [];
  for (let i = 0; i < count; i += 1) {
    const y = Math.round(i * step * (1 - TILE.overlap));
    const part = Math.min(step, h - y);
    if (part < 40) break;
    const scale = Math.min(1, LONG_EDGE / Math.max(w, part));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(part * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('image');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, y, w, part, 0, 0, c.width, c.height);
    const j = await toJpeg(c);
    if (!j) throw new Error('image');
    out.push(j);
  }
  return out;
}

const sendable = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x52 && b[8] === 0x57);

async function readBytes(name: string, b: Uint8Array, inZip: boolean): Promise<ReadResult> {
  const no = (why: string): ReadResult => ({ pieces: [], problems: [`« ${name} » : ${why}.`] });
  const text = (t: string): ReadResult => (t.trim() ? { pieces: [{ kind: 'text', text: t.trim() }], problems: [] } : no('aucun texte trouvé dedans'));
  if (!b.length) return no('fichier vide');
  const kind = fileKind(b, name);
  try {
    switch (kind) {
      case 'pdf':
        return b.length > PIECE_MAX ? no('PDF trop lourd (4 Mo au plus) : coupe-le en deux, ou fais des captures d’écran') : { pieces: [{ kind: 'file', blob: new Blob([b as BlobPart], { type: 'application/pdf' }) }], problems: [] };
      case 'image': {
        const blob = new Blob([b as BlobPart]);
        try { return { pieces: (await imagePieces(blob)).map((x) => ({ kind: 'file', blob: x })), problems: [] }; } catch {
          if (sendable(b) && b.length <= PIECE_MAX) return { pieces: [{ kind: 'file', blob }], problems: [] };
          return no('ce navigateur n’ouvre pas ce format de photo. Fais une capture d’écran, ou enregistre-la en JPEG');
        }
      }
      case 'zip': {
        const entries = zipEntries(b);
        if (/\.(pages|numbers|key)$/i.test(name) || entries.some((e) => /^Index\/|^Index\.zip$/.test(e.name))) return no('fichier Apple : Fichier › Exporter vers › PDF, puis choisis ce PDF');
        const office = await officeText(entries);
        if (office !== null) return text(office);
        if (inZip) return no('dossier compressé dans un autre : ouvre-le d’abord');
        const out: ReadResult = { pieces: [], problems: [] };
        const useful = entries.filter((e) => !/(^|\/)(\.|__MACOSX)/.test(e.name));
        if (useful.length > ZIP_MAX) return no(`dossier trop gros (${ZIP_MAX} fichiers au plus)`);
        for (const e of useful.sort((x, y) => byName(x.name, y.name))) {
          const r = await readBytes(e.name.split('/').pop()!, await e.read(), true);
          out.pieces.push(...r.pieces); out.problems.push(...r.problems);
        }
        return out;
      }
      case 'rtf': return text(rtfText(decodeText(b)));
      case 'html': return text(htmlText(decodeText(b)));
      case 'text': return text(decodeText(b));
      case 'old-office': return no(`ancien format Word ou Excel : ${EXPORT_PDF}`);
      case 'media': return no('une vidéo ou un son ne se lit pas ici');
      default: return no(`format inconnu : ${EXPORT_PDF}`);
    }
  } catch { return no(`fichier abîmé ou protégé : ${EXPORT_PDF}`); }
}

const byName = (a: string, b: string) => a.localeCompare(b, 'fr', { numeric: true });

/** Captures et photos portent un numéro ou une heure : l’ordre des noms est l’ordre du programme. */
export const sortFiles = (files: File[]) => [...files].sort((a, b) => byName(a.name, b.name));

export const FILE_MAX = 60 * 1024 * 1024;

export async function readFiles(files: File[]): Promise<ReadResult> {
  const out: ReadResult = { pieces: [], problems: [] };
  for (const f of files) {
    if (f.size > FILE_MAX) { out.problems.push(`« ${f.name} » : fichier trop lourd (60 Mo au plus).`); continue; }
    const r = await readBytes(f.name, new Uint8Array(await f.arrayBuffer()), false);
    out.pieces.push(...r.pieces); out.problems.push(...r.problems);
  }
  return out;
}

/** Envois successifs à l’IA : chacun tient sous la limite de taille et reste assez court pour répondre vite. */
export function batches(pieces: Piece[]): Piece[][] {
  const out: Piece[][] = [];
  let cur: Piece[] = [], bytes = 0, chars = 0;
  const flush = () => { if (cur.length) out.push(cur); cur = []; bytes = 0; chars = 0; };
  for (const p of pieces.flatMap((x): Piece[] => (x.kind === 'file' ? [x] : slices(x.text).map((text) => ({ kind: 'text', text }))))) {
    const size = p.kind === 'file' ? p.blob.size : new Blob([p.text]).size;
    const len = p.kind === 'text' ? p.text.length : 0;
    if (cur.length >= AI_IMPORT_MAX_PARTS || bytes + size > PIECE_MAX || chars + len > AI_IMPORT_MAX_TEXT) flush();
    cur.push(p); bytes += size; chars += len;
  }
  flush();
  return out;
}

/** Un texte trop long se coupe à une fin de ligne. */
function slices(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > AI_IMPORT_MAX_TEXT) {
    const nl = rest.lastIndexOf('\n', AI_IMPORT_MAX_TEXT);
    const cut = nl > AI_IMPORT_MAX_TEXT / 2 ? nl : AI_IMPORT_MAX_TEXT;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut).trimStart();
  }
  return rest ? [...out, rest] : out;
}

export function batchBody(pieces: Piece[], before: string): FormData {
  const body = new FormData();
  for (const p of pieces) body.append('part', p.kind === 'file' ? p.blob : new Blob([p.text], { type: 'text/plain' }));
  if (before) body.append('before', before);
  return body;
}
