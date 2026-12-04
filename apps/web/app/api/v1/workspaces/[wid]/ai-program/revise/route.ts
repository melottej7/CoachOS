import type { NextRequest } from 'next/server';
import { reviseProgramDraft } from '@/server/commands/ai-program';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** D-240 : même travail qu’une proposition (lectures, plusieurs semaines) ; jusqu’à 2 minutes. */
export const maxDuration = 120;

/** reviseProgramDraft · C · nouvelle version d’un programme proposé, avec les informations et changements du coach (D-240). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => reviseProgramDraft({ ...ctx, workspaceId: p.wid }, ctx.body));
}
