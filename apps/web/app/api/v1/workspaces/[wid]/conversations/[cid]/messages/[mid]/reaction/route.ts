import type { NextRequest } from 'next/server';
import { reactMessage } from '@/server/commands/messages';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; cid: string; mid: string }> };

/** reactMessage · CA · réagir d’un emoji à un message, le remplacer ou le retirer (D-249). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'messages', (ctx) => reactMessage({ ...ctx, workspaceId: p.wid, conversationId: p.cid, messageId: p.mid }, ctx.body));
}
