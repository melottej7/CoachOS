'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import s from './nav-progress.module.css';

/**
 * Vitesse ressentie (décision 2026-12-09-reponse-au-toucher) : dès qu’un lien interne est touché, un trait fin
 * avance en haut de l’écran jusqu’à l’arrivée de la page ; l’ancienne page reste lisible en attendant.
 * Rien n’apparaît pour une page qui arrive en moins de 100 ms (délai en CSS). Sécurité : le trait s’efface après 8 s.
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams()?.toString();
  const [on, setOn] = useState(false);

  useEffect(() => { setOn(false); }, [path, search]);

  useEffect(() => {
    function click(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || /^\/(api|media|auth)\//.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setOn(true);
    }
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, []);

  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 8000);
    return () => clearTimeout(t);
  }, [on]);

  return on ? <div className={s.bar} role="progressbar" aria-label="Ouverture de la page" /> : null;
}

/**
 * L’onglet touché s’allume tout de suite, avant l’arrivée de la page ; l’adresse reprend la main dès qu’elle change.
 */
export function useTapped(): [string | null, (href: string, e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => void] {
  const path = usePathname();
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => { setTapped(null); }, [path]);
  return [tapped, (href, e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setTapped(href); }];
}
