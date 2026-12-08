import type { NextRequest } from 'next/server';
import { proposeMessageReply } from '@/server/commands/ai-reply';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** proposeMessageReply · C · réponse proposée au dernier message écrit de l’élève ; rien n’est envoyé (décision 2026-12-08-messages-a-traiter). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => proposeMessageReply({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
