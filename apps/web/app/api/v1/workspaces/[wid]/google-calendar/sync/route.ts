import type { NextRequest } from 'next/server';
import { syncMyGoogleCalendar } from '@/server/commands/google-calendar';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** syncMyGoogleCalendar · C ou A · « Synchroniser maintenant » : ce qui a bougé dans Google, puis ce que CoachOS y montre (décision 2026-12-12-google-agenda). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'google', (ctx) => syncMyGoogleCalendar({ ...ctx, workspaceId: p.wid }));
}
