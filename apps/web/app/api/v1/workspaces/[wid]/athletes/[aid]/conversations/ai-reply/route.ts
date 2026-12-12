import type { NextRequest } from 'next/server';
import { proposeMessageReply } from '@/server/commands/ai-reply';
import { messageReplyOn } from '@/server/ai/settings';
import { AppError } from '@/server/errors';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** proposeMessageReply · C · réponse proposée au dernier message écrit de l’élève ; rien n’est envoyé (décision 2026-12-08-messages-a-traiter). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'ai', (ctx) => {
    // Éteint par défaut : les messages ne partent vers l’IA qu’après l’accord du fondateur (politique de confidentialité).
    if (!messageReplyOn()) throw new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Le brouillon de réponse à un message n’est pas encore ouvert. Tu peux répondre à la main.');
    return proposeMessageReply({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body);
  });
}
