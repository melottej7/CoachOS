import type { NextRequest } from 'next/server';
import { testPushSubscription } from '@/server/commands/push';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** testPushSubscription · CA · notification d’essai envoyée à cet appareil seulement (D-118). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'push', (ctx) => testPushSubscription({ ...ctx, workspaceId: p.wid }, ctx.body));
}
