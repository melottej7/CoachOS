'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { CSSProperties } from 'react';
import { Icon, type IconName } from './icons';
import { useTapped } from './nav-progress';
import s from './nav.module.css';

export interface TabItem { href: string; label: string; icon: IconName; count?: number; also?: string[]; tour?: string }

/** Onglets de l’élève. L’onglet actif suit l’adresse (et ses sous-pages déclarées dans `also`). */
export function TabBar({ items, label, hideOn = [] }: { items: TabItem[]; label: string;
  /** Audit d’usage (T5) : pages où les onglets se retirent (« Suivre » : aucun onglet touchable pendant une série). */
  hideOn?: string[] }) {
  const path = usePathname() ?? '';
  const [tapped, tap] = useTapped();
  const active = (t: TabItem) => (tapped ? t.href === tapped : [t.href, ...(t.also ?? [])].some((p) => path === p || path.startsWith(`${p}/`)));
  if (hideOn.some((p) => path.includes(p))) return null;
  return (
    <nav className={s.tabbar} aria-label={label} style={{ '--n': items.length } as CSSProperties}>
      {items.map((t) => (
        <Link key={t.href} href={t.href} className={s.tab} aria-current={active(t) ? 'page' : undefined} data-tour={t.tour} onClick={(e) => tap(t.href, e)}>
          <Icon name={t.icon} size={22} />
          <span>{t.label}</span>
          {t.count ? <span className={s.count} aria-label={`${t.count} non lu${t.count > 1 ? 's' : ''}`}>{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

