import type { NextRequest } from 'next/server';
import { continueProgramDraft } from '@/server/commands/ai-program';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** D-250 : une tranche de 12 semaines au plus, avec les lectures de l’agent ; jusqu’à 2 minutes. */
export const maxDuration = 120;

/** continueProgramDraft · C · programme long : l’IA écrit la tranche suivante ; rien n’est créé (D-250). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => continueProgramDraft({ ...ctx, workspaceId: p.wid }, ctx.body));
}
