import { notFound, redirect } from 'next/navigation';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { athleteInbox } from '@/server/repo/messages';
import { myCoachName } from '@/server/commands/workspace-profile';
import { coachThreadName } from '@coachos/domain';
import { toRows } from '@/components/messages-shell';
import { Eyebrow, Heading, Stack } from '@/design';
import { ConversationList } from '@/views/messaging/conversation-list';

export const metadata = { title: 'Échanges' };

/** X44 (refonte Chrono, D-135) : discussions de l’élève (son coach, ses groupes). Sans groupe : directement la conversation avec le coach. */
export default async function AthleteMessages({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const base = `/athlete/${wid}/messages`;
  const entries = await athleteInbox(actor.userId, wid, ctx.athlete.id);
  if (entries.length <= 1) redirect(`${base}/coach`);
  // D-215 : la discussion avec le coach porte son prénom, « Marine · Atelier Endurance ».
  const coach = await myCoachName(actor.userId, wid);
  const coachTitle = coachThreadName(coach, ctx.workspace.name);
  const rows = toRows(entries.map((e) => (e.kind === 'athlete' ? { ...e, name: coachTitle } : e)), ctx.athlete.timeZone,
    (e) => (e.kind === 'team' ? `${base}/groupe/${e.id}` : `${base}/coach`), null)
    .map((r) => (r.key.startsWith('athlete:') && coach && coachTitle !== ctx.workspace.name ? { ...r, avatarName: coach } : r));
  return (
    <Stack gap={5}>
      <Stack gap={1}>
        <Eyebrow tone="coach">{ctx.workspace.name}</Eyebrow>
        <Heading level={1} size={1}>Échanges</Heading>
      </Stack>
      <div data-tour="messages-list"><ConversationList rows={rows} /></div>
    </Stack>
  );
}
