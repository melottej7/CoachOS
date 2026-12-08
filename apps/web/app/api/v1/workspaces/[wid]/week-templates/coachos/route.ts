import type { NextRequest } from 'next/server';
import { copyCoachosProgram } from '@/server/commands/library';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** copyCoachosProgram · C · copier un programme CoachOS dans ses semaines types (décision 2026-12-08-programmes-coachos). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'library', (ctx) => copyCoachosProgram({ ...ctx, workspaceId: p.wid }, ctx.body));
}
