import { randomUUID } from 'node:crypto';
import { after, NextResponse, type NextRequest } from 'next/server';
import { normalizeEmail } from '@coachos/domain';
import { logAuth, sameOrigin } from '@/server/auth/forms';
import { DEMO_COOKIE, demoAuthEnabled } from '@/server/auth/session';
import { joinWithLink, registerFromJoinLink } from '@/server/commands/join-links';
import { flushNotificationEmails } from '@/server/commands/notifications';
import { flushPushNotifications } from '@/server/commands/push';
import type { CreateAuthUser } from '@/server/commands/invitations';
import { sha256 } from '@/server/crypto';
import { getDb } from '@/server/db/client';
import { AppError } from '@/server/errors';
import { reportError } from '@/server/error-report';
import { errorPayload } from '@/server/http';
import { clientIp, overLimit, rateLimited } from '@/server/rate-limit';
import { createConfirmedUser } from '@/server/supabase/admin';
import { supabaseConfigured, supabaseServer } from '@/server/supabase/server';

/**
 * D-217 · Création du compte depuis le lien d’invitation de l’espace, connexion, puis arrivée comme élève.
 * Hors contrat OpenAPI : l’inscription relève de Supabase Auth ; la réponse suit joinWithLink.
 * En démonstration (développement seulement, sans Supabase), le compte est créé dans la base locale et l’identité de
 * démonstration est posée : les parcours de bout en bout jouent ainsi l’inscription complète.
 */

/** Démonstration : comptes dans la table locale auth.users (PGlite), adresse unique. */
const createDemoUser: CreateAuthUser = async ({ email }) => {
  const db = await getDb();
  const taken = await db.query('select 1 from auth.users where lower(email) = $1 limit 1', [email]);
  if (taken.rows.length) return { exists: true };
  const id = randomUUID();
  await db.query('insert into auth.users(id, email) values ($1, $2)', [id, email]);
  return { userId: id };
};

export async function POST(req: NextRequest) {
  const requestId = randomUUID();
  const demo = !supabaseConfigured() && demoAuthEnabled();
  if (!supabaseConfigured() && !demo) return new NextResponse(null, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json(errorPayload(new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Origine de la requête refusée.'), requestId), { status: 403 });
  try {
    const body: unknown = await req.json().catch(() => null);
    const raw = (body && typeof body === 'object' ? body : {}) as { email?: unknown; token?: unknown };
    // Limites d’essais (D-162, D-217), comptées hors transaction : par connexion internet, par adresse et par lien.
    const checks: [Parameters<typeof overLimit>[0], string][] = [['join.ip', clientIp(req)]];
    if (typeof raw.email === 'string' && raw.email.trim()) checks.push(['join.email', normalizeEmail(raw.email)]);
    if (typeof raw.token === 'string' && raw.token) checks.push(['join.link', sha256(raw.token).toString('hex')]);
    for (const [bucket, value] of checks) {
      const wait = await overLimit(bucket, value);
      if (wait) throw rateLimited(wait);
    }
    const reg = await registerFromJoinLink(body, demo ? createDemoUser : createConfirmedUser);
    if (!demo) {
      const { error } = await (await supabaseServer()).auth.signInWithPassword({ email: reg.email, password: reg.password });
      if (error) {
        logAuth(error.code ?? 'signin_after_register_failed', error.status);
        throw new AppError('TEMPORARILY_UNAVAILABLE', 'Compte créé, mais la connexion a échoué. Connecte-toi avec ton adresse et ton mot de passe : ton lien reste valable.');
      }
    }
    const joined = await joinWithLink(
      { actorId: reg.userId, idempotencyKey: randomUUID(), requestId },
      { token: reg.token, privacyAccepted: true, ...(reg.timeZone ? { timeZone: reg.timeZone } : {}) },
    );
    // D-218 : le coach est prévenu tout de suite (e-mail et rappel sur son téléphone), après la réponse, sans la retarder.
    const origin = new URL(req.url).origin;
    after(async () => {
      await flushNotificationEmails(origin).catch(() => undefined);
      await flushPushNotifications(origin).catch(() => undefined);
    });
    const res = NextResponse.json(joined.body, { status: 200 });
    if (demo) res.cookies.set(DEMO_COOKIE, reg.userId, { httpOnly: true, sameSite: 'lax', path: '/', secure: false });
    return res;
  } catch (error) {
    if (error instanceof AppError) {
      const retry = error.code === 'RATE_LIMITED' ? { 'retry-after': String(error.details?.retryAfter ?? 60) } : undefined;
      return NextResponse.json(errorPayload(error, requestId), { status: error.status, headers: retry });
    }
    console.error(JSON.stringify({ reqId: requestId, module: 'auth', code: 'UNEXPECTED' }));
    await reportError(error, { module: 'auth', code: 'UNEXPECTED', requestId }); // D-168
    return NextResponse.json(errorPayload(new AppError('TEMPORARILY_UNAVAILABLE', 'Service momentanément indisponible. Réessaie.'), requestId), { status: 503 });
  }
}
