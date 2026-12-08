import type { NextRequest } from 'next/server';
import { prepPublishWeeks } from '@/server/commands/week-prep';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** prepPublishWeeks · C · publier les brouillons de plusieurs élèves en un geste (décision 2026-12-08-preparer-la-semaine). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => prepPublishWeeks({ ...ctx, workspaceId: p.wid }, ctx.body));
}
