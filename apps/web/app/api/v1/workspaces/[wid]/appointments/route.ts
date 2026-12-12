import type { NextRequest } from 'next/server';
import { createAppointment } from '@/server/commands/tasks';
import { handleMutation } from '@/server/http';
import { syncCoachSoon } from '@/server/google/soon';

type Params = { params: Promise<{ wid: string }> };

/** createAppointment · C · rendez-vous avec un élève (CE-H-05). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'tasks', (ctx) => {
    syncCoachSoon(p.wid, ctx.actorId); // décision 2026-12-12-google-agenda : l’agenda Google du coach suit, après la réponse.
    return createAppointment({ ...ctx, workspaceId: p.wid }, ctx.body);
  });
}
