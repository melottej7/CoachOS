import type { Actor } from './auth/session';

/**
 * D-211 · Le fondateur, seul lecteur des messages « Une idée, un souci ? ». Désigné par une variable du serveur que le
 * fondateur pose lui-même sur Vercel : COACHOS_FOUNDER_EMAILS (ses adresses de connexion, séparées par des virgules).
 * COACHOS_FOUNDER_IDS (identifiants de compte) sert à la démonstration et aux tests, où les comptes n’ont pas d’adresse.
 * Sans variable, personne ne lit la liste : les messages sont gardés en attendant.
 */
const list = (v: string | undefined) => (v ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

export function founderEmails(): string[] {
  return list(process.env.COACHOS_FOUNDER_EMAILS).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
}

export function isFounder(actor: Pick<Actor, 'userId' | 'email'> | null): boolean {
  if (!actor) return false;
  if (actor.email && founderEmails().includes(actor.email.trim().toLowerCase())) return true;
  return list(process.env.COACHOS_FOUNDER_IDS).includes(actor.userId.toLowerCase());
}
