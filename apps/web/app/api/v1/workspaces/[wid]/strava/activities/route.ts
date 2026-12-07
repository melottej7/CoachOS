import type { NextRequest } from 'next/server';
import { listMyStravaActivities } from '@/server/commands/strava';
import { handleQuery } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** listMyStravaActivities · A · ses activités Strava entre deux jours, lues en direct chez Strava, vues par lui seul (D-260). */
export async function GET(req: NextRequest, { params }: Params) {
  const p = await params;
  const q = req.nextUrl.searchParams;
  return handleQuery(req, p, 'strava', (ctx) => listMyStravaActivities(ctx.actorId, p.wid, q.get('from') ?? '', q.get('to') ?? ''));
}
