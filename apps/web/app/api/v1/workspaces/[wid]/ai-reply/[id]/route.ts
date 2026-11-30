import type { NextRequest } from 'next/server';
import { settleReplySuggestion } from '@/server/commands/ai-reply';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; id: string }> };

/** settleReplySuggestion · C · issue d’une réponse proposée : envoyée, corrigée ou écartée (IA-6, D-206). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => settleReplySuggestion({ ...ctx, workspaceId: p.wid, suggestionId: p.id }, ctx.body));
}
