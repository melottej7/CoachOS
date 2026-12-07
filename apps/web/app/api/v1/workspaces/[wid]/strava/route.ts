import type { NextRequest } from 'next/server';
import { disconnectMyStrava } from '@/server/commands/strava';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** disconnectMyStrava · A · délie son compte Strava : lien effacé, accès retiré chez Strava ; les retours envoyés restent (D-260). */
export async function DELETE(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'strava', (ctx) => disconnectMyStrava({ ...ctx, workspaceId: p.wid }));
}
