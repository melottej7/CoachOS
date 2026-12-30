import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { logAuth, redirectTo, sameOrigin } from '@/server/auth/forms';
import { clientIp, overLimit, waitMinutes } from '@/server/rate-limit';
import { supabaseConfigured, supabaseServer } from '@/server/supabase/server';

/** Session du lien « Mot de passe oublié », vérifiée auprès de Supabase puis posée en cookies de ce navigateur. */
export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) return new NextResponse(null, { status: 404 });
  if (!sameOrigin(req)) return new NextResponse(null, { status: 403 });
  const wait = await overLimit('code.ip', clientIp(req));
  if (wait) {
    logAuth('rate_limited', 429);
    return redirectTo(req, '/forgot-password', { error: 'rate', wait: waitMinutes(wait) });
  }
  const form = await req.formData();
  const access_token = String(form.get('access_token') ?? '');
  const refresh_token = String(form.get('refresh_token') ?? '');
  if (!access_token || !refresh_token) return redirectTo(req, '/forgot-password', { error: 'incomplete' });
  try {
    const { error } = await (await supabaseServer()).auth.setSession({ access_token, refresh_token });
    if (!error) return redirectTo(req, '/reset-password');
    logAuth(error.code ?? 'recover_failed', error.status);
  } catch {
    logAuth('recover_invalid_token'); // jeton illisible : jamais recopié dans le journal
  }
  return redirectTo(req, '/forgot-password', { error: 'expired' });
}
