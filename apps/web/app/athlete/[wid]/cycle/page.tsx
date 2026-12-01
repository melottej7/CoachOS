import { notFound } from 'next/navigation';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { dayFlags } from '@/server/commands/day-flags';
import { athleteSchedule } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { Eyebrow, Heading, LinkButton, Cluster, Stack, Text } from '@/design';
import { CycleCarnetView } from '@/views/athlete/cycle/cycle-carnet';

export const metadata = { title: 'Mon cycle' };

/**
 * D-213 · « Mon cycle » : le carnet vit sur ce téléphone (composant client) ; le serveur ne fournit que ses séances
 * publiées et les jours « Pas de grosse séance » déjà signalés à son coach. Aucune donnée de cycle ne passe ici.
 */
export default async function Cycle({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const base = `/athlete/${wid}`;
  const today = todayIn(ctx.athlete.timeZone);
  const first = addDays(weekStart(today), -7 - 56);
  const [items, flagged] = await Promise.all([
    athleteSchedule(actor.userId, wid, ctx.athlete.id, first, addDays(first, 56 * 2 + 41)),
    dayFlags(actor.userId, wid, ctx.athlete.id, addDays(today, -60), addDays(today, 120)),
  ]);
  const sessions = items.filter((w) => !w.canceled).map((w) => ({ id: w.id, title: w.title, localDate: w.localDate, href: `${base}/workouts/${w.id}` }));
  return (
    <Stack gap={5}>
      <Cluster><LinkButton href={`${base}/schedule`} variant="ghost" size="sm" icon="chevronLeft">Programme</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach">Sur ce téléphone seulement</Eyebrow>
        <Heading level={1} size={1}>Mon cycle</Heading>
        <Text muted>Suis tes règles et ton ressenti, repère tes jours difficiles et, si tu veux, préviens ton coach sans dire pourquoi.</Text>
      </Stack>
      <CycleCarnetView wid={wid} userId={actor.userId} today={today} sessions={sessions} flagged={flagged}
        messagesHref={`${base}/messages`} installHref={`${base}/aide/installer`} />
    </Stack>
  );
}
