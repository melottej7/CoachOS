import t2 from '@/views/athlete/today.module.css';
import a from '@/views/athlete/add-session.module.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  addDays, addMonths, ATHLETE_SESSION_PAST_DAYS, dayOfMonth, formatDuration, formatMonth, formatWeekRange, isLocalDate, monthStart, monthWeeks,
  sessionView, todayIn, weekDates, weekDots, weekStart, SPORT_LABELS, type LocalDate, isStrength
} from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteSchedule, type AthleteWorkout } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { dayFlags } from '@/server/commands/day-flags';
import { CycleWeekNote } from '@/views/athlete/cycle/cycle-week-note';
import { MovableWeek } from '@/views/athlete/movable-week';
import { DayFlagsEditor } from '@/views/athlete/cycle/day-flags-editor';
import { WeekDotsLine } from '@/views/week-dots';
import {
  Banner, Cluster, EmptyState, Eyebrow, FoldRow, FoldRows, Heading, Icon, IconLinkButton, LinkButton, LinkList, LinkListItem, MonthGrid, SegmentedLinks, Stack, Stats, Text,
  type CalendarDay, type CalendarItem,
} from '@/design';

export const metadata = { title: 'Programme' };

const SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const LONG = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function item(base: string, w: AthleteWorkout): CalendarItem {
  const view = sessionView(w.intervals, w.sport, undefined, w.durationSeconds);
  const duration = formatDuration(w.durationSeconds);
  return {
    id: w.id,
    href: `${base}/workouts/${w.id}`,
    title: w.title,
    zone: view.keyZone,
    tag: isStrength(w.sport) ? 'Force' : undefined,
    meta: `${SPORT_LABELS[w.sport]}${duration ? ` · ${duration}` : ''}`,
    done: Boolean(w.feedbackState),
    canceled: w.canceled,
    // D-258 : une séance sans retour, non annulée, se déplace à un autre jour.
    movable: !w.canceled && !w.feedbackState,
  };
}

/** Totaux d’une liste de séances : les séances annulées ne comptent pas. */
function totals(list: AthleteWorkout[]) {
  const kept = list.filter((w) => !w.canceled);
  return { count: kept.length, seconds: kept.reduce((n, w) => n + (w.durationSeconds ?? 0), 0), sent: kept.filter((w) => w.feedbackState).length };
}

/** D-213 · Jours « Pas de grosse séance » : ce que voit son coach, à ajouter ou retirer ; accès à « Mon cycle ». */
function DayFlagsCard({ base, wid, userId, today, days }: { base: string; wid: string; userId: string; today: string; days: string[] }) {
  return (
    <Stack gap={3}>
      <FoldRows>
        <FoldRow id="jours" title="Jours sans grosse séance" value={days.length ? `${days.length} jour${days.length > 1 ? 's' : ''}` : 'Aucun'}>
          <Stack gap={3}>
            <Text size="sm" muted>Ton coach voit « Pas de grosse séance » ces jours-là, sans savoir pourquoi.</Text>
            <DayFlagsEditor wid={wid} userId={userId} today={today} days={days} />
          </Stack>
        </FoldRow>
      </FoldRows>
      <LinkList label="Carnet personnel"><LinkListItem href={`${base}/cycle`} title="Mon cycle" /></LinkList>
    </Stack>
  );
}

/**
 * X41 · Programme (refonte Chrono, D-131) : la semaine jour par jour, repos compris, ou le mois en grille.
 * Seules les séances publiées apparaissent ; les brouillons du coach jamais.
 */
export default async function Schedule({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ week?: string; month?: string; view?: string; ajoutee?: string }> }) {
  const { wid } = await params;
  const { week, month, view, ajoutee } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const today = todayIn(ctx.athlete.timeZone);
  const base = `/athlete/${wid}`;
  const isMonth = view === 'month';
  const toggle = (
    <SegmentedLinks label="Affichage du programme" items={[
      { href: `${base}/schedule`, label: 'Semaine', current: !isMonth },
      { href: `${base}/schedule?view=month`, label: 'Mois', current: isMonth },
    ]} />
  );

  if (isMonth) {
    const first = monthStart(month && isLocalDate(`${month}-01`) ? `${month}-01` : today);
    const mondays = monthWeeks(first);
    const [items, flags] = await Promise.all([
      athleteSchedule(actor.userId, wid, ctx.athlete.id, mondays[0]!, addDays(mondays.at(-1)!, 6)),
      dayFlags(actor.userId, wid, ctx.athlete.id, today, addDays(today, 120)),
    ]);
    const byDay = new Map<string, AthleteWorkout[]>();
    for (const w of items) byDay.set(w.localDate, [...(byDay.get(w.localDate) ?? []), w]);
    const ym = (d: string) => d.slice(0, 7);
    const all = totals(items.filter((w) => ym(w.localDate) === ym(first)));
    const weeks = mondays.map((monday) => {
      const days: CalendarDay[] = weekDates(monday).map((d, k) => {
        const ws = byDay.get(d) ?? [];
        return {
          date: d, name: LONG[k]!, num: String(dayOfMonth(d)), today: d === today, out: ym(d) !== ym(first),
          href: ws.length === 1 ? `${base}/workouts/${ws[0]!.id}` : `${base}/schedule?week=${monday}`,
          items: ws.map((w) => item(base, w)),
        };
      });
      const t = totals(weekDates(monday).flatMap((d) => byDay.get(d) ?? []));
      return { days, total: { main: (t.seconds && formatDuration(t.seconds)) || '', sub: t.count ? `${t.sent}/${t.count} retour${t.count > 1 ? 's' : ''}` : 'repos' } };
    });

    return (
      <Stack gap={5}>
        <Cluster between gap={3} nowrap>
          <Stack gap={1}>
            <Eyebrow tone="coach">{formatMonth(first)}</Eyebrow>
            <Heading level={1} size={1}>Programme</Heading>
          </Stack>
          <Cluster gap={2} nowrap>
            <IconLinkButton href={`${base}/schedule?view=month&month=${ym(addMonths(first, -1))}`} icon="chevronLeft" label="Mois précédent" />
            <IconLinkButton href={`${base}/schedule?view=month&month=${ym(addMonths(first, 1))}`} icon="chevronRight" label="Mois suivant" />
          </Cluster>
        </Cluster>
        <Cluster between gap={3}>
          {toggle}
          {ym(first) === ym(today) ? null : <LinkButton href={`${base}/schedule?view=month`}>Ce mois-ci</LinkButton>}
        </Cluster>
        <Stats size={28} items={[
          { label: 'Séances', value: all.count || '—' },
          { label: 'Volume', value: (all.seconds && formatDuration(all.seconds)) || '—' },
          { label: 'Retours', value: all.count ? `${all.sent}/${all.count}` : '—' },
        ]} />
        <CycleWeekNote userId={actor.userId} from={mondays[0]!} to={addDays(mondays.at(-1)!, 6)} today={today} href={`${base}/cycle`} />
        <MonthGrid weeks={weeks} dayNames={SHORT} label={`Séances publiées en ${formatMonth(first)}`} />
        <Text size="sm" muted>Couleur : la zone. Cercle : retour envoyé.</Text>
        <DayFlagsCard base={base} wid={wid} userId={actor.userId} today={today} days={flags} />
      </Stack>
    );
  }

  const monday = weekStart(week && isLocalDate(week) ? week : today);
  const dates = weekDates(monday);
  const [items, flags] = await Promise.all([
    athleteSchedule(actor.userId, wid, ctx.athlete.id, dates[0]!, dates[6]!),
    dayFlags(actor.userId, wid, ctx.athlete.id, today, addDays(today, 120)),
  ]);
  const t = totals(items);
  const days: CalendarDay[] = dates.map((d: LocalDate, k) => ({
    date: d, name: SHORT[k]!, num: String(dayOfMonth(d)), today: d === today,
    items: items.filter((w) => w.localDate === d).map((w) => item(base, w)),
    // Décision 2026-12-10-seance-libre-rapide : un jour de repos passé ou du jour se remplit en un toucher.
    addHref: d <= today && d >= addDays(today, -ATHLETE_SESSION_PAST_DAYS) ? `${base}/workouts/new?date=${d}` : undefined,
  }));
  const isThisWeek = monday === weekStart(today);

  return (
    <Stack gap={5}>
      <div data-tour="schedule-nav">
        <Stack gap={4}>
          <Cluster between gap={3} nowrap>
            <Stack gap={1}>
              <Eyebrow tone="coach">{isThisWeek ? 'Cette semaine · ' : ''}{formatWeekRange(monday)}</Eyebrow>
              <Heading level={1} size={1}>Programme</Heading>
            </Stack>
            <Cluster gap={2} nowrap>
              <IconLinkButton href={`${base}/schedule?week=${addDays(monday, -7)}`} icon="chevronLeft" label="Semaine précédente" />
              <IconLinkButton href={`${base}/schedule?week=${addDays(monday, 7)}`} icon="chevronRight" label="Semaine suivante" />
            </Cluster>
          </Cluster>
          <Cluster between gap={3}>
            {toggle}
            {isThisWeek ? null : <LinkButton href={`${base}/schedule`}>Cette semaine</LinkButton>}
          </Cluster>
        </Stack>
      </div>
      {ajoutee ? <Banner tone="success" title="Séance ajoutée">Elle compte dans ta progression, et ton coach la voit.</Banner> : null}
      {/* Décision 2026-12-08-eleve-pages-larges : à l’ordinateur, la semaine à gauche, les jours signalés à droite. */}
      <div className={t2.duo}>
      <Stack gap={5}>
      <CycleWeekNote userId={actor.userId} from={dates[0]!} to={dates[6]!} today={today} href={`${base}/cycle`} />
      {items.length ? (
        <>
          <Stats size={28} items={[
            { label: 'Séances', value: t.count || '—' },
            { label: 'Volume', value: (t.seconds && formatDuration(t.seconds)) || '—' },
            { label: 'Retours', value: t.count ? `${t.sent}/${t.count}` : '—' },
          ]} />
          {/* Le même code que chez le coach : faite, en partie, non faite, retour à envoyer, à venir. */}
          <WeekDotsLine today={today} week={weekDots(today, items.filter((w) => !w.canceled).map((w) => ({ localDate: w.localDate, state: w.feedbackState })), { monday, viewer: 'athlete' })} />
          <div data-tour="schedule-week">
            <MovableWeek wid={wid} days={days} label={`Semaine du ${formatWeekRange(monday)}`}
              revisions={Object.fromEntries(items.filter((w) => !w.canceled && !w.feedbackState).map((w) => [w.id, w.revision]))} />
          </div>
          {items.some((w) => !w.canceled && !w.feedbackState)
            ? <Text size="sm" muted>Un autre jour t’arrange ? Fais glisser la séance.</Text>
            : null}
          {/* D-255 : une activité faite en plus du programme. */}
          <div data-tour="schedule-add" className={a.wideOnly}><LinkButton href={`${base}/workouts/new`} variant="secondary" icon="plus">Ajouter une séance faite</LinkButton></div>
        </>
      ) : (
        <EmptyState icon="calendar" title="Aucune séance publiée cette semaine."
          action={<LinkButton href={`${base}/workouts/new`} variant="secondary" icon="plus">Ajouter une séance faite</LinkButton>}>
          Ton coach n’a encore rien publié pour ces dates. Tu as fait du sport quand même ? Ajoute-le : ton coach le verra.
        </EmptyState>
      )}
      </Stack>
      <DayFlagsCard base={base} wid={wid} userId={actor.userId} today={today} days={flags} />
      </div>
      {/* Décision 2026-12-10-seance-libre-rapide : au téléphone, « + » rond toujours visible au-dessus des onglets. */}
      <Link href={`${base}/workouts/new`} className={a.fab} data-tour="schedule-add" aria-label="Ajouter une séance faite" title="Ajouter une séance faite" data-testid="schedule-fab"><Icon name="plus" size={24} /></Link>
      <div className={a.fabSpace} aria-hidden />
    </Stack>
  );
}
