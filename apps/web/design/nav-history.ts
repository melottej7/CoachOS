'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Demande du fondateur (D-265) · « Il faut pouvoir revenir en arrière à n’importe quel moment. » Une fois CoachOS installée
 * sur le téléphone, il n’y a plus de bouton « précédent » du navigateur. CoachOS retient donc le chemin parcouru depuis
 * l’entrée dans l’application : « Retour » y revient pas à pas ; sans chemin (lien d’une notification, page rechargée),
 * il mène à la page dont celle-ci dépend.
 */

/** Pages d’avant l’entrée (connexion, démonstration, invitation) : une fois entré, « Retour » n’y ramène pas. */
const OUTSIDE = /^\/(login|demo|signup|auth|forgot-password|reset-password|invite|rejoindre)(\/|$)/;
const MAX = 100;

/**
 * Chemin après une navigation vers `path` : `pop`, on y est arrivé par « précédent » (geste, bouton, `router.back`) ;
 * `replace`, « Retour » est monté à la page parente (page ouverte directement) : elle prend la place de la page quittée,
 * sinon un second « Retour » y redescendrait.
 */
export function nextStack(stack: readonly string[], path: string, how: 'push' | 'pop' | 'replace'): string[] {
  const top = stack[stack.length - 1];
  if (top === path) return [...stack];
  if (how === 'pop' && stack[stack.length - 2] === path) return stack.slice(0, -1);
  if (top === undefined || OUTSIDE.test(top) || OUTSIDE.test(path)) return [path];
  if (how === 'replace') {
    const rest = stack.slice(0, -1);
    return rest[rest.length - 1] === path ? rest : [...rest, path];
  }
  return [...stack, path].slice(-MAX);
}

let stack: string[] = [];
let poppedTo: string | null = null;
let replacedTo: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const depth = () => stack.length;

/** Une fois, dans la mise en page racine : suit chaque page ouverte. */
export function NavHistory() {
  const pathname = usePathname();
  useEffect(() => {
    const onPop = () => { poppedTo = window.location.pathname; };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (!pathname) return;
    const next = nextStack(stack, pathname, poppedTo === pathname ? 'pop' : replacedTo === pathname ? 'replace' : 'push');
    poppedTo = null;
    replacedTo = null;
    if (next.length === stack.length && next.every((p, i) => p === stack[i])) return;
    stack = next;
    listeners.forEach((l) => l());
  }, [pathname]);
  return null;
}

/**
 * « Retour » : la page précédente si l’on a navigué dans CoachOS, sinon `fallback`. `can` est faux seulement quand il n’y a
 * nulle part où aller (page d’accueil ouverte directement). Si « précédent » ne mène nulle part (première page de
 * l’application installée), `fallback` prend le relais.
 */
export function useBack(fallback: string | null): { can: boolean; go: () => void } {
  const router = useRouter();
  const n = useSyncExternalStore(subscribe, depth, () => 0);
  const up = (to: string) => { const path = new URL(to, window.location.origin).pathname; replacedTo = path === window.location.pathname ? null : path; router.replace(to); };
  return {
    can: n > 1 || fallback !== null,
    go() {
      if (n > 1) {
        // « Précédent » a-t-il agi ? Seul l’événement du navigateur le dit (l’adresse peut être revenue la même entre-temps).
        let moved = false;
        const onPop = () => { moved = true; };
        window.addEventListener('popstate', onPop, { once: true });
        router.back();
        setTimeout(() => {
          window.removeEventListener('popstate', onPop);
          if (!moved && fallback) up(fallback);
        }, 450);
      } else if (fallback) {
        up(fallback);
      }
    },
  };
}
