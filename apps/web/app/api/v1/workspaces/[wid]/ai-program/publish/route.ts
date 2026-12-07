import type { NextRequest } from 'next/server';
import { publishAiProgram } from '@/server/commands/ai-program';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** D-252 : jusqu’à 312 séances à publier, chaque élève prévenu. */
export const maxDuration = 60;

/** publishAiProgram · C · publie les séances enregistrées depuis un programme proposé par l’IA (D-252). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => publishAiProgram({ ...ctx, workspaceId: p.wid }, ctx.body));
}
