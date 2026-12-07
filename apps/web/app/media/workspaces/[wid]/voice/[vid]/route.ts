import { NextResponse, type NextRequest } from 'next/server';
import { getActor } from '@/server/auth/session';
import { byteRange } from '@/server/byte-range';
import { isUuid } from '@/server/repo/context';
import { readVoice } from '@/server/repo/messages';

/**
 * Vocal privé : session requise, accès vérifié par le message qui le porte ; jamais mis en cache partagé.
 * D-273 : répond aux plages d’octets (206) ; sans elles, Safari (iPhone, Mac) refuse de lire le vocal.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ wid: string; vid: string }> }) {
  const { wid, vid } = await params;
  if (!isUuid(wid) || !isUuid(vid)) return new NextResponse(null, { status: 404 });
  const actor = await getActor();
  if (!actor) return new NextResponse(null, { status: 401 });
  const voice = await readVoice(actor.userId, wid, vid);
  if (!voice) return new NextResponse(null, { status: 404 });
  const bytes = new Uint8Array(voice.bytes);
  const headers: Record<string, string> = {
    'content-type': voice.type,
    'accept-ranges': 'bytes',
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'",
    'content-disposition': 'inline',
  };
  const range = byteRange(req.headers.get('range'), bytes.length);
  if (range === 'invalid') return new NextResponse(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${bytes.length}` } });
  if (range) {
    const part = bytes.subarray(range.start, range.end + 1);
    return new NextResponse(part, { status: 206, headers: { ...headers, 'content-length': String(part.length), 'content-range': `bytes ${range.start}-${range.end}/${bytes.length}` } });
  }
  return new NextResponse(bytes, { status: 200, headers: { ...headers, 'content-length': String(bytes.length) } });
}
