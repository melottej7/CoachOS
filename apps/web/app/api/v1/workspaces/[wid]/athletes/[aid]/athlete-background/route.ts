import type { NextRequest } from 'next/server';
import { saveBackgroundByCoach } from '@/server/commands/athlete-background';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** saveBackgroundByCoach · C · le coach affecté complète « Pour aller plus loin » en entretien (décision 2026-12-30-bilan-approfondi). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'roster', (ctx) => saveBackgroundByCoach({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
