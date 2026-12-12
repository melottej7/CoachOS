import { notFound } from 'next/navigation';
import { CHECKIN_INFO, CHECKIN_ITEMS, formatWeekRange, todayIn } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { myCheckinState } from '@/server/commands/checkins';
import { CheckinForm } from '@/views/athlete/checkin-form';
import { Banner, Card, EmptyState, Eyebrow, Facts, Heading, LinkButton, Stack, Text } from '@/design';

export const metadata = { title: 'Point de la semaine' };

/**
 * « Point de la semaine » de l’élève (décision 2026-12-08-point-de-la-semaine) : quatre réponses fermées, du vendredi au
 * mardi, quand son coach l’a activé. Sinon la page le dit simplement.
 */
export default async function CheckinPage({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { wid } = await params;
  const { notice } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const today = todayIn(ctx.athlete.timeZone);
  const base = `/athlete/${wid}`;
  const state = await myCheckinState(actor.userId, wid, ctx.athlete.id, today);
  if (!state.enabled) notFound();
  const last = state.history[0] ?? null;
  return (
    <Stack gap={5}>
      <Stack gap={1}>
        <Eyebrow tone="coach">{state.dueWeek ? `Semaine du ${formatWeekRange(state.dueWeek)}` : 'Chaque fin de semaine'}</Eyebrow>
        <Heading level={1} size={1}>Point de la semaine</Heading>
      </Stack>
      {notice === 'sent' ? <Banner tone="success" title="Envoyé à ton coach">Tu peux corriger tes réponses jusqu’à mardi.</Banner> : null}
      {state.dueWeek ? (
        <Card pad={5}>
          <Stack gap={4}>
            <Text muted>Quatre réponses, vingt secondes. De 1 à 5 : 5 est toujours le mieux.</Text>
            <CheckinForm wid={wid} weekStart={state.dueWeek} initial={state.answered} after={`${base}/point?notice=sent`} />
          </Stack>
        </Card>
      ) : (
        <EmptyState icon="calendar" title="Rien à remplir aujourd’hui" action={<LinkButton href={`${base}/today`} variant="coach">Revenir à aujourd’hui</LinkButton>}>
          Ton point de la semaine s’ouvre vendredi et reste ouvert jusqu’à mardi.
        </EmptyState>
      )}
      {last && (!state.dueWeek || last.weekStart !== state.dueWeek) ? (
        <Card as="section" pad={5} aria-labelledby="dernier-point">
          <Stack gap={3}>
            <Heading level={2} size={4} id="dernier-point">Ton dernier point · {formatWeekRange(last.weekStart)}</Heading>
            <Facts items={CHECKIN_ITEMS.map((k) => ({ label: CHECKIN_INFO[k].label, value: `${last[k]} sur 5` }))} />
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
