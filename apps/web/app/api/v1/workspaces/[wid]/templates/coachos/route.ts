import type { NextRequest } from 'next/server';
import { copyCoachosSession } from '@/server/commands/library';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** copyCoachosSession · C · copier une séance CoachOS dans ses séances types, pour la modifier (D-214). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'library', (ctx) => copyCoachosSession({ ...ctx, workspaceId: p.wid }, ctx.body));
}
