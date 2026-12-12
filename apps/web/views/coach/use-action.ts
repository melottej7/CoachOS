'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { useIntent } from '@/components/use-intent';

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Une action = une intention idempotente, puis la page se relit (D-032).
 * Décision 2026-12-09-gestes-instantanes : `pending` reste vrai jusqu’à l’arrivée de la page relue ; le bouton ne se
 * rallume plus sur l’ancien écran le temps de la relecture.
 */
export function useAction() {
  const router = useRouter();
  const intent = useIntent<unknown>();
  const [refreshing, startRefresh] = useTransition();
  const act = async (method: Method, url: string, body: unknown = {}) => {
    const r = await intent.run(method, url, body);
    if (r !== null) startRefresh(() => router.refresh());
    return r !== null;
  };
  return { ...intent, pending: intent.pending || refreshing, act };
}
