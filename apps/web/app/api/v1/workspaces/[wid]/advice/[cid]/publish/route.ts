import type { NextRequest } from 'next/server';
import { publishAdvice } from '@/server/commands/advice';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; cid: string }> };

/** publishAdvice · C · publier ou retirer une fiche conseil : geste explicite du coach (décision 2026-12-08-conseils). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'advice', (ctx) => publishAdvice({ ...ctx, workspaceId: p.wid, adviceId: p.cid }, ctx.body));
}
