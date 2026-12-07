import type { NextRequest } from 'next/server';
import { importProgramToAthlete } from '@/server/commands/library';
import { handleMutation } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** importProgramToAthlete · C · programme lu dans l’aperçu, posé en brouillons chez un élève affecté, rien de publié (D-234). */
export async function POST(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleMutation(req, p, 'calendar', (ctx) => importProgramToAthlete({ ...ctx, workspaceId: p.wid, athleteId: p.aid }, ctx.body), { maxBody: 512 * 1024 }); // D-250 : programme jusqu’à 52 semaines
}
