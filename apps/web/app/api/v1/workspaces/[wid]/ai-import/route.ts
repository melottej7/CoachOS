import type { NextRequest } from 'next/server';
import { AI_IMPORT_MAX_BYTES } from '@coachos/domain';
import { transcribeProgramDocument, type ImportPart } from '@/server/commands/ai-library';
import { invalid } from '@/server/errors';
import { handleBinaryMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** Lecture de plusieurs pièces par l’IA : jusqu’à deux minutes. */
export const maxDuration = 120;
/** Séparateurs d’un envoi à plusieurs pièces. */
const FORM_OVERHEAD = 16 * 1024;

/** D-232 : pièces d’un envoi (champs `part`, un fichier ou du texte) et fin du texte déjà lu (`before`). */
async function readForm(bytes: Uint8Array, type: string): Promise<{ parts: ImportPart[]; before: string }> {
  let form: FormData;
  try { form = await new Response(bytes as BodyInit, { headers: { 'content-type': type } }).formData(); } catch { throw invalid([{ path: 'file', rule: 'Envoi illisible. Réessaie.' }]); }
  const parts = await Promise.all(form.getAll('part').map(async (x) => (typeof x === 'string' ? x : x.type.startsWith('text/plain') ? x.text() : new Uint8Array(await x.arrayBuffer()))));
  const before = form.get('before');
  return { parts, before: typeof before === 'string' ? before : '' };
}

/** transcribeProgramDocument · C · photos, PDF ou textes (4 Mo au plus par envoi) → texte pour l’import ; rien n’est importé ni conservé (IA-5, D-193, D-232). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  const type = req.headers.get('content-type') ?? '';
  return handleBinaryMutation(req, p, 'ai', AI_IMPORT_MAX_BYTES + FORM_OVERHEAD, async (ctx) => {
    const { parts, before } = type.startsWith('multipart/form-data') ? await readForm(ctx.bytes, type) : { parts: [ctx.bytes], before: '' };
    return transcribeProgramDocument({ ...ctx, workspaceId: p.wid }, parts, before);
  }, { path: 'file', rule: 'Fichier trop lourd (4 Mo au plus) : photographie une page à la fois' });
}
