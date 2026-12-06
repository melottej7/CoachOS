import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { finishStravaConnect } from '@/server/commands/strava';

/**
 * D-260 · Retour de Strava après « Autoriser » ou « Annuler ». L’élève est retrouvé par l’état à usage unique.
 * Même compte connecté dans ce navigateur : retour direct au Profil. Sinon (sur iPhone, l’app installée et Safari ne
 * partagent pas la session) : une page simple dit que c’est fait et invite à revenir dans CoachOS.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const actor = await getActor();
  const r = await finishStravaConnect(
    { state: q.get('state'), code: q.get('code'), scope: q.get('scope'), error: q.get('error') },
    actor?.userId ?? null,
    randomUUID(),
  );
  console.info(JSON.stringify({ module: 'strava', code: 'STRAVA_CALLBACK', outcome: r.outcome }));
  if (r.wid && actor && actor.userId === r.userId) {
    return NextResponse.redirect(new URL(`/athlete/${r.wid}/setup?strava=${r.outcome}#strava`, req.url), 303);
  }
  const done = new URL('/strava/relie', req.url);
  done.searchParams.set('r', r.outcome);
  if (r.wid) done.searchParams.set('w', r.wid);
  return NextResponse.redirect(done, 303);
}
