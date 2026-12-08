import { excerpt } from '@coachos/domain';
import type { InboxEntry } from '@/server/repo/messages';
import { whenShort } from '@/server/repo/message-format';
import type { ConversationRow } from './conversation-list';
import { initials } from './ui';

// Lignes de la liste des discussions (D-033) ; l’affichage est dans views/messaging (refonte D-135, D-145).

/** Discussions triées par dernière activité ; celles sans message ensuite, par ordre alphabétique. */
/** D-272 · Retours de séance à traiter d’un élève, pour sa ligne dans la boîte : combien, et le titre du plus ancien. */
export type PendingReviews = Map<string, { count: number; title: string | null }>;

export function toRows(entries: InboxEntry[], tz: string, href: (e: InboxEntry) => string, activeKey: string | null, pending?: PendingReviews): ConversationRow[] {
  const waiting = (e: InboxEntry) => (e.kind === 'athlete' ? pending?.get(e.id)?.count ?? 0 : 0);
  return [...entries]
    // D-272 : les élèves dont un retour attend d’abord, puis le plus récent.
    .sort((a, b) => Number(waiting(b) > 0) - Number(waiting(a) > 0) || (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? '') || a.name.localeCompare(b.name, 'fr'))
    .map((e) => {
      const p = e.kind === 'athlete' ? pending?.get(e.id) : undefined;
      return {
        key: `${e.kind}:${e.id}`,
        href: href(e),
        name: e.name,
        team: e.kind === 'team',
        initials: initials(e.name),
        preview: p ? (p.count > 1 ? `${p.count} retours de séance à traiter` : `Retour à traiter${p.title ? ` : ${excerpt(p.title, 44)}` : ''}`)
          : e.last ? `${e.last.mine ? 'Vous : ' : ''}${excerpt(e.last.body, 60)}` : e.kind === 'team' ? 'Écrire au groupe' : 'Démarrer la discussion',
        when: e.last ? whenShort(e.last.createdAt, tz) : null,
        unread: e.unread,
        pending: p?.count ?? 0,
        awaiting: e.kind === 'athlete' && Boolean(e.last) && !e.last!.mine,
        active: activeKey === `${e.kind}:${e.id}`,
      };
    });
}
