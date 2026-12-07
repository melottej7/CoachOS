import { notFound } from 'next/navigation';
import { requireActor } from '@/server/auth/session';
import { founderInbox } from '@/server/commands/product-feedback';
import { founderCoachTime } from '@/server/commands/coach-time';
import { isFounder } from '@/server/founder';
import { Cluster, EmptyState, Heading, LinkButton, PublicShell, SegmentedLinks, Stack, Text } from '@/design';
import { FounderItem } from '@/views/founder/founder-item';
import { FounderTime } from '@/views/founder/founder-time';
import s from '@/views/founder/founder.module.css';

export const metadata = { title: 'Idées et soucis reçus' };

/**
 * D-211 · Les messages « Une idée, un souci ? » de tous les espaces, pour le fondateur seul (COACHOS_FOUNDER_EMAILS).
 * Pour tout autre compte, la page n’existe pas.
 */
export default async function FounderInbox({ searchParams }: { searchParams: Promise<{ voir?: string }> }) {
  const actor = await requireActor();
  if (!isFounder(actor)) notFound();
  const { voir } = await searchParams;
  const filter = voir === 'tout' ? 'all' : 'new';
  const [{ items, unread }, time] = await Promise.all([founderInbox(actor.userId, filter), founderCoachTime(actor.userId)]);
  return (
    <PublicShell wide>
      <Stack gap={5}>
        <Cluster><LinkButton href="/choose-workspace" variant="ghost" size="sm" icon="chevronLeft">Mes espaces</LinkButton></Cluster>
        <Stack gap={1}>
          <Heading level={1} size={1}>Idées et soucis reçus</Heading>
          <Text muted>Envoyés par les coachs et les élèves depuis « Une idée, un souci ? ». Toi seul les vois.</Text>
        </Stack>
        <SegmentedLinks label="Messages" items={[
          { href: '/fondateur', label: unread ? `À lire (${unread})` : 'À lire', current: filter === 'new' },
          { href: '/fondateur?voir=tout', label: 'Tous', current: filter === 'all' },
        ]} />
        {items.length ? (
          <ol className={s.list} aria-label="Messages reçus">
            {items.map((x) => <li key={x.id}><FounderItem item={x} /></li>)}
          </ol>
        ) : (
          <EmptyState icon="inbox" title={filter === 'new' ? 'Tout est lu.' : 'Aucun message pour l’instant.'}>
            {filter === 'new' ? 'Les nouveaux messages arrivent ici, et par e-mail si l’envoi d’e-mails est en place.' : 'Le bouton est dans le menu du compte des coachs et dans l’aide des élèves.'}
          </EmptyState>
        )}
        <FounderTime rows={time.rows} refs={time.refs} />
      </Stack>
    </PublicShell>
  );
}
