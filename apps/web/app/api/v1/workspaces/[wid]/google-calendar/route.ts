import type { NextRequest } from 'next/server';
import { disconnectMyGoogleCalendar } from '@/server/commands/google-calendar';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string }> };

/** disconnectMyGoogleCalendar · C ou A · délie son Google Agenda : lien et jetons effacés, accès retiré chez Google (décision 2026-12-12-google-agenda). */
export async function DELETE(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'google', (ctx) => disconnectMyGoogleCalendar({ ...ctx, workspaceId: p.wid }));
}
