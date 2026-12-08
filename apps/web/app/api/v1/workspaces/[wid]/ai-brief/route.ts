import type { NextRequest } from 'next/server';
import { morningBrief } from '@/server/commands/brief';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** morningBrief · C · décision 2026-12-08-brief-du-matin : le brief du matin de l’effectif ; rien n’est envoyé ni modifié. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => morningBrief({ ...ctx, workspaceId: p.wid }, ctx.body));
}
