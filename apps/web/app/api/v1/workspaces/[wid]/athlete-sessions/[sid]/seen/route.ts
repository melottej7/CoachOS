import type { NextRequest } from 'next/server';
import { markWorkoutSeen } from '@/server/commands/athlete-session';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; sid: string }> };

/** markWorkoutSeen · A · l’élève a ouvert sa séance publiée : « Vue par l’élève » chez le coach (décision 2026-12-08-vue-par-eleve). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'feedback', (ctx) => markWorkoutSeen({ ...ctx, workspaceId: p.wid, workoutId: p.sid }, ctx.body));
}
