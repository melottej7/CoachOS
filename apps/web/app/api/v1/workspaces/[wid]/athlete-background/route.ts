import type { NextRequest } from 'next/server';
import { saveMyBackground } from '@/server/commands/athlete-background';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** saveMyBackground · A · « Pour aller plus loin », réponse par réponse (décision 2026-12-30-bilan-approfondi). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'roster', (ctx) => saveMyBackground({ ...ctx, workspaceId: p.wid }, ctx.body));
}
