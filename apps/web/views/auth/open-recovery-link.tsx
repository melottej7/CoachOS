'use client';

import { useEffect, useRef } from 'react';
import { readRecoveryHash } from '@/server/auth/recovery-link';

/** Lit la session après le « # », l’efface de l’adresse et de l’historique, puis la confie au serveur (cookies). */
export function OpenRecoveryLink() {
  const form = useRef<HTMLFormElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !form.current) return;
    done.current = true;
    const link = readRecoveryHash(window.location.hash);
    window.history.replaceState(null, '', window.location.pathname);
    if (!link.ok) {
      window.location.replace(`/forgot-password?error=${link.error}`);
      return;
    }
    (form.current.elements.namedItem('access_token') as HTMLInputElement).value = link.accessToken;
    (form.current.elements.namedItem('refresh_token') as HTMLInputElement).value = link.refreshToken;
    form.current.submit();
  }, []);
  return (
    <form ref={form} action="/auth/recover" method="post" hidden>
      <input type="hidden" name="access_token" />
      <input type="hidden" name="refresh_token" />
    </form>
  );
}
