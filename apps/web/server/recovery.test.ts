import { describe, expect, it } from 'vitest';
import { CONFIRM_TYPES, normalizeCode } from './auth/recovery';
import { otherBrowser, readRecoveryHash } from './auth/recovery-link';

describe('code de « Mot de passe oublié » (bilan produit, iPhone)', () => {
  it('accepte 6 chiffres, espaces compris, et rien d’autre', () => {
    expect(normalizeCode('123456')).toBe('123456');
    expect(normalizeCode(' 123 456 ')).toBe('123456');
    expect(normalizeCode('12345')).toBeNull();
    expect(normalizeCode('1234567')).toBeNull();
    expect(normalizeCode('12a456')).toBeNull();
  });
  it('ne vérifie que les types de lien connus', () => {
    expect(CONFIRM_TYPES).toEqual(['recovery', 'signup', 'email', 'invite']);
  });
});

describe('lien « Mot de passe oublié » ouvert dans n’importe quel navigateur', () => {
  it('lit la session après le « # »', () => {
    expect(readRecoveryHash('#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery'))
      .toEqual({ ok: true, accessToken: 'a.b.c', refreshToken: 'r1' });
  });
  it('distingue un lien usé d’un lien incomplet ou d’un autre type', () => {
    expect(readRecoveryHash('#error=access_denied&error_code=otp_expired')).toEqual({ ok: false, error: 'expired' });
    expect(readRecoveryHash('')).toEqual({ ok: false, error: 'incomplete' });
    expect(readRecoveryHash('#access_token=a.b.c&type=recovery')).toEqual({ ok: false, error: 'incomplete' });
    expect(readRecoveryHash('#access_token=a.b.c&refresh_token=r1&type=magiclink')).toEqual({ ok: false, error: 'incomplete' });
  });
  it('ne parle d’un autre navigateur que lorsque c’est la cause', () => {
    expect(otherBrowser('pkce_code_verifier_not_found')).toBe(true);
    expect(otherBrowser('bad_code_verifier')).toBe(true);
    expect(otherBrowser('flow_state_expired')).toBe(false);
    expect(otherBrowser(undefined)).toBe(false);
  });
});
