import { notFound } from 'next/navigation';
import { todayIn } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { Card, Heading, Stack, Text } from '@/design';
import { AddSessionForm } from '@/views/athlete/add-session-form';

/** D-255 · Ajouter une séance faite hors programme : son coach la voit. */
export default async function AddSession({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  return (
    <Stack gap={5}>
      <Stack gap={1}>
        <Heading level={1} size={1}>Ajouter une séance</Heading>
        <Text muted>Une sortie, une séance faite en plus de ton programme : dis ce que tu as fait, ton coach le verra.</Text>
      </Stack>
      <Card pad={5}><AddSessionForm wid={wid} today={todayIn(ctx.athlete.timeZone)} /></Card>
    </Stack>
  );
}
