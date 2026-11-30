import type { NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { setProductFeedbackStatus } from '@/server/commands/product-feedback';
import { isFounder } from '@/server/founder';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ fid: string }> };

/** setProductFeedbackStatus · U (fondateur seul) · message lu, traité ou à relire (D-211). Pour les autres : introuvable. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'product-feedback', async (ctx) =>
    setProductFeedbackStatus({ actorId: ctx.actorId, feedbackId: p.fid, founder: isFounder(await getActor()) }, ctx.body));
}
