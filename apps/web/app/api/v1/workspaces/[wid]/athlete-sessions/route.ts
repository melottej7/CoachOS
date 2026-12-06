import type { NextRequest } from 'next/server';
import { addAthleteSession } from '@/server/commands/athlete-session';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** addAthleteSession · A · l’élève ajoute une séance faite hors programme, avec son retour (D-255). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'feedback', (ctx) => addAthleteSession({ ...ctx, workspaceId: p.wid }, ctx.body));
}
