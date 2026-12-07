import type { NextRequest } from 'next/server';
import { setCoachTimeReference } from '@/server/commands/coach-time';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** setCoachTimeReference · CA · « Mon temps » : ce qu’un geste prenait au coach sans CoachOS (D-264). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'coach-time', (ctx) => setCoachTimeReference({ ...ctx, workspaceId: p.wid }, ctx.body));
}
