import type { NextRequest } from 'next/server';
import { analyzeGoal } from '@/server/commands/ai-goal';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** D-245 : l’IA lit le profil avant d’analyser ; jusqu’à 2 minutes. */
export const maxDuration = 120;

/** analyzeGoal · C · analyse de l’objectif d’un élève affecté, pour préparer son programme (D-245) ; rien n’est créé. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => analyzeGoal({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
