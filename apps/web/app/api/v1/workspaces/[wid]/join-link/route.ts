import type { NextRequest } from 'next/server';
import { createJoinLink, updateJoinLink } from '@/server/commands/join-links';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** createJoinLink · O · crée le lien d’invitation de l’espace ou le remplace (D-217). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'roster', (ctx) => createJoinLink({ ...ctx, workspaceId: p.wid, appOrigin: ctx.origin }, ctx.body));
}

/** updateJoinLink · O · met le lien en pause ou le réactive (D-217). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'roster', (ctx) => updateJoinLink({ ...ctx, workspaceId: p.wid, appOrigin: ctx.origin }, ctx.body));
}
