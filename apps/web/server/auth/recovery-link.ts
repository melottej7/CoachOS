/**
 * Lien de l’e-mail « Mot de passe oublié » envoyé par Supabase (décision 2026-12-30-mot-de-passe-oublie). Module sans
 * dépendance serveur : la page qui ouvre le lien le lit aussi. La session arrive après le « # » de l’adresse, que le
 * navigateur n’envoie jamais au serveur : le lien marche donc dans n’importe quel navigateur, sans secret gardé.
 */
export type RecoveryHash = { ok: true; accessToken: string; refreshToken: string } | { ok: false; error: 'expired' | 'incomplete' };

export function readRecoveryHash(hash: string): RecoveryHash {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.get('error') || p.get('error_code')) return { ok: false, error: 'expired' };
  const accessToken = p.get('access_token');
  const refreshToken = p.get('refresh_token');
  if (!accessToken || !refreshToken || p.get('type') !== 'recovery') return { ok: false, error: 'incomplete' };
  return { ok: true, accessToken, refreshToken };
}

/** L’échec vient-il du navigateur (secret PKCE absent ou d’une autre demande) plutôt que du lien lui-même ? */
export function otherBrowser(code: string | undefined): boolean {
  return code === 'pkce_code_verifier_not_found' || code === 'bad_code_verifier';
}
