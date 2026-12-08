import type { NextRequest } from 'next/server';
import { prepCopyWeeks } from '@/server/commands/week-prep';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** prepCopyWeeks · C · reprendre la semaine précédente en brouillons pour plusieurs élèves (décision 2026-12-08-preparer-la-semaine). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => prepCopyWeeks({ ...ctx, workspaceId: p.wid }, ctx.body));
}
