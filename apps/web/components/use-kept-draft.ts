'use client';

import { useEffect, useRef, useState } from 'react';

const PREFIX = 'coachos:saisie:';
/** Une saisie abandonnée depuis plus d’un jour n’est plus proposée. */
const MAX_AGE_MS = 24 * 3600_000;

/**
 * Un formulaire commencé survit à un retour en arrière ou à un rechargement (30 décembre 2026) : gardé dans l’onglet
 * seulement (`sessionStorage`), jamais envoyé, effacé à l’enregistrement. Au retour, il est proposé, pas imposé :
 * `found` porte la saisie retrouvée jusqu’à « Reprendre » ou « Effacer ». `key` nomme l’espace, l’élève et la séance.
 */
export function useKeptDraft<T>(key: string, value: T, valid: (v: unknown) => v is T): { found: T | null; clear: () => void; done: () => void } {
  const [found, setFound] = useState<T | null>(null);
  const first = useRef(JSON.stringify(value));
  const over = useRef(false);
  const now = JSON.stringify(value);
  const drop = () => { try { sessionStorage.removeItem(PREFIX + key); } catch { /* stockage indisponible : commodité seulement */ } };
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PREFIX + key);
      if (!raw) return;
      const kept = JSON.parse(raw) as { at?: number; value?: unknown };
      if (typeof kept.at === 'number' && Date.now() - kept.at < MAX_AGE_MS && valid(kept.value) && JSON.stringify(kept.value) !== first.current) setFound(kept.value);
      else sessionStorage.removeItem(PREFIX + key);
    } catch { /* rien à reprendre */ }
    // Lu une seule fois, à l’ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (over.current || now === first.current) return;
    const t = setTimeout(() => { try { sessionStorage.setItem(PREFIX + key, `{"at":${Date.now()},"value":${now}}`); } catch { /* idem */ } }, 250);
    return () => clearTimeout(t);
  }, [key, now]);
  return {
    found,
    clear: () => { setFound(null); drop(); },
    /** Enregistré ou abandonné exprès : plus rien n’est gardé. */
    done: () => { over.current = true; setFound(null); drop(); },
  };
}
