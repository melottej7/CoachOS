import type { NextRequest } from 'next/server';
import { dismissAdjustment } from '@/server/commands/adjustments';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** dismissAdjustment · C · décision 2026-12-08-ajustements-et-regles. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => dismissAdjustment({ ...ctx, workspaceId: p.wid }, ctx.body));
}
