import type { NextRequest } from 'next/server';
import { applyAssistantChanges } from '@/server/commands/assistant-changes';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** applyAssistantChanges · C · valider les changements proposés par l’assistant (décision 2026-12-08-assistant-qui-agit). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => applyAssistantChanges({ ...ctx, workspaceId: p.wid }, ctx.body));
}
