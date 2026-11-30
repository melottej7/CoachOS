import type { NextRequest } from 'next/server';
import { deviceOf, sendProductFeedback } from '@/server/commands/product-feedback';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** sendProductFeedback · CA · « Une idée, un souci ? » : un message à l’équipe CoachOS, avec la page d’où il part (D-211). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  const device = deviceOf(req.headers.get('user-agent'));
  return handleMutation(req, p, 'product-feedback', (ctx) => sendProductFeedback({ ...ctx, workspaceId: p.wid, device }, ctx.body));
}
