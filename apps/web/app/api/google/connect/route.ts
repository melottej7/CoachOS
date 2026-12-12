import { NextResponse, type NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { startGoogleConnect } from '@/server/commands/google-calendar';
import { pageOrigin } from '@/server/page-origin';
import { isUuid } from '@/server/repo/context';

/**
 * décision 2026-12-12-google-agenda · « Relier Google Agenda » (coach : Calendrier › « Le mien » ; élève : Profil) : session requise, puis départ
 * vers Google. En cas d’échec, retour à la page d’où l’on vient avec un message clair, jamais une page d’erreur.
 */
export async function GET(req: NextRequest) {
  const wid = req.nextUrl.searchParams.get('w') ?? '';
  if (!isUuid(wid)) return new NextResponse(null, { status: 404 });
  const actor = await getActor();
  if (!actor) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/api/google/connect?w=${wid}`)}`, req.url), 303);
  try {
    return NextResponse.redirect(await startGoogleConnect(actor.userId, wid, await pageOrigin()), 303);
  } catch {
    return NextResponse.redirect(new URL(`/api/google/callback?w=${wid}&error=indisponible`, req.url), 303);
  }
}
