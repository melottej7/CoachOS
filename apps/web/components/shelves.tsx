'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import s from './shelves.module.css';

export interface Shelf { /** Ancre du rayon, dans l’adresse (« #blocs »). */ id: string; label: string; count?: number; panel: ReactNode; /** Repère de la visite guidée. */ tour?: string }

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * 30 décembre 2026 · Une page longue rangée en rayons, un à la fois. L’adresse garde le rayon ouvert (« #blocs »), donc un
 * lien y mène et un retour en arrière le retrouve ; l’historique ne s’allonge pas. Une ancre située dans un rayon
 * (« #refs ») ouvre ce rayon, puis descend jusqu’à elle.
 */
export function Shelves({ tabs, initial, label = 'Sur cette page' }: { tabs: Shelf[]; initial?: string; label?: string }) {
  const [open, setOpen] = useState(initial ?? tabs[0]?.id ?? '');
  const nav = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const goal = useRef<string | null>(null);
  const centered = useRef(open);

  /** Ouvre le rayon qui contient l’ancre ; faux si elle n’est pas dans cette page. */
  const show = useCallback((hash: string) => {
    const id = decodeURIComponent(hash.replace(/^#/, ''));
    const el = id ? document.getElementById(id) : null;
    const shelf = el && root.current?.contains(el) ? el.closest<HTMLElement>('[data-shelf]')?.dataset.shelf : null;
    if (!shelf) return false;
    goal.current = shelf === id ? null : id;
    setOpen(shelf);
    return true;
  }, []);

  useBeforePaint(() => {
    // Touché pendant le chargement, un rayon n’attend pas : Next remet parfois l’adresse d’avant et perd l’ancre, mais le
    // navigateur garde sa cible (« :target ») et l’événement porte la nouvelle adresse.
    const keep = (hash: string) => { if (location.hash !== hash) window.history.replaceState(window.history.state, '', hash); };
    const target = document.querySelector(':target')?.id;
    const first = location.hash || (target ? `#${target}` : '');
    if (first && show(first)) keep(first);
    const onHash = (e: HashChangeEvent) => { const { hash } = new URL(e.newURL); if (hash && show(hash)) { keep(hash); scroll(); } };
    // Un lien interne de Next change l’adresse sans prévenir (« hashchange » ne part pas) : on lit le clic lui-même.
    const onClick = (e: globalThis.MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a?.hash || a.pathname !== location.pathname || nav.current?.contains(a) || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (show(a.hash)) scroll();
    };
    const scroll = () => requestAnimationFrame(() => { document.getElementById(goal.current ?? '')?.scrollIntoView(); goal.current = null; });
    window.addEventListener('hashchange', onHash);
    document.addEventListener('click', onClick);
    return () => { window.removeEventListener('hashchange', onHash); document.removeEventListener('click', onClick); };
  }, [show]);

  useEffect(() => {
    // Arrivée sur une ancre d’un rayon qui était fermé : le navigateur n’a pas pu y descendre.
    if (goal.current) { document.getElementById(goal.current)?.scrollIntoView(); goal.current = null; }
    // Au téléphone, le rayon qu’on vient d’ouvrir revient au milieu de la rangée ; au chargement elle ne bouge pas sous le doigt.
    if (open === centered.current) return;
    centered.current = open;
    const row = nav.current, el = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && el && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2);
  }, [open]);

  const pick = (e: MouseEvent, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.history.replaceState(window.history.state, '', `#${id}`);
    setOpen(id);
  };
  return (
    <>
      <nav aria-label={label} className={s.tabs} ref={nav}>
        {tabs.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={s.tab} aria-current={open === t.id ? 'true' : undefined} data-tour={t.tour} onClick={(e) => pick(e, t.id)}>
            {t.label}{t.count === undefined ? null : <span className={s.count}><span className="ds-visually-hidden"> · </span>{t.count}</span>}
          </a>
        ))}
      </nav>
      <div ref={root}>
        {tabs.map((t) => <div key={t.id} id={t.id} data-shelf={t.id} hidden={open !== t.id} className={s.shelf}>{t.panel}</div>)}
      </div>
    </>
  );
}
