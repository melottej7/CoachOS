import Link from 'next/link';
import { goalsAwaitingProgram } from '@/server/commands/programs';
import { addDays, DAY_FLAG_LABEL, formatShortDate, formatWeekday, formatWeekRange, isLocalDate, PUBLISH_BATCH_MAX, RESULT_STATE_LABELS, todayIn, weekDates, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteDraftsFrom, coachWeek, listAssignedAthletes, openReviews, usualSport, weekRaces } from '@/server/repo/coach';
import { dayFlags } from '@/server/commands/day-flags';
import { weekProposals } from '@/server/commands/week-proposals';
import { listWeekTemplates } from '@/server/repo/library';
import { Banner, Card, Cluster, EmptyState, Heading, Icon, LinkButton, SegmentedLinks, Stack, Text } from '@/design';
import { CalendarChooser } from '@/views/coach/calendar/calendar-chooser';
import { listTeamRefs } from '@/server/repo/portfolio';
import { athleteBusy } from '@/server/commands/google-calendar';
import { syncAthleteSoon } from '@/server/google/soon';
import { WeekGrid } from '@/views/coach/calendar/week-grid';
import { WeekMenu } from '@/views/coach/calendar/week-menu';
import { PublishDrafts } from '@/views/coach/calendar/publish-drafts';
import { WeekNav } from '@/views/coach/calendar/week-nav';
import s from '@/views/coach/calendar/calendar.module.css';
import { AthleteLink } from '@/views/coach/athlete-link';

export const metadata = { title: 'Calendrier' };

/**
 * X18, refonte Chrono (D-146) : semaine de l’élève choisi, dans son fuseau ; brouillon et publié distincts, publication
 * explicite, semaines types, adaptation de la semaine, retours de l’élève à traiter. Lectures en parallèle.
 */
export default async function Calendar({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ athlete?: string; week?: string; notice?: string }> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const actor = await requireActor();
  const base = `/coach/${wid}`;
  const roster = (await listAssignedAthletes(actor.userId, wid)).filter((a) => a.state !== 'archived');
  if (roster.length === 0) {
    return (
      <Stack gap={6}>
        <Heading level={1} size={1}>Calendrier</Heading>
        <EmptyState icon="calendar" title="Aucun élève pour l’instant" action={<LinkButton href={`${base}/athletes/new`} variant="primary" icon="plus" data-tour="add-athlete">Ajouter un élève</LinkButton>}>
          Commence par en ajouter un : tu pourras ensuite préparer et publier ses séances.
        </EmptyState>
      </Stack>
    );
  }
  // D-121 : par défaut un élève qui a rejoint l’espace, pas une fiche encore invitée.
  const athlete = roster.find((a) => a.id === sp.athlete) ?? roster.find((a) => a.state === 'active') ?? roster[0]!;
  const today = todayIn(athlete.timeZone);
  const monday = weekStart(sp.week && isLocalDate(sp.week) ? sp.week : today);
  const days = weekDates(monday);
  const ahead = addDays(today, 41);
  const [teams, busy, week, reviews, weekTemplates, adapt, awaiting, flags, races, sport, pending, lastWeek] = await Promise.all([
    listTeamRefs(actor.userId, wid),
    // décision 2026-12-12-google-agenda : heures occupées de l’élève d’après son Google Agenda, sans titre ni détail.
    athleteBusy(actor.userId, wid, athlete.id, days[0]!, days[6]!),
    coachWeek(actor.userId, wid, athlete.id, days[0]!, days[6]!),
    openReviews(actor.userId, wid, athlete.id),
    listWeekTemplates(actor.userId, wid),
    athlete.state === 'active' ? weekProposals(actor.userId, wid, athlete.id, monday) : Promise.resolve(null),
    goalsAwaitingProgram(actor.userId, wid, athlete.id),
    // D-213 : jours « Pas de grosse séance » de la semaine affichée et des six semaines à venir.
    dayFlags(actor.userId, wid, athlete.id, days[0]! < today ? days[0]! : today, days[6]! > ahead ? days[6]! : ahead),
    // D-257 : courses (objectifs datés) de la semaine affichée.
    weekRaces(actor.userId, wid, athlete.id, days[0]!, days[6]!),
    usualSport(actor.userId, wid, athlete.id),
    // D-269 : tout ce qui attend d’être publié à partir de cette semaine (« tout le programme »).
    athleteDraftsFrom(actor.userId, wid, athlete.id, weekStart(today), PUBLISH_BATCH_MAX + 1),
    // Décision 2026-12-08-audit-interface : « Refaire la semaine passée » seulement si elle a des séances.
    coachWeek(actor.userId, wid, athlete.id, addDays(monday, -7), addDays(monday, -1)),
  ]);
  // décision 2026-12-12-google-agenda : son agenda Google suit ce que le coach vient de publier.
  syncAthleteSoon(wid, athlete.id);
  const upcomingFlags = flags.filter((d) => d >= today && d <= ahead);
  // Une séance annulée jamais publiée n’a rien à montrer ; annulée après publication, elle attend la republication (D-063).
  const workouts = week.filter((w) => !(w.canceled && (w.publishedRevision === null || w.status === 'published'))); // supprimée : hors du calendrier (décision 2026-12-13-supprimer-seance)
  const weekHref = (m: string) => `${base}/calendar?athlete=${athlete.id}&week=${m}`;
  const thisWeek = today >= days[0]! && today <= days[6]!;
  const tourDay = thisWeek ? today : days[0]!;
  const newHref = (d: string) => `${base}/athletes/${athlete.id}/workouts/new?date=${d}&from=semaine`;
  const first = athlete.displayName.split(' ')[0] ?? athlete.displayName;
  const drafts = workouts.filter((w) => w.status !== 'published');

  return (
    <Stack gap={6}>
      <Stack gap={4}>
        <Cluster between gap={3} align="end">
          <Heading level={1} size={1}>Semaine de <AthleteLink wid={wid} id={athlete.id}>{first}</AthleteLink></Heading>
          <Cluster gap={2}>
            {/* Décision 2026-12-30-programme-vue-ensemble : dézoomer de la semaine à tout le programme. */}
            <div className={s.viewWide}>
              <SegmentedLinks label="Vue du calendrier" items={[
                { href: weekHref(monday), label: 'Semaine', current: true },
                { href: `${base}/athletes/${athlete.id}/ensemble`, label: 'Programme', current: false },
              ]} />
            </div>
            <LinkButton href={newHref(tourDay)} variant={drafts.length ? 'secondary' : 'primary'} icon="plus" className={s.newTop}>Nouvelle séance</LinkButton>
          </Cluster>
        </Cluster>
        <Cluster gap={2} className={s.toolbar}>
          {/* D-274 : le calendrier de qui ? Moi (coach), un élève ou un groupe. */}
          <CalendarChooser wid={wid} week={monday} selected={`a:${athlete.id}`} teams={teams} athletes={roster.map((a) => ({ id: a.id, name: a.displayName + (a.state === 'invited' ? ' (invité·e)' : '') }))} />
          {/* Au téléphone, la même bascule tient à côté du nom. */}
          <LinkButton href={`${base}/athletes/${athlete.id}/ensemble`} size="sm" className={s.viewNarrow}>Programme</LinkButton>
          {/* D-269 : la semaine affichée entre les flèches ; « Revenir à cette semaine » à part, depuis une autre semaine. */}
          <WeekNav monday={monday} today={today} href={weekHref} />
          <WeekMenu key={`${athlete.id}:${monday}`} wid={wid} aid={athlete.id} first={first} monday={monday} sport={sport}
            previousCount={lastWeek.filter((w) => !w.canceled).length} currentCount={workouts.filter((w) => !w.canceled).length}
            templates={weekTemplates.map((t) => ({ id: t.id, title: t.title, weeks: t.weeks, days: t.days.map((d) => ({ offset: d.offset, title: d.workout.title })) }))}
            adapt={adapt && adapt.sessions.length ? { proposals: adapt.proposals, seen: adapt.sessions.map((x) => ({ id: x.id, revision: x.revision })) } : null} />
        </Cluster>
      </Stack>

      {awaiting.map((g) => (
        <Banner key={g.id} tone="coach" title="Prochaine étape"
          action={<LinkButton href={`${base}/athletes/${athlete.id}/programme?objectif=${g.id}`} size="sm" variant="primary" icon="calendar">Générer le programme</LinkButton>}>
          Objectif validé : « {g.title} ». Rien ne sera publié sans toi.
        </Banner>
      ))}
      {upcomingFlags.length ? (
        <Banner tone="info" title={`${first} a signalé ${upcomingFlags.length > 1 ? `${upcomingFlags.length} jours` : 'un jour'} « ${DAY_FLAG_LABEL.toLowerCase()} »`}>
          {upcomingFlags.map((d) => `${formatWeekday(d)} ${formatShortDate(d)}`).join(', ')}.
        </Banner>
      ) : null}
      {/* Séance écrite depuis la semaine : on y revient, avec la suite à portée de main. */}
      {sp.notice === 'published' ? <Banner tone="success" title={athlete.state === 'active' ? `Séance publiée pour ${first}` : 'Séance publiée'}>{athlete.state === 'active' ? null : `${first} la verra en rejoignant ton espace.`}</Banner> : null}
      {sp.notice === 'saved' || sp.notice === 'saved-template' ? <Banner tone="success" title="Brouillon enregistré">{sp.notice === 'saved-template' ? 'Aussi dans tes séances types.' : null}</Banner> : null}
      {sp.notice === 'program' ? <Banner tone="success" title="Programme créé en brouillons">Relis, ajuste, puis publie.</Banner> : null}
      {sp.notice === 'regenerated' ? <Banner tone="success" title="Semaines régénérées en brouillons">Les séances déjà publiées et modifiées attendent ta republication (« Publier la semaine »).</Banner> : null}

      <Stack as="section" gap={4} aria-labelledby="week-title">
        <h2 id="week-title" className="ds-visually-hidden">Séances de la semaine du {formatShortDate(monday)}</h2>
        {/* D-269 : publier la semaine affichée ou tout le programme, avant même de faire défiler. */}
        <PublishDrafts wid={wid} athleteId={athlete.id} first={first} joined={athlete.state === 'active'} programCapped={pending.length > PUBLISH_BATCH_MAX} program={pending.slice(0, PUBLISH_BATCH_MAX)}
          week={drafts.map((w) => ({ id: w.id, revision: w.workingRevision, title: w.title, localDate: w.localDate, changed: w.status === 'changed', canceled: w.canceled }))} />
        <WeekGrid wid={wid} aid={athlete.id} first={first} joined={athlete.state === 'active'} days={days} workouts={workouts} today={today} tourDay={tourDay} flagged={flags} races={races} sport={sport} />
        {busy.size ? (
          <Text size="sm" muted>
            <strong>Occupé selon son Google Agenda</strong> · {[...busy.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, l]) => `${formatWeekday(d as never)} ${l.map((b) => `${b.from}–${b.to}`).join(', ')}`).join(' · ')}
          </Text>
        ) : null}
      </Stack>

      {/* Rien à traiter : rien à afficher. */}
      {reviews.length ? (
      <Card as="section" pad={5} aria-labelledby="reviews-title">
        <Stack gap={4}>
          <Cluster between gap={2}>
            <Heading level={2} size={4} id="reviews-title">Retours de {first} à traiter</Heading>
            <Link href={`${base}/review`}>Tous les retours</Link>
          </Cluster>
          <ul className={s.rows}>
              {reviews.map((r) => (
                <li key={r.id}>
                  <span className={s.rowText}>
                    <span className={s.rowTitle}>{r.title ?? 'Séance indisponible'}</span>
                    <span className={s.rowMeta}>{[r.localDate ? formatShortDate(r.localDate) : null, r.resultState ? RESULT_STATE_LABELS[r.resultState] : null, r.rpe !== null ? `effort ${r.rpe}/10` : null, r.hasComment ? 'commentaire' : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <LinkButton href={`${base}/review/${r.id}?from=calendar`} size="sm">Ouvrir le retour</LinkButton>
                </li>
              ))}
            </ul>
        </Stack>
      </Card>
      ) : null}
      {/* Décision 2026-12-08-plus-calendrier : le « + » toujours sous le pouce sur téléphone (Nolio, Final Surge). */}
      <Link href={newHref(tourDay)} className={s.fab} aria-label="Nouvelle séance" title="Nouvelle séance" data-testid="calendar-fab"><Icon name="plus" size={24} /></Link>
      <div className={s.fabSpace} aria-hidden />
    </Stack>
  );
}
