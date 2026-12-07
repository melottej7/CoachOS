import { NextResponse, type NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { startStravaConnect } from '@/server/commands/strava';
import { pageOrigin } from '@/server/page-origin';
import { isUuid } from '@/server/repo/context';

/**
 * D-260 · « Relier Strava » (Profil de l’élève) : session requise, élève actif de l’espace, puis départ vers Strava.
 * En cas d’échec, retour au Profil avec un message clair, jamais une page d’erreur.
 */
export async function GET(req: NextRequest) {
  const wid = req.nextUrl.searchParams.get('w') ?? '';
  if (!isUuid(wid)) return new NextResponse(null, { status: 404 });
  const actor = await getActor();
  if (!actor) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/athlete/${wid}/setup#strava`)}`, req.url), 303);
  const profile = new URL(`/athlete/${wid}/setup`, req.url);
  try {
    const url = await startStravaConnect(actor.userId, wid, await pageOrigin());
    return NextResponse.redirect(url, 303);
  } catch {
    profile.searchParams.set('strava', 'indisponible');
    return NextResponse.redirect(profile, 303);
  }
}
