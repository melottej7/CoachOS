import Link from 'next/link';
import { notFound } from 'next/navigation';
import { addDays, APPOINTMENT_KIND_LABELS, ATTENTION_ORDER, daySessionsSummary, dayOfMonth, formatWeekRange, formatWeekday, isLocalDate, needsAttention, sessionState, SPORT_LABELS, todayIn, WEEK_DOT_LABELS, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { coachWeekOverview, home } from '@/server/repo/portfolio';
import { Badge, Cluster, Eyebrow, Heading, Icon, SegmentedLinks, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import { CalendarChooser } from '@/views/coach/calendar/calendar-chooser';
import { WeekNav } from '@/views/coach/calendar/week-nav';
import s from '@/views/coach/calendar/calendar.module.css';
import { googleCalendarStatus, myBusy } from '@/server/commands/google-calendar';
import { syncMineSoon } from '@/server/google/soon';
import { GoogleCalendarCard } from '@/views/shared/google-calendar-card';
import { isGoogleNotice } from '@/views/shared/google-calendar-messages';

export const metadata = { title: 'Mon calendrier' };

/** Séances nommées sous le résumé du jour : seulement celles qui demandent le coach, les autres sont repliées. */
const MAX_ATTENTION = 5;
/** Jusqu’à ce nombre de séances dans la journée, toutes restent nommées : rien à replier pour un petit effectif. */
const SHOW_ALL = 3;

/**
 * D-274 · « Mon calendrier » : la semaine du coach, dans le fuseau de son espace. Ses rendez-vous, ses créneaux de travail
 * et ses échéances, puis les séances publiées et les courses de ses élèves, jour par jour. Chaque ligne mène à l’élève.
 * Décision 2026-12-08-mon-calendrier-resume : à 20 élèves et plus, les séances se résument en une ligne par jour ; seules
 * celles à regarder (sans nouvelle, non faites, faites en partie) restent nommées, le reste se déplie. Filtre par groupe.
 */
export default async function MyCalendar({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ week?: string; team?: string; google?: string }> }) {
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
  // décision 2026-12-12-google-agenda : à l’ouverture, Google Agenda se met à jour après la réponse (au plus toutes les 30 secondes).
  if (google.connected) syncMineSoon(wid, actor.userId);
  const base = `/coach/${wid}`;
  const first = (n: string) => n.split(' ')[0] ?? n;
  const team = sp.team && data.teams.some((t) => t.id === sp.team) ? sp.team : null;
  const inTeam = team ? new Set(data.roster.filter((a) => a.teams.some((t) => t.id === team)).map((a) => a.id)) : null;
  const here = (href: { week?: string; team?: string | null }) => {
    const q = new URLSearchParams({ week: href.week ?? monday });
    const t = href.team === undefined ? team : href.team;
    if (t) q.set('team', t);
    return `${base}/calendar/moi?${q}`;
  };

  return (
    <Stack gap={5}>
      <Stack gap={4}>
        <CalendarChooser wid={wid} week={monday} selected="me" athletes={data.roster.map((a) => ({ id: a.id, name: a.name + (a.state === 'invited' ? ' (invité·e)' : '') }))} teams={data.teams} />
        <Stack gap={1}>
          <Eyebrow tone="coach">{formatWeekRange(monday)} · heure de ton espace</Eyebrow>
          <Heading level={1} size={1}>Mon calendrier</Heading>
        </Stack>
        <WeekNav monday={monday} today={today} href={(w) => here({ week: w })} />
        {data.teams.length ? (
          <SegmentedLinks label="Séances de quel groupe ?" items={[{ href: here({ team: null }), label: 'Tous', current: !team }, ...data.teams.map((t) => ({ href: here({ team: t.id }), label: t.name, current: team === t.id }))]} />
        ) : null}
        {team ? <Text size="sm"><Link href={`${base}/groups/${team}/week?semaine=${monday}`}>Ouvrir la semaine du groupe, élève par élève</Link></Text> : null}
      </Stack>

      <ol className={s.myWeek} aria-label="Ma semaine">
        {data.week.map((d) => {
          const sessions = (over.sessions.get(d.date) ?? []).filter((x) => !inTeam || inTeam.has(x.athleteId));
          const races = (over.races.get(d.date) ?? []).filter((x) => !inTeam || inTeam.has(x.athleteId));
          const sum = daySessionsSummary(today, sessions.map((x) => ({ localDate: d.date, state: x.result })));
          const rated = sessions.map((x) => ({ ...x, st: sessionState({ localDate: d.date, state: x.result }, today) }));
          const look = rated.filter((x) => needsAttention(x.st)).sort((a, b) => ATTENTION_ORDER.indexOf(a.st) - ATTENTION_ORDER.indexOf(b.st));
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
                {sessions.length ? (
                  <div className={s.mySum}>
                    <span className={s.myDot} aria-hidden="true" />
                    <span className={s.myText}>{sum.text}</span>
                  </div>
                ) : null}
                {(sessions.length <= SHOW_ALL ? rated : look.slice(0, MAX_ATTENTION)).map((x) => (
                  <Link key={x.workoutId} href={`${base}/calendar?athlete=${x.athleteId}&week=${monday}`} className={cx(s.myLine, needsAttention(x.st) && s.myLook)}>
                    <span className={s.myText}><strong>{first(x.athleteName)}</strong> · {x.title}</span>
                    <span className={s.myMeta}>{needsAttention(x.st) ? WEEK_DOT_LABELS[x.st] : SPORT_LABELS[x.sport]}</span>
                  </Link>
                ))}
                {sessions.length > SHOW_ALL ? (
                  <details className={s.myMore}>
                    <summary>{look.length > MAX_ATTENTION ? `Voir les ${sessions.length} séances, dont ${look.length - MAX_ATTENTION} autres à regarder` : `Voir les ${sessions.length} séances`}</summary>
                    {rated.map((x) => (
                      <Link key={x.workoutId} href={`${base}/calendar?athlete=${x.athleteId}&week=${monday}`} className={s.myLine}>
                        <span className={s.myText}><strong>{first(x.athleteName)}</strong> · {x.title}</span>
                        <span className={s.myMeta}>{SPORT_LABELS[x.sport]} · {WEEK_DOT_LABELS[x.st]}</span>
                      </Link>
                    ))}
                  </details>
                ) : null}
                {d.tasksDue ? <Cluster gap={2}><Badge>{d.tasksDue} tâche{d.tasksDue > 1 ? 's' : ''} à échéance</Badge></Cluster> : null}
                {free ? <Text size="sm" muted>Libre</Text> : null}
              </div>
            </li>
          );
        })}
      </ol>

      {/* décision 2026-12-12-google-agenda : Google Agenda dans les deux sens. */}
      {google.available ? (
        <GoogleCalendarCard wid={wid} role="coach" account={google.account} lastSyncAt={google.lastSyncAt} problem={google.problem} timeZone={tz}
          notice={isGoogleNotice(sp.google) ? sp.google : null} />
      ) : null}
    </Stack>
  );
}
