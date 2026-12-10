import type { NextRequest } from 'next/server';
import { myStravaLaps } from '@/server/commands/strava';
import { handleQuery } from '@/server/http';

type Params = { params: Promise<{ wid: string; id: string }> };

/** myStravaLaps · A · les tours d’une de ses activités Strava, lus en direct, vus par lui seul (décision 2026-12-10-blocs-de-seance). */
export async function GET(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleQuery(req, { wid: p.wid }, 'strava', (ctx) => myStravaLaps(ctx.actorId, p.wid, p.id));
}
