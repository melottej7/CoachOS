import type { NextRequest } from 'next/server';
import { recordCoachTime } from '@/server/commands/coach-time';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** recordCoachTime · CA · « Mon temps » : temps actif d’un geste terminé, sans élève ni contenu (D-264). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'coach-time', (ctx) => recordCoachTime({ ...ctx, workspaceId: p.wid }, ctx.body));
}
