import Link from 'next/link';
import { notFound } from 'next/navigation';
import { addDays, APPOINTMENT_KIND_LABELS, dayOfMonth, formatWeekRange, formatWeekday, isLocalDate, SPORT_LABELS, todayIn, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { coachWeekOverview, home } from '@/server/repo/portfolio';
import { Badge, Cluster, Eyebrow, Heading, Icon, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import { CalendarChooser } from '@/views/coach/calendar/calendar-chooser';
import { WeekNav } from '@/views/coach/calendar/week-nav';
import s from '@/views/coach/calendar/calendar.module.css';
import { googleCalendarStatus, myBusy } from '@/server/commands/google-calendar';
import { syncMineSoon } from '@/server/google/soon';
import { GoogleCalendarCard } from '@/views/shared/google-calendar-card';
import { isGoogleNotice } from '@/views/shared/google-calendar-messages';

export const metadata = { title: 'Mon calendrier' };

/** Au-delà, la journée se résume (« et 12 autres séances ») : le détail est dans la semaine de chaque élève. */
const MAX_SESSIONS = 8;

/**
 * D-274 · « Mon calendrier » : la semaine du coach, dans le fuseau de son espace. Ses rendez-vous, ses créneaux de travail
 * et ses échéances, puis les séances publiées et les courses de ses élèves, jour par jour. Chaque ligne mène à l’élève.
 */
export default async function MyCalendar({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ week?: string; google?: string }> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const tz = ctx.workspace.timeZone;
  const today = todayIn(tz);
  const monday = weekStart(sp.week && isLocalDate(sp.week) ? sp.week : today);
  const [data, over, google, busy] = await Promise.all([
    home(actor.userId, wid, tz, monday), coachWeekOverview(actor.userId, wid, monday),
    googleCalendarStatus(actor.userId, wid), myBusy(actor.userId, wid, tz, monday, addDays(monday, 6)),
  ]);
  // D-282 : à l’ouverture, Google Agenda se met à jour après la réponse (au plus toutes les 30 secondes).
  if (google.connected) syncMineSoon(wid, actor.userId);
  const base = `/coach/${wid}`;
  const first = (n: string) => n.split(' ')[0] ?? n;

  return (
    <Stack gap={5}>
      <Stack gap={4}>
        <CalendarChooser wid={wid} week={monday} selected="me" athletes={data.roster.map((a) => ({ id: a.id, name: a.name + (a.state === 'invited' ? ' (invité·e)' : '') }))} teams={data.teams} />
        <Stack gap={1}>
          <Eyebrow tone="coach">{formatWeekRange(monday)} · heure de ton espace</Eyebrow>
          <Heading level={1} size={1}>Mon calendrier</Heading>
        </Stack>
        <WeekNav monday={monday} today={today} href={(w) => `${base}/calendar/moi?week=${w}`} />
      </Stack>

      <ol className={s.myWeek} aria-label="Ma semaine">
        {data.week.map((d) => {
          const sessions = over.sessions.get(d.date) ?? [];
          const races = over.races.get(d.date) ?? [];
          const taken = busy.get(d.date) ?? [];
          const free = !d.appointments.length && !d.slots.length && !d.tasksDue && !sessions.length && !races.length && !taken.length;
          return (
            <li key={d.date} className={cx(s.myDay, d.date === today && s.myToday, d.date < today && s.myPast)} aria-current={d.date === today ? 'date' : undefined}>
              <div className={s.myDate}><span>{formatWeekday(d.date).slice(0, 3)}</span><strong>{dayOfMonth(d.date)}</strong></div>
              <div className={s.myBody}>
                {d.appointments.map((a) => (
                  <Link key={a.id} href={`${base}/athletes/${a.athleteId}#rdv`} className={cx(s.myLine, s.myAppt)}>
                    <strong className={s.myTime}>{a.localTime}</strong>
                    <span className={s.myText}>{a.title} · {first(a.athleteName)}</span>
                    <span className={s.myMeta}>{APPOINTMENT_KIND_LABELS[a.kind]}{a.status === 'done' ? ' · fait' : ''}</span>
                  </Link>
                ))}
                {taken.length ? (
                  <div className={cx(s.myLine, s.myBusy)}>
                    <Icon name="calendar" size={14} />
                    <span className={s.myText}>Occupé {taken.map((b) => `${b.from}–${b.to}`).join(', ')}</span>
                    <span className={s.myMeta}>Google</span>
                  </div>
                ) : null}
                {d.slots.map((x) => (
                  <div key={x.key} className={s.myLine}>
                    <Icon name="clock" size={14} />
                    <span className={s.myText}>{x.time ? `${x.time} · ` : ''}{x.title}{x.athlete ? ` · ${first(x.athlete.name)}` : ''}</span>
                  </div>
                ))}
                {races.map((r) => (
                  <Link key={r.id} href={`${base}/calendar?athlete=${r.athleteId}&week=${monday}`} className={cx(s.myLine, s.myRace)}>
                    <Icon name="flag" size={14} />
                    <span className={s.myText}>{first(r.athleteName)} · {r.title}</span>
                    <span className={s.myMeta}>Course</span>
                  </Link>
                ))}
                {sessions.slice(0, MAX_SESSIONS).map((x) => (
                  <Link key={x.workoutId} href={`${base}/calendar?athlete=${x.athleteId}&week=${monday}`} className={s.myLine}>
                    <span className={s.myDot} aria-hidden="true" />
                    <span className={s.myText}><strong>{first(x.athleteName)}</strong> · {x.title}</span>
                    <span className={s.myMeta}>{SPORT_LABELS[x.sport]}</span>
                  </Link>
                ))}
                {sessions.length > MAX_SESSIONS ? <Text size="sm" muted>et {sessions.length - MAX_SESSIONS} autres séances</Text> : null}
                {d.tasksDue ? <Cluster gap={2}><Badge>{d.tasksDue} tâche{d.tasksDue > 1 ? 's' : ''} à échéance</Badge></Cluster> : null}
                {free ? <Text size="sm" muted>Libre</Text> : null}
              </div>
            </li>
          );
        })}
      </ol>

      {/* D-282 : Google Agenda dans les deux sens. */}
      {google.available ? (
        <GoogleCalendarCard wid={wid} role="coach" account={google.account} lastSyncAt={google.lastSyncAt} problem={google.problem} timeZone={tz}
          notice={isGoogleNotice(sp.google) ? sp.google : null} />
      ) : null}
    </Stack>
  );
}
