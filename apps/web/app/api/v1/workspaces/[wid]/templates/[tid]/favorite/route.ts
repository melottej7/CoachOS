import type { NextRequest } from 'next/server';
import { setTemplateFavorite } from '@/server/commands/library';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; tid: string }> };

/** setTemplateFavorite · C · marquer ou retirer un favori sur une séance type (D-203). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'library', (ctx) => setTemplateFavorite({ ...ctx, workspaceId: p.wid, templateId: p.tid }, ctx.body));
}
