import { notFound } from 'next/navigation';
import { addDays, isLocalDate, todayIn, type Sport } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteSchedule } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { Card, Heading, Stack, Text } from '@/design';
import { AddSessionForm } from '@/views/athlete/add-session-form';

export const metadata = { title: 'Ajouter une séance' };

/** Les sports proposés d’abord : les plus présents dans ses séances des 60 derniers jours, complétés par les plus courants. */
function mySports(list: { sport: Sport; canceled: boolean }[]): Sport[] {
  const count = new Map<Sport, number>();
  for (const w of list) if (!w.canceled) count.set(w.sport, (count.get(w.sport) ?? 0) + 1);
  const ranked = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x).slice(0, 3);
  for (const x of ['running', 'cycling', 'swimming', 'strength'] as Sport[]) if (ranked.length < 4 && !ranked.includes(x)) ranked.push(x);
  return ranked;
}

/** D-255 · Ajouter une séance faite, prévue ou non : son coach la voit (décision 2026-12-10-seance-libre-rapide). */
export default async function AddSession({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ date?: string }> }) {
  const { wid } = await params;
  const { date } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const today = todayIn(ctx.athlete.timeZone);
  const recent = await athleteSchedule(actor.userId, wid, ctx.athlete.id, addDays(today, -60), addDays(today, 14));
  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading level={1} size={1}>Ajouter une séance</Heading>
        <Text muted>Faite en plus de ton programme ? Dis-le en quelques touchers : elle compte dans ta progression et ton coach la voit.</Text>
      </Stack>
      <Card pad={5}><AddSessionForm wid={wid} today={today} sports={mySports(recent)} initialDate={date && isLocalDate(date) ? date : undefined} /></Card>
    </Stack>
  );
}
