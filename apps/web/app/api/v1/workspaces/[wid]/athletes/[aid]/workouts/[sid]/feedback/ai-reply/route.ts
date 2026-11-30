import type { NextRequest } from 'next/server';
import { proposeFeedbackReply } from '@/server/commands/ai-reply';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string; sid: string }> };

/** proposeFeedbackReply · C · réponse proposée au retour d’une séance ; rien n’est envoyé (IA-6, D-206). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => proposeFeedbackReply({ ...ctx, workspaceId: p.wid, athleteId: p.aid, workoutId: p.sid }, ctx.body));
}
