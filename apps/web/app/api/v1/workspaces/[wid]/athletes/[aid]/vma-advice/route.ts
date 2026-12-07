import type { NextRequest } from 'next/server';
import { adviseVma } from '@/server/commands/vma-help';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** adviseVma · C · D-270 : avis de l’IA sur une course saisie par le coach ; rien n’est enregistré dans les repères. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => adviseVma({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
