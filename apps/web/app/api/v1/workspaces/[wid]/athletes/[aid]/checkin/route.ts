import type { NextRequest } from 'next/server';
import { setAthleteCheckin } from '@/server/commands/checkins';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** setAthleteCheckin · C · le coach active ou coupe le point de la semaine d’un élève (décision 2026-12-08-point-de-la-semaine). */
export async function PUT(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'checkin', (ctx) => setAthleteCheckin({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body));
}
