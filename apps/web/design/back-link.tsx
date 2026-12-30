'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Icon } from './icons';
import { useBack } from './nav-history';
import s from './nav.module.css';

/** Une page principale (onglet de la barre du bas) et les pages qui lui appartiennent. */
export interface BackRoot { href: string; also?: string[] }

/**
 * D-265 · « Retour » d’un espace, sur toute page, pages principales comprises : la page précédente si l’on a navigué dans
 * CoachOS ; sinon la page d’où l’on vient (`from`), la page principale dont celle-ci dépend, ou l’accueil. Rien seulement
 * sur l’accueil ouvert directement (nulle part où aller) et sur les pages qui ont leur propre sortie (`except`).
 */
export function useSpaceBack({ roots, home, except = [] }: { roots: BackRoot[]; home: string; except?: string[] }) {
  const pathname = usePathname() ?? '';
  const params = useSearchParams();
  const from = params.get('from');
  const owner = roots.find((r) => [r.href, ...(r.also ?? [])].some((p) => pathname.startsWith(`${p}/`)));
  const fallback = pathname === home ? null
    : from && /^\/(coach|athlete)\//.test(from) && !from.startsWith('//') ? from
      // Une rubrique des Paramètres revient au menu des Paramètres, même ouverte directement (30 décembre 2026).
      : pathname.endsWith('/settings') && params.has('onglet') ? pathname
        : owner?.href ?? home;
  const back = useBack(fallback);
  return { ...back, hidden: except.some((x) => pathname.endsWith(x)) };
}

/** La flèche de l’en-tête (téléphone). */
export function BackLink(props: { roots: BackRoot[]; home: string; except?: string[] }) {
  const { can, go, hidden } = useSpaceBack(props);
  if (hidden || !can) return null;
  return (
    <button type="button" className={s.back} aria-label="Revenir en arrière" onClick={go}>
      <Icon name="chevronLeft" size={24} />
    </button>
  );
}

/** D-265 · Pages hors espace (compte, textes légaux) : la flèche n’apparaît que si l’on vient d’une page de CoachOS. */
export function HistoryBack() {
  const { can, go } = useBack(null);
  if (!can) return null;
  return (
    <button type="button" className={s.back} aria-label="Revenir en arrière" onClick={go}>
      <Icon name="chevronLeft" size={24} />
    </button>
  );
}
