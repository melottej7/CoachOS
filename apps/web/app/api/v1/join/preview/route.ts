import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { sameOrigin } from '@/server/auth/forms';
import { getActor } from '@/server/auth/session';
import { previewJoinLink } from '@/server/commands/join-links';
import { AppError } from '@/server/errors';
import { errorPayload } from '@/server/http';
import { clientIp, overLimit, rateLimited } from '@/server/rate-limit';

/**
 * previewJoinLink · public avec un lien vivant : présentation de l’espace avant la création du compte (D-217).
 * Connecté·e : dit aussi si la personne est déjà élève ou coach de l’espace (aucune autre donnée).
 */
export async function POST(req: NextRequest) {
  const requestId = randomUUID();
  try {
    if (!sameOrigin(req)) throw new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Origine de la requête refusée.');
    const wait = await overLimit('preview.ip', clientIp(req)); // D-162 : 60 présentations par dix minutes et par connexion internet
    if (wait) throw rateLimited(wait);
    const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
    const actor = await getActor();
    const preview = await previewJoinLink(body?.token, actor?.userId ?? null);
    return NextResponse.json(preview, { status: 200, headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    const e = error instanceof AppError ? error : new AppError('TEMPORARILY_UNAVAILABLE', 'Service momentanément indisponible. Réessaie.');
    const retry = e.code === 'RATE_LIMITED' ? { 'retry-after': String(e.details?.retryAfter ?? 60) } : undefined;
    return NextResponse.json(errorPayload(e, requestId), { status: e.status, headers: retry });
  }
}
