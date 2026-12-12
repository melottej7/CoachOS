import type { NextRequest } from 'next/server';
import { AI_IMPORT_MAX_BYTES } from '@coachos/domain';
import { extractAdviceFromDocument, type AdvicePart } from '@/server/commands/advice';
import { invalid } from '@/server/errors';
import { handleBinaryMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** Lecture d’un document par l’IA : jusqu’à deux minutes. */
export const maxDuration = 120;
const FORM_OVERHEAD = 16 * 1024;

async function readParts(bytes: Uint8Array, type: string): Promise<AdvicePart[]> {
  let form: FormData;
  try { form = await new Response(bytes as BodyInit, { headers: { 'content-type': type } }).formData(); } catch { throw invalid([{ path: 'file', rule: 'Envoi illisible. Réessaie.' }]); }
  return Promise.all(form.getAll('part').map(async (x) => (typeof x === 'string' ? x : x.type.startsWith('text/plain') ? x.text() : new Uint8Array(await x.arrayBuffer()))));
}

/** extractAdviceFromDocument · C · PDF, photos ou texte (4 Mo au plus) → fiches conseils proposées ; rien n’est enregistré ni conservé. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  const type = req.headers.get('content-type') ?? '';
  return handleBinaryMutation(req, p, 'ai', AI_IMPORT_MAX_BYTES + FORM_OVERHEAD, async (ctx) => {
    const parts = type.startsWith('multipart/form-data') ? await readParts(ctx.bytes, type) : [ctx.bytes];
    return extractAdviceFromDocument({ ...ctx, workspaceId: p.wid }, parts);
  }, { path: 'file', rule: 'Fichier trop lourd (4 Mo au plus) : envoie quelques pages à la fois' });
}
