import type { NextRequest } from 'next/server';
import { publishWorkouts } from '@/server/commands/workouts';
import { handleMutation } from '@/server/http';
import { syncAthleteSoon } from '@/server/google/soon';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** D-269 : tout le programme d’un élève peut partir en une fois. */
export const maxDuration = 60;

/** publishBatch · C · 1 à 400 séances, atomique, refuse les doublons, l’élève prévenu une fois. */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  syncAthleteSoon(p.wid, p.aid); // décision 2026-12-12-google-agenda : l’agenda Google de l’élève suit, après la réponse.
  return handleMutation(req, p, 'calendar', (ctx) =>
    publishWorkouts({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body),
  );
}
