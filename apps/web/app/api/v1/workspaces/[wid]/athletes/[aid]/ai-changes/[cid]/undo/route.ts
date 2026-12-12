import type { NextRequest } from 'next/server';
import { undoAiChange } from '@/server/commands/ai-journal';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string; cid: string }> };

/** undoAiChange · C · annuler un changement fait avec l’IA, moins de 7 jours (décision 2026-12-08-journal-ia). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => undoAiChange({ ...ctx, workspaceId: p.wid, athleteId: p.aid, changeId: p.cid }, ctx.body));
}
