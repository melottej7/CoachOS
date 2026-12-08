import type { NextRequest } from 'next/server';
import { proposeMonthReport } from '@/server/commands/month-report';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** proposeMonthReport · C · bilan du mois proposé par l’IA, dans la voix du coach ; rien n’est envoyé (décision 2026-12-08-bilan-du-mois). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => proposeMonthReport({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
