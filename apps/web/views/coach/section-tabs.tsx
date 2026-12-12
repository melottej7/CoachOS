'use client';

import { usePathname } from 'next/navigation';
import { SectionTabs, type SectionTab } from '@/design';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Sous-onglets des sections du coach (D-143, carte de docs/18_REFONTE.md) : la page courante dit dans quelle section on est.
 * Messages (D-272 : messages et retours de séance dans la même boîte) : Messages, Notifications. Calendrier : Élèves, Groupes, Préparer (la semaine).
 * Bibliothèque : Séances types, Exercices (si la musculation est encadrée), Conseils, Ma méthode. Aucune page ne perd son accès.
 * Mode simple (D-169) : Ma méthode et Notifications (sauf non lues) sont masqués ; Notifications reste dans le menu du compte et la palette.
 */
export function CoachSectionTabs({ base, strength, simple = false, counts }: { base: string; strength: boolean; simple?: boolean; counts: { review: number; messages: number; notifications: number } }) {
  const path = usePathname() ?? '';
  const under = (p: string) => path === `${base}/${p}` || path.startsWith(`${base}/${p}/`);
  let label: string;
  let items: (SectionTab | null)[];
  if (under('review') || under('messages') || under('notifications')) {
    label = 'Messages';
    const waiting = counts.review + counts.messages;
    items = [
      { href: `${base}/messages`, label: 'Messages', count: waiting, countLabel: `${waiting} à traiter`, current: under('messages') || under('review'), tour: 'nav-messages' },
      simple && !counts.notifications && !under('notifications') ? null : { href: `${base}/notifications`, label: 'Notifications', count: counts.notifications, countLabel: plural(counts.notifications, 'non lue', 'non lues'), current: under('notifications') },
    ];
  } else if (under('calendar') || under('group-sessions') || under('groups') || under('to-plan')) {
    label = 'Calendrier';
    items = [
      // D-274 : le calendrier du coach d’abord, puis celui d’un élève, d’un groupe.
      { href: `${base}/calendar/moi`, label: 'Le mien', current: under('calendar/moi') },
      { href: `${base}/calendar`, label: 'Élève', current: under('calendar') && !under('calendar/moi') },
      { href: `${base}/group-sessions`, label: 'Groupes', current: under('group-sessions') || under('groups') },
      { href: `${base}/to-plan`, label: 'Préparer', current: under('to-plan') },
    ];
  } else if (under('library') || under('exercises') || under('methode') || under('conseils')) {
    label = 'Bibliothèque';
    items = [
      { href: `${base}/library`, label: 'Séances types', current: under('library') },
      strength || under('exercises') ? { href: `${base}/exercises`, label: 'Exercices', current: under('exercises') } : null,
      // Décision 2026-12-08-conseils : les fiches conseils publiées aux élèves.
      { href: `${base}/conseils`, label: 'Conseils', current: under('conseils') },
      simple && !under('methode') ? null : { href: `${base}/methode`, label: 'Ma méthode', current: under('methode') },
    ];
  } else {
    return null;
  }
  return <SectionTabs label={label} items={items.filter((x): x is SectionTab => x !== null)} />;
}
