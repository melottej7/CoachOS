import { NextResponse, type NextRequest } from 'next/server';
import { demoAuthEnabled } from '@/server/auth/session';
import { FAKE_STRAVA_CODE, stravaApi } from '@/server/strava/client';

/**
 * D-260 · Faux écran d’autorisation de Strava, pour la démonstration locale et les parcours de bout en bout seulement
 * (introuvable en production). « Autoriser » et « Annuler » reviennent au retour de CoachOS comme le ferait Strava.
 */
export async function GET(req: NextRequest) {
  if (!demoAuthEnabled() || stravaApi()?.mode !== 'fake') return new NextResponse(null, { status: 404 });
  const q = req.nextUrl.searchParams;
  const state = q.get('state') ?? '';
  let back: URL;
  try {
    back = new URL(q.get('redirect_uri') ?? '');
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (back.origin !== req.nextUrl.origin || back.pathname !== '/api/strava/callback') return new NextResponse(null, { status: 400 });
  const ok = new URL(back);
  ok.search = new URLSearchParams({ state, code: FAKE_STRAVA_CODE, scope: q.get('scope') ?? 'read,activity:read_all' }).toString();
  const no = new URL(back);
  no.search = new URLSearchParams({ state, error: 'access_denied' }).toString();
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Strava (simulation)</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 20px;color:#242428}h1{color:#fc4c02;font-size:22px}a{display:block;text-align:center;padding:14px;border-radius:6px;margin-top:12px;text-decoration:none;font-weight:600}.ok{background:#fc4c02;color:#fff}.no{border:1px solid #ccc;color:#242428}small{color:#666}</style></head>
<body><h1>Strava · simulation</h1><p><strong>CoachOS</strong> demande à voir les données de tes activités, y compris celles marquées « Moi seulement ».</p>
<p><small>Faux écran de démonstration : aucun compte Strava n’est utilisé.</small></p>
<a class="ok" href="${esc(ok.toString())}">Autoriser</a><a class="no" href="${esc(no.toString())}">Annuler</a></body></html>`;
  return new NextResponse(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
