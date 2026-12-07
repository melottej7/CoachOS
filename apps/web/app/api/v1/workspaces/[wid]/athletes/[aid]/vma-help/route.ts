import type { NextRequest } from 'next/server';
import { readVmaHelp } from '@/server/commands/vma-help';
import { handleQuery } from '@/server/http';

type Params = { params: Promise<{ wid: string; aid: string }> };

/** readVmaHelp · C · D-270 : de quoi renseigner la VMA d’un élève affecté (sorties retenues, test prévu, jour proposé). */
export async function GET(req: NextRequest, { params }: Params) {
  const p = await params;
  return handleQuery(req, p, 'roster', async ({ actorId }) => ({ status: 200, body: await readVmaHelp(actorId, p.wid, p.aid) }));
}
