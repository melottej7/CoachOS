import { NextResponse, type NextRequest } from 'next/server';
import { redirectTo } from '@/server/auth/forms';
import { otherBrowser } from '@/server/auth/recovery-link';
import { safeNext, supabaseServer } from '@/server/supabase/server';

/**
 * X03 : finaliser l’identification (échange du code PKCE contre une session), puis destination locale.
 * « Mot de passe oublié » (décision 2026-12-30-mot-de-passe-oublie) : le lien n’a pas de code, sa session est après le
 * « # », que la redirection conserve et que la page `/reset-password/lien` lit. Un échec y mène à une nouvelle demande.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const code = params.get('code');
  const next = safeNext(params.get('next'));
  const recovery = next === '/reset-password';
  const fail = (error: 'link' | 'browser') => recovery
    ? redirectTo(req, '/forgot-password', { error: error === 'browser' ? 'browser' : 'expired' })
    : redirectTo(req, '/login', { error, next });
  if (!code) {
    if (recovery && !params.get('error') && !params.get('error_code')) return redirectTo(req, '/reset-password/lien');
    return fail('link');
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.warn(JSON.stringify({ module: 'auth', code: error.code ?? 'exchange_failed' }));
    return fail(otherBrowser(error.code) ? 'browser' : 'link');
  }
  return NextResponse.redirect(new URL(next === '/' ? '/choose-workspace' : next, req.url), 303);
}
