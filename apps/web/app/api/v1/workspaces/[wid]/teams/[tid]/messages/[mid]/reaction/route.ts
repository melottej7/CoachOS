import type { NextRequest } from 'next/server';
import { reactTeamMessage } from '@/server/commands/messages';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; tid: string; mid: string }> };

/** reactTeamMessage · CA · réagir d’un emoji à un message du groupe, le remplacer ou le retirer (D-249). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'messages', (ctx) => reactTeamMessage({ ...ctx, workspaceId: p.wid, teamId: p.tid, messageId: p.mid }, ctx.body));
}
