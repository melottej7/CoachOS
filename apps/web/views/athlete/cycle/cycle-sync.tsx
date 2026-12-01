'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { syncFlags } from './cycle-store';

/**
 * D-213 · Monté dans l’espace élève : à chaque ouverture, accorde les jours « Pas de grosse séance » au carnet gardé
 * sur ce téléphone (les six semaines suivantes avancent avec le temps). Rien n’est lu ni envoyé sans carnet ni partage.
 */
export function CycleSync({ wid, userId, today }: { wid: string; userId: string; today: string }) {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    void syncFlags(userId, wid, today).then((days) => { if (days && live) router.refresh(); }).catch(() => undefined);
    return () => { live = false; };
  }, [wid, userId, today, router]);
  return null;
}
