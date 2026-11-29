import type { NextRequest } from 'next/server';
import { setExerciseFavorite } from '@/server/commands/exercises';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; eid: string }> };

/** setExerciseFavorite · C · marquer ou retirer un favori (D-203). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'exercises', (ctx) => setExerciseFavorite({ ...ctx, workspaceId: p.wid, exerciseId: p.eid }, ctx.body));
}
