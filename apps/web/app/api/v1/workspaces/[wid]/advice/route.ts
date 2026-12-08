import type { NextRequest } from 'next/server';
import { createAdvice } from '@/server/commands/advice';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** createAdvice · C · une fiche conseil en brouillon (décision 2026-12-08-conseils). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'advice', (ctx) => createAdvice({ ...ctx, workspaceId: p.wid }, ctx.body));
}
