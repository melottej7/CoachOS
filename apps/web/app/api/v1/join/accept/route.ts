import type { NextRequest } from 'next/server';
import { joinWithLink } from '@/server/commands/join-links';
import { handleMutation } from '@/server/http';

/** joinWithLink · U · la personne connectée rejoint l’espace par son lien d’invitation, sans doublon (D-217). */
export async function POST(req: NextRequest) {
  return handleMutation(req, {}, 'roster', (ctx) => joinWithLink(ctx, ctx.body));
}
