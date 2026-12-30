'use client';

import { useEffect, useRef, useState } from 'react';

const PREFIX = 'coachos:texte:';

/**
 * Un texte commencé survit à un retour en arrière ou à un rechargement (30 décembre 2026) : gardé dans l’onglet seulement
 * (`sessionStorage`), jamais envoyé, effacé dès qu’il est parti ou vidé. `key` nomme l’espace, l’élève et le rôle.
 * `write(texte)` pour ce que la personne tape ; `write(texte, false)` pour un texte posé par l’application (IA, champ
 * vidé le temps de l’envoi) : la copie gardée ne bouge pas.
 */
export function useKeptText(key: string | null, initial = ''): [text: string, write: (next: string | ((now: string) => string), keep?: boolean) => void, forget: () => void] {
  const [text, setText] = useState(initial);
  const touched = useRef(false);
  const store = (v: string) => {
    if (!key) return;
    try { if (v.trim()) sessionStorage.setItem(PREFIX + key, v); else sessionStorage.removeItem(PREFIX + key); } catch { /* stockage indisponible : commodité seulement */ }
  };
  useEffect(() => {
    if (!key || touched.current) return;
    try { const kept = sessionStorage.getItem(PREFIX + key); if (kept) setText(kept); } catch { /* rien à reprendre */ }
  }, [key]);
  return [text, (next, keep = true) => { touched.current = true; setText(next); if (keep && typeof next === 'string') store(next); }, () => store('')];
}
