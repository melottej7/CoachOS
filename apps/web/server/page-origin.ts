import { headers } from 'next/headers';

/** Adresse du site telle que le coach l’a ouverte (D-217 : le lien d’invitation s’affiche en entier, prêt à copier). */
export async function pageOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host);
  const proto = (h.get('x-forwarded-proto') ?? (local ? 'http' : 'https')).split(',')[0]!.trim();
  return `${proto}://${host}`;
}
