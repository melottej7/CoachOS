import { notFound } from 'next/navigation';
import { addDays, formatDuration, formatLongDate, formatShortDate, programOverview, todayIn, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext, isUuid } from '@/server/repo/context';
import { listAssignedAthletes, weekRaces } from '@/server/repo/coach';
import { PROGRAM_SESSIONS_MAX, programSessions } from '@/server/repo/program-overview';
import { Card, Cluster, EmptyState, Eyebrow, Heading, LinkButton, SegmentedLinks, Stack, Text } from '@/design';
import { AthleteLink } from '@/views/coach/athlete-link';
import { OpenWeekFromHash } from '@/views/coach/program/overview-open';
import { DETAILS, OverviewChart, OverviewWeeks, type OverviewDetail } from '@/views/coach/program/program-overview';

export const metadata = { title: 'Programme' };

const DETAIL_LABELS: Record<OverviewDetail, string> = { semaines: 'Semaines', seances: 'Séances', tout: 'Tout le détail' };
const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/**
 * Décision 2026-12-30-programme-vue-ensemble · Tout le programme d’un élève sur une page, du plus loin au plus près : le
 * graphique, les semaines, les séances, leur déroulé. Lecture seule : une séance se modifie sur sa page ou au calendrier.
 */
export default async function ProgramOverviewPage({ params, searchParams }: { params: Promise<{ wid: string; aid: string }>; searchParams: Promise<{ detail?: string; avant?: string }> }) {
  const { wid, aid } = await params;
  const sp = await searchParams;
  if (!isUuid(aid)) notFound();
  const actor = await requireActor();
  const [ctx, roster] = await Promise.all([coachContext(actor.userId, wid), listAssignedAthletes(actor.userId, wid)]);
  const athlete = roster.find((a) => a.id === aid && a.state !== 'archived');
  if (!ctx || !athlete) notFound();
  const today = todayIn(athlete.timeZone);
  const monday = weekStart(today);
  const detail = DETAILS.find((d) => d === sp.detail) ?? 'semaines';
  const all = sp.avant === '1';
  // Quatre semaines passées pour voir d’où l’on vient ; un an sur demande. À venir : 52 semaines, le plus long programme (D-250).
  const from = addDays(monday, all ? -7 * 52 : -28);
  const to = addDays(monday, 7 * 53 - 1);
  const [{ sessions, earlier }, races] = await Promise.all([
    programSessions(actor.userId, wid, aid, from, to),
    weekRaces(actor.userId, wid, aid, from, to),
  ]);
  const weeks = programOverview(sessions);
  const first = athlete.displayName.split(' ')[0] ?? athlete.displayName;
  const base = `/coach/${wid}`;
  const here = `${base}/athletes/${aid}/ensemble`;
  const href = (d: OverviewDetail, before = all) => {
    const q = new URLSearchParams({ ...(d === 'semaines' ? {} : { detail: d }), ...(before ? { avant: '1' } : {}) });
    return q.size ? `${here}?${q}` : here;
  };
  const minutes = weeks.reduce((n, w) => n + w.minutes, 0);
  const toPublish = sessions.filter((x) => !x.published);
  const drafts = toPublish.filter((x) => x.status === 'draft').length;
  const end = weeks.length ? addDays(weeks.at(-1)!.monday, 6) : null;
  // Une course après la dernière séance : dite en clair plutôt que des semaines vides jusqu’au jour J.
  const later = end ? races.filter((r) => r.localDate > end) : [];

  return (
    <Stack gap={6}>
      <OpenWeekFromHash />
      <Cluster between gap={3} align="end">
        <Stack gap={1}>
          {weeks.length ? <Eyebrow tone="coach">{formatShortDate(weeks[0]!.monday)} – {formatShortDate(end!)}</Eyebrow> : null}
          <Heading level={1} size={1}>Programme de <AthleteLink wid={wid} id={aid}>{first}</AthleteLink></Heading>
          {weeks.length ? <Text muted>{pl(weeks.length, 'semaine')} · {pl(sessions.length, 'séance')} · {formatDuration(minutes * 60) ?? 'durée inconnue'} prévues</Text> : null}
        </Stack>
        <SegmentedLinks label="Vue du calendrier" items={[
          { href: `${base}/calendar?athlete=${aid}`, label: 'Semaine', current: false },
          { href: here, label: 'Programme', current: true },
        ]} />
      </Cluster>

      {weeks.length ? (
        <>
          <Card as="section" pad={5} aria-label="Vue d’ensemble">
            <Stack gap={3}>
              <OverviewChart weeks={weeks} races={races} today={today} />
              {later.map((r) => <Text key={r.id} size="sm" muted>Course après la dernière séance prévue : {r.title}, {formatLongDate(r.localDate).toLowerCase()}.</Text>)}
              {toPublish.length ? (
                <Cluster gap={2}>
                  <Text size="sm">{[
                    drafts ? `${pl(drafts, 'séance')} en brouillon : ${first} ne ${drafts > 1 ? 'les' : 'la'} voit pas encore.` : null,
                    toPublish.length > drafts ? `${pl(toPublish.length - drafts, 'séance modifiée', 'séances modifiées')} : ${first} lit encore l’ancienne version.` : null,
                  ].filter(Boolean).join(' ')}</Text>
                  <LinkButton href={`${base}/calendar?athlete=${aid}&week=${weekStart(toPublish[0]!.localDate)}`} size="sm">Publier depuis le calendrier</LinkButton>
                </Cluster>
              ) : null}
            </Stack>
          </Card>
          <Stack as="section" gap={3} aria-labelledby="ensemble-semaines">
            <Cluster between gap={3}>
              <Heading level={2} size={4} id="ensemble-semaines">Niveau de détail</Heading>
              <SegmentedLinks label="Niveau de détail" items={DETAILS.map((d) => ({ href: href(d), label: DETAIL_LABELS[d], current: d === detail }))} />
            </Cluster>
            {earlier && !all ? <Cluster><LinkButton href={href(detail, true)} variant="ghost" size="sm" icon="chevronDown">Voir les semaines d’avant</LinkButton></Cluster> : null}
            <OverviewWeeks weeks={weeks} races={races} today={today} detail={detail} wid={wid} aid={aid} />
            {sessions.length === PROGRAM_SESSIONS_MAX ? <Text size="sm" muted>La page s’arrête à {PROGRAM_SESSIONS_MAX} séances ; la suite est dans le calendrier.</Text> : null}
          </Stack>
        </>
      ) : (
        <EmptyState icon="calendar" title="Aucun programme en cours" action={<LinkButton href={`${base}/athletes/${aid}/creer-programme`} variant="primary" icon="plus">Créer son programme</LinkButton>}>
          {first} n’a aucune séance récente ou à venir.{earlier && !all ? ' ' : null}
          {earlier && !all ? <LinkButton href={href(detail, true)} variant="ghost" size="sm">Voir les semaines d’avant</LinkButton> : null}
        </EmptyState>
      )}
    </Stack>
  );
}
