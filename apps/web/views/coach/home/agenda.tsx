import Link from 'next/link';
import { addDays, APPOINTMENT_KIND_LABELS, dayOfMonth, formatEstimate, formatWeekRange, formatWeekday } from '@coachos/domain';
import type { AgendaDay } from '@/server/repo/portfolio';
import { Badge, Card, Cluster, Heading, Icon, IconLinkButton, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import s from './home.module.css';

/** Ma semaine (CE-H-05) : sept jours d’un coup d’œil (séances publiées), puis seulement les jours où quelque chose m’attend. */
export function Agenda({ base, week, monday, today, timeZone, href }: { base: string; week: AgendaDay[]; monday: string; today: string; timeZone: string; href: (week: string) => string }) {
  const busy = week.filter((d) => d.appointments.length || d.slots.length);
  return (
    <Card as="section" pad={5} id="semaine" className={s.anchor} aria-labelledby="agenda-title" data-tour="planning-agenda">
      <Stack gap={4}>
        <Cluster between gap={2} nowrap>
          <Heading level={2} size={4} id="agenda-title"><Link href={href('')} className={s.agendaTitle} title={`Revenir à cette semaine · heures du fuseau ${timeZone.replace(/_/g, ' ')}`}>{formatWeekRange(monday)}</Link></Heading>
          <Cluster gap={1} nowrap>
            <IconLinkButton href={href(addDays(monday, -7))} icon="chevronLeft" label="Semaine précédente" size="sm" />
            <IconLinkButton href={href(addDays(monday, 7))} icon="chevronRight" label="Semaine suivante" size="sm" />
          </Cluster>
        </Cluster>
        <ol className={s.week} aria-label="Séances publiées par jour">
          {week.map((d) => {
            const n = d.appointments.length;
            return (
              <li key={d.date} className={cx(s.weekDay, d.date === today && s.weekToday, d.date < today && s.weekPast)} aria-current={d.date === today ? 'date' : undefined}
                aria-label={`${formatWeekday(d.date)} ${dayOfMonth(d.date)} : ${d.sessions} séance${d.sessions > 1 ? 's' : ''}${n ? `, ${n} rendez-vous` : ''}`}>
                <span className={s.weekLetter}>{formatWeekday(d.date).slice(0, 1)}</span>
                <strong>{dayOfMonth(d.date)}</strong>
                <span className={s.weekCount} data-none={!d.sessions || undefined}>{d.sessions || '·'}</span>
                {n ? <span className={s.weekAppt} aria-hidden="true" /> : null}
              </li>
            );
          })}
        </ol>
        {busy.length ? (
          <ol className={s.agenda}>
            {busy.map((d) => (
              <li key={d.date} className={cx(s.day, d.date === today && s.dayToday, d.date < today && s.dayPast)}>
                <div className={s.dayDate}><span>{formatWeekday(d.date).slice(0, 3)}</span><strong>{dayOfMonth(d.date)}</strong></div>
                <Stack gap={2} className={s.dayBody}>
                  {d.appointments.map((a) => (
                    <div key={a.id} className={s.appt}>
                      <Text size="sm"><strong className={s.time}>{a.localTime}</strong> {a.title} · <Link href={`${base}/athletes/${a.athleteId}#rdv`}>{a.athleteName}</Link></Text>
                      <Cluster gap={2}>
                        <Text size="sm" muted>{APPOINTMENT_KIND_LABELS[a.kind]} · {a.durationMin} min</Text>
                        {a.videoUrl ? <a className={s.join} href={a.videoUrl} target="_blank" rel="noopener noreferrer">Rejoindre<Icon name="arrowUpRight" size={14} /></a> : null}
                        {a.status === 'done' ? <Badge tone="success">Fait</Badge> : null}
                      </Cluster>
                    </div>
                  ))}
                  {d.slots.map((x) => (
                    <Text key={x.key} size="sm" className={s.slot}>
                      <Icon name="clock" size={14} /> {x.time ?? 'Dans la journée'} · {x.title}{x.athlete ? <> · <Link href={`${base}/athletes/${x.athlete.id}`}>{x.athlete.name}</Link></> : null}
                      {x.estimateMin ? <span className={s.muted}> · {formatEstimate(x.estimateMin)}</span> : null}
                    </Text>
                  ))}
                </Stack>
              </li>
            ))}
          </ol>
        ) : null}
      </Stack>
    </Card>
  );
}
