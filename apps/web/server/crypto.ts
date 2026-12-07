import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { normalizeEmail } from '@coachos/domain';

/** Jeton d’invitation : 32 octets aléatoires, envoyés une seule fois, jamais stockés ni journalisés. */
export function newInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

const DEV_KEY = 'coachos-dev-only-invitation-hmac-key';

function hmacKey(): string {
  const key = process.env.COACHOS_INVITE_HMAC_KEY;
  if (key && key.length >= 32) return key;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('COACHOS_INVITE_HMAC_KEY (32 caractères ou plus) est requis en production');
  }
  return DEV_KEY;
}

/**
 * D-149 · Jeton d’un lien d’invitation remis au coach (« Copier le lien ») : dérivé de l’identifiant de l’invitation
 * par la clé secrète du serveur. Il peut être redonné au coach sans jamais être stocké : la base ne garde que son empreinte.
 */
export function linkInvitationToken(invitationId: string): string {
  return createHmac('sha256', hmacKey()).update(`invitation-link:${invitationId}`).digest('base64url');
}

/**
 * D-217 · Jeton du lien d’invitation de l’espace, dérivé de son identifiant comme D-149 : le coach le retrouve à tout
 * moment sans qu’il soit stocké ; la base ne garde que son empreinte. Préfixe distinct : jamais égal à un jeton nominatif.
 */
export function joinLinkToken(linkId: string): string {
  return createHmac('sha256', hmacKey()).update(`join-link:${linkId}`).digest('base64url');
}

/** Empreinte de l’adresse invitée : permet de vérifier l’identité sans stocker l’e-mail en clair. */
export function emailHmac(email: string): Buffer {
  return createHmac('sha256', hmacKey()).update(normalizeEmail(email)).digest();
}

/**
 * D-260 · Jetons d’un service relié (Strava) chiffrés au repos : AES-256-GCM, clé dérivée (HKDF) de la clé secrète du
 * serveur avec une étiquette propre. Une copie de la base ne suffit pas à lire les jetons. Format : `v1.iv.tag.texte`.
 */
function sealKey(): Buffer {
  return Buffer.from(hkdfSync('sha256', hmacKey(), 'coachos', 'service-tokens:v1', 32));
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', sealKey(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

/** Texte en clair, ou null si le jeton a été altéré ou chiffré avec une autre clé. */
export function openSecret(sealed: string): string | null {
  const [v, iv, tag, body] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || body === undefined) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', sealKey(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
