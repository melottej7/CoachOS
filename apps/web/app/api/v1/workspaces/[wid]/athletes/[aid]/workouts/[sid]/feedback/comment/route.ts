import type { NextRequest } from 'next/server';
import { addFeedbackComment } from '@/server/commands/feedback';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string; sid: string }> };

/** addFeedbackComment · A · un mot ajouté au retour déjà envoyé, 1000 caractères au plus en tout (audit UX du 13 décembre). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'feedback', (ctx) =>
    addFeedbackComment({ ...ctx, workspaceId: p.wid, athleteId: p.aid, workoutId: p.sid }, ctx.body),
  );
}
