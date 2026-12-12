import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { finishGoogleConnect, type GoogleConnectOutcome } from '@/server/commands/google-calendar';
import { coachContext, isUuid } from '@/server/repo/context';
import { pageOrigin } from '@/server/page-origin';

/**
 * décision 2026-12-12-google-agenda · Retour de Google après « Autoriser » ou « Annuler ». La personne est retrouvée par l’état à usage unique,
 * puis renvoyée à sa page : le Calendrier pour un coach, le Profil pour un élève.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const actor = await getActor();
  let wid: string | null = null;
  let role: 'coach' | 'athlete' | null = null;
  let outcome: GoogleConnectOutcome;
  if (q.get('error') === 'indisponible' && isUuid(q.get('w') ?? '')) {
    // Départ refusé par CoachOS (Google éteint ou compte hors de l’espace).
    wid = q.get('w');
    outcome = 'indisponible';
  } else {
    const r = await finishGoogleConnect(
      { state: q.get('state'), code: q.get('code'), scope: q.get('scope'), error: q.get('error') },
      actor?.userId ?? null, await pageOrigin(), randomUUID());
    ({ wid, role, outcome } = r);
  }
  console.info(JSON.stringify({ module: 'google', code: 'GOOGLE_CALLBACK', outcome }));
  if (!wid || !actor) return NextResponse.redirect(new URL('/login', req.url), 303);
  if (!role) role = (await coachContext(actor.userId, wid)) ? 'coach' : 'athlete';
  const page = role === 'coach' ? `/coach/${wid}/calendar/moi` : `/athlete/${wid}/setup`;
  return NextResponse.redirect(new URL(`${page}?google=${outcome}#google`, req.url), 303);
}
