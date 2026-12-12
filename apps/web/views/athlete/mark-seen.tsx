'use client';

import { useEffect } from 'react';
import { mutate, newKey } from '@/components/api-client';

/**
 * Décision 2026-12-08-vue-par-eleve · Dit au coach que l’élève a ouvert sa séance publiée. Seulement quand la page est
 * vraiment affichée (pas une page gardée hors ligne ni préchargée), une fois par version ; sans rien montrer à l’élève.
 */
export function MarkSeen({ wid, sid, revision }: { wid: string; sid: string; revision: number }) {
  useEffect(() => {
    const key = `coachos-seen-${sid}`;
    const send = () => {
      if (document.visibilityState !== 'visible') return;
      try { if (Number(sessionStorage.getItem(key)) >= revision) return; } catch { /* navigation privée */ }
      void mutate('POST', `/api/v1/workspaces/${wid}/athlete-sessions/${sid}/seen`, { publishedRevision: revision }, newKey()).then((r) => {
        if (r.ok) try { sessionStorage.setItem(key, String(revision)); } catch { /* navigation privée */ }
      });
    };
    send();
    document.addEventListener('visibilitychange', send);
    return () => document.removeEventListener('visibilitychange', send);
  }, [wid, sid, revision]);
  return null;
}
