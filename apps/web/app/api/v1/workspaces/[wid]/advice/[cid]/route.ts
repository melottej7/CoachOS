import type { NextRequest } from 'next/server';
import { deleteAdvice, updateAdvice } from '@/server/commands/advice';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; cid: string }> };

/** updateAdvice · C · le coach auteur corrige sa fiche conseil (décision 2026-12-08-conseils). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'advice', (ctx) => updateAdvice({ ...ctx, workspaceId: p.wid, adviceId: p.cid }, ctx.body));
}

/** deleteAdvice · C · le coach auteur supprime sa fiche conseil. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'advice', (ctx) => deleteAdvice({ ...ctx, workspaceId: p.wid, adviceId: p.cid }));
}
