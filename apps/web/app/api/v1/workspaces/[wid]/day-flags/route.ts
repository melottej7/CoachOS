import type { NextRequest } from 'next/server';
import { updateMyDayFlags } from '@/server/commands/day-flags';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** updateMyDayFlags · A · jours « Pas de grosse séance » signalés par l’élève à son coach, dates seules, sans raison (D-213). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'day-flags', (ctx) => updateMyDayFlags({ ...ctx, workspaceId: p.wid }, ctx.body));
}
