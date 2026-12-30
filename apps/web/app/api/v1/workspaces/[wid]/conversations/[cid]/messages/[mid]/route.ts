import type { NextRequest } from 'next/server';
import { editMessage } from '@/server/commands/messages';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; cid: string; mid: string }> };

/** editMessage · CA · corriger un de ses messages du fil privé (décision 2026-12-30-modifier-un-message). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'messages', (ctx) => editMessage({ ...ctx, workspaceId: p.wid, conversationId: p.cid, messageId: p.mid }, ctx.body));
}
