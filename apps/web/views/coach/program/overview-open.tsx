'use client';

import { useEffect } from 'react';

/**
 * Décision 2026-12-30-programme-vue-ensemble · Une barre du graphique mène à sa semaine (#semaine-…) et l’ouvre. Sans
 * JavaScript, le lien descend quand même jusqu’à la semaine.
 */
export function OpenWeekFromHash() {
  useEffect(() => {
    const open = (id: string) => {
      const el = id.startsWith('semaine-') ? document.getElementById(id) : null;
      const d = el instanceof HTMLDetailsElement ? el : el?.querySelector('details');
      if (d) d.open = true;
    };
    open(decodeURIComponent(window.location.hash.slice(1)));
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href^="#semaine-"]') : null;
      if (a) open(a.getAttribute('href')!.slice(1));
    };
    // En phase de capture : la semaine est ouverte avant que le navigateur calcule où descendre.
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
