'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import { cx } from './cx';
import s from './popover.module.css';

/**
 * Menu ou petit formulaire qui s’ouvre sous un bouton (plus d’actions, reporter, créneau). Bouton natif (summary),
 * fermé par Échap (le focus revient au bouton), un clic ailleurs, ou `close()` passé aux enfants.
 * `iconOnly` : bouton carré avec un nom obligatoire (`label`).
 */
export function Popover({ label, icon, iconOnly, text, align = 'end', primary, children }:
  { label: string; icon?: IconName; iconOnly?: boolean; text?: ReactNode; align?: 'start' | 'end'; /** Action principale de l’écran (bouton plein). */ primary?: boolean; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => {
    const onEvent = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      // Chemin du clic tel qu’il était au moment du clic : un élément du menu remplacé pendant le clic (étape suivante
      // d’un petit formulaire) compte encore comme « dedans » (D-158).
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !e.composedPath().includes(d)) {
        d.open = false;
        if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('click', onEvent);
    document.addEventListener('keydown', onEvent);
    return () => { document.removeEventListener('click', onEvent); document.removeEventListener('keydown', onEvent); };
  }, []);
  // D-257 : le panneau reste dans l’écran (bouton à gauche sur téléphone, à droite sur ordinateur) : décalé s’il déborde.
  const keepInView = () => {
    const p = panel.current;
    if (!ref.current?.open || !p) return;
    p.style.translate = '';
    const r = p.getBoundingClientRect();
    const dx = r.left < 8 ? 8 - r.left : r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : 0;
    if (dx) p.style.translate = `${dx}px 0`;
  };
  return (
    <details ref={ref} className={s.popover} onToggle={keepInView}>
      <summary className={cx(s.trigger, iconOnly && s.iconOnly, primary && s.primary)} aria-label={iconOnly || (text !== undefined && typeof text !== 'string') ? label : undefined} title={iconOnly ? label : undefined}>
        {icon ? <Icon name={icon} size={16} /> : null}{iconOnly ? null : (text ?? label)}
      </summary>
      <div ref={panel} className={cx(s.panel, align === 'start' ? s.start : s.end)}>{children(close)}</div>
    </details>
  );
}

/** Ligne d’action dans un menu. */
export function MenuItem({ onClick, icon, tone, children, disabled, pressed }: { onClick: () => void; icon?: IconName; tone?: 'danger'; children: ReactNode; disabled?: boolean; /** Choix à bascule (D-214) */ pressed?: boolean }) {
  return (
    <button type="button" className={cx(s.item, tone === 'danger' && s.danger)} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      {icon ? <Icon name={icon} size={16} /> : null}{children}
    </button>
  );
}

/** Lien dans un menu (page d’aide, autre écran) : même allure qu’une ligne d’action. */
export function MenuLink({ href, icon, children, external }: { href: string; icon?: IconName; children: ReactNode; external?: boolean }) {
  const inner = <>{icon ? <Icon name={icon} size={16} /> : null}{children}</>;
  return external
    ? <a className={s.item} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>
    : <Link className={s.item} href={href}>{inner}</Link>;
}
