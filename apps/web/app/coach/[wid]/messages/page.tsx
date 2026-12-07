import { notFound } from 'next/navigation';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { coachInbox } from '@/server/repo/messages';
import { pendingReviewsByAthlete } from '@/server/repo/coach';
import { toRows } from '@/components/messages-shell';
import { EmptyState } from '@/design';
import { MessagesLayout } from '@/views/messaging/messages-layout';

export const metadata = { title: 'Messages' };

/** X25, refonte Chrono (D-145) : discussions avec chaque élève et chaque groupe. D-272 : les retours de séance à traiter s’y lisent aussi. */
export default async function CoachMessages({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const [entries, pending] = await Promise.all([coachInbox(actor.userId, wid), pendingReviewsByAthlete(actor.userId, wid)]);
  const base = `/coach/${wid}/messages`;
  const rows = toRows(entries, ctx.workspace.timeZone, (e) => (e.kind === 'team' ? `${base}/groupe/${e.id}` : `${base}/${e.id}`), null, pending.byAthlete);
  return (
    <MessagesLayout rows={rows} active={false} queue={{ href: `/coach/${wid}/review`, count: pending.total }}>
      <EmptyState icon="chat" title="Tes messages">Choisis un élève ou un groupe : ses messages et ses retours de séance sont dans la même conversation.</EmptyState>
    </MessagesLayout>
  );
}
