import { NextResponse, type NextRequest } from 'next/server';
import { demoAuthEnabled } from '@/server/auth/session';
import { FAKE_GOOGLE_CODE, GOOGLE_SCOPES, googleApi } from '@/server/google/client';

/**
 * décision 2026-12-12-google-agenda · Faux écran d’autorisation de Google, pour la démonstration locale et les parcours de bout en bout seulement
 * (introuvable en production). « Autoriser » et « Annuler » reviennent au retour de CoachOS comme le ferait Google.
 */
export async function GET(req: NextRequest) {
  if (!demoAuthEnabled() || googleApi()?.mode !== 'fake') return new NextResponse(null, { status: 404 });
  const q = req.nextUrl.searchParams;
  const state = q.get('state') ?? '';
  let back: URL;
  try {
    back = new URL(q.get('redirect_uri') ?? '');
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (back.origin !== req.nextUrl.origin || back.pathname !== '/api/google/callback') return new NextResponse(null, { status: 400 });
  const ok = new URL(back);
  ok.search = new URLSearchParams({ state, code: FAKE_GOOGLE_CODE, scope: GOOGLE_SCOPES.join(' ') }).toString();
  const no = new URL(back);
  no.search = new URLSearchParams({ state, error: 'access_denied' }).toString();
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google (simulation)</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 20px;color:#202124}h1{font-size:22px}a{display:block;text-align:center;padding:14px;border-radius:6px;margin-top:12px;text-decoration:none;font-weight:600}.ok{background:#1a73e8;color:#fff}.no{border:1px solid #ccc;color:#202124}small{color:#666}</style></head>
<body><h1>Google · simulation</h1><p><strong>CoachOS</strong> demande à créer un agenda « CoachOS » et à voir tes disponibilités (occupé ou libre).</p>
<p><small>Faux écran de démonstration : aucun compte Google n’est utilisé.</small></p>
<a class="ok" href="${esc(ok.toString())}">Autoriser</a><a class="no" href="${esc(no.toString())}">Annuler</a></body></html>`;
  return new NextResponse(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
