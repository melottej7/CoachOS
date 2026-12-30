import type { NextRequest } from 'next/server';
import { editTeamMessage } from '@/server/commands/messages';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; tid: string; mid: string }> };

/** editTeamMessage · CA · corriger un de ses messages au groupe (décision 2026-12-30-modifier-un-message). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'messages', (ctx) => editTeamMessage({ ...ctx, workspaceId: p.wid, teamId: p.tid, messageId: p.mid }, ctx.body));
}
