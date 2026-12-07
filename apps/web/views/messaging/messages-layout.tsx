import type { ReactNode } from 'react';
import type { ConversationRow } from '@/components/conversation-list';
import { Heading, LinkButton } from '@/design';
import { cx } from '@/design/cx';
import { ConversationList } from './conversation-list';
import s from './messages-layout.module.css';

/**
 * Messages du coach (refonte Chrono, D-145) : les discussions à gauche et la conversation à droite sur ordinateur ;
 * sur téléphone, la liste ou la conversation ouverte.
 * D-272 : une seule boîte « Messages » ; les retours de séance à traiter s’y lisent, et `queue` mène à leur file (les traiter à la suite).
 */
export function MessagesLayout({ rows, active, queue, children }: { rows: ConversationRow[]; active: boolean; queue?: { href: string; count: number } | null; children: ReactNode }) {
  return (
    <div className={cx(s.layout, active && s.hasActive)}>
      <aside className={s.side} aria-labelledby="discussions">
        <Heading level={active ? 2 : 1} size={active ? 4 : 1} id="discussions">Messages</Heading>
        {queue?.count ? <LinkButton href={queue.href} size="sm" icon="inbox">{queue.count > 1 ? `Traiter les ${queue.count} retours à la suite` : 'Traiter le retour en attente'}</LinkButton> : null}
        <ConversationList rows={rows} people searchable />
      </aside>
      <section className={s.main} aria-label="Conversation">{children}</section>
    </div>
  );
}
