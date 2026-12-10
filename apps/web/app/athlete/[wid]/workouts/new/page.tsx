import { notFound } from 'next/navigation';
import { addDays, canGiveFeedback, formatLongDate, isLocalDate, SPORT_LABELS, todayIn, type Sport } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteSchedule } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { stravaStatus } from '@/server/commands/strava';
import { Card, Heading, LinkList, LinkListItem, Stack, Text } from '@/design';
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
export default async function AddSession({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ date?: string; autre?: string }> }) {
  const { wid } = await params;
  const { date, autre } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const today = todayIn(ctx.athlete.timeZone);
  const recent = await athleteSchedule(actor.userId, wid, ctx.athlete.id, addDays(today, -60), addDays(today, 14));
  const base = `/athlete/${wid}`;
  // Retour de Jérôme (10 déc. 2026) : « J’ai fait une séance » demande d’abord si c’était une séance du programme
  // (celles des 7 derniers jours encore sans retour) ou une autre. Un jour de repos touché (`date`) va droit au formulaire.
  const planned = date || autre ? [] : recent
    .filter((w) => !w.canceled && !w.feedbackState && w.localDate >= addDays(today, -7) && canGiveFeedback(w.localDate, today, w.canceled))
    .sort((a, b) => b.localDate.localeCompare(a.localDate));
  const when = (d: string) => (d === today ? 'Aujourd’hui' : d === addDays(today, -1) ? 'Hier' : formatLongDate(d));
  if (planned.length) {
    return (
      <Stack gap={4}>
        <Heading level={1} size={1}>J’ai fait une séance</Heading>
        <Stack as="section" gap={2} aria-labelledby="prevue">
          <Heading level={2} size={4} id="prevue">Une séance de ton programme ?</Heading>
          <LinkList label="Séances du programme sans retour">
            {planned.map((w) => <LinkListItem key={w.id} href={`${base}/workouts/${w.id}/feedback`} title={w.title} meta={`${when(w.localDate)} · ${SPORT_LABELS[w.sport]}`} />)}
          </LinkList>
        </Stack>
        <Stack as="section" gap={2} aria-labelledby="autre">
          <Heading level={2} size={4} id="autre">Ou autre chose ?</Heading>
          <LinkList label="Autre séance">
            <LinkListItem href={`${base}/workouts/new?autre=1`} title="Une autre séance" meta="Hors programme" />
          </LinkList>
        </Stack>
      </Stack>
    );
  }
  const strava = await stravaStatus(actor.userId, wid);
  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading level={1} size={1}>Ajouter une séance</Heading>
        <Text muted>Faite en plus de ton programme ? Dis-le en quelques touchers : elle compte dans ta progression et ton coach la voit.</Text>
      </Stack>
      <Card pad={5}><AddSessionForm wid={wid} today={today} timeZone={ctx.athlete.timeZone} sports={mySports(recent)} initialDate={date && isLocalDate(date) ? date : undefined}
        strava={strava.available ? { available: true, connected: strava.connected, profileHref: `/athlete/${wid}/setup#strava` } : undefined} /></Card>
    </Stack>
  );
}
