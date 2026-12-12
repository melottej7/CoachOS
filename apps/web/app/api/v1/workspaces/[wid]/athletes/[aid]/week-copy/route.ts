import type { NextRequest } from 'next/server';
import { copyWeek } from '@/server/commands/library';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** copyWeek · C · refaire la semaine passée ou copier sur la suivante, en brouillons (décision 2026-12-08-audit-interface). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => copyWeek({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
