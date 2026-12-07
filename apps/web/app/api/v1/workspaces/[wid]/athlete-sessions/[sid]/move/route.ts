import type { NextRequest } from 'next/server';
import { moveMyWorkout } from '@/server/commands/athlete-session';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; sid: string }> };

/** moveMyWorkout · A · l’élève déplace une de ses séances publiées à un autre jour (D-258). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'feedback', (ctx) => moveMyWorkout({ ...ctx, workspaceId: p.wid, workoutId: p.sid }, ctx.body));
}
