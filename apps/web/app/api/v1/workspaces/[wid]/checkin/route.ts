import type { NextRequest } from 'next/server';
import { saveMyCheckin } from '@/server/commands/checkins';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** saveMyCheckin · A · point de la semaine de l’élève : quatre réponses fermées de 1 à 5, sans donnée de santé (décision 2026-12-08-point-de-la-semaine). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'checkin', (ctx) => saveMyCheckin({ ...ctx, workspaceId: p.wid }, ctx.body));
}
