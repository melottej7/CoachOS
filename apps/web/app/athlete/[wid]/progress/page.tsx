import { notFound } from 'next/navigation';
import {
  addDays, daysUntil, equivalents, formatDuration2, formatLongDate, loadProgress, PERFORMANCE_KIND_LABELS, SPORT_LABELS, todayIn, weekStart,
} from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { athleteActivities, athleteScore, athleteStats, strengthHistory } from '@/server/repo/stats';
import { readPerformances } from '@/server/commands/performances';
import t from '@/views/athlete/today.module.css';
import { Card, Heading, Icon, LinkList, LinkListItem, Stack, Text } from '@/design';
import { StatsPanel } from '@/views/stats/stats-panel';
import { LoadProgress } from '@/views/stats/load-progress';
import { ActivityChart } from '@/views/stats/activity-chart';
import { EnduranceScoreCard } from '@/views/stats/endurance-score-card';
import s from './progress.module.css';

export const metadata = { title: 'Progression' };

const km = (m: number) => (m < 1000 ? `${m} m` : `${String(Math.round(m / 100) / 10).replace('.', ',')} km`);

/** CE-E-03 · Progression (refonte Chrono, D-134 ; compacte, volume en tête, D-282) : volume, objectif et zones, score, entraînements, charges, résultats. */
export default async function Progress({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ periode?: string }> }) {
  const { wid } = await params;
  const { periode } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const aid = ctx.athlete.id;
  const today = todayIn(ctx.athlete.timeZone);
  const weeks = [4, 8, 12].includes(Number(periode)) ? Number(periode) : 8;
  const from = addDays(weekStart(today), -7 * (weeks - 1));
  const to = addDays(weekStart(today), 6);
  const [data, history, results, acts, score] = await Promise.all([
    athleteStats(actor.userId, wid, aid, from, to, today),
    strengthHistory(actor.userId, wid, aid),
    readPerformances(actor.userId, wid, aid),
    athleteActivities(actor.userId, wid, aid, today),
    athleteScore(actor.userId, wid, aid, today),
  ]);
  if (!data) notFound();
  const loads = loadProgress(history);
  const { goal } = data;
  const left = goal?.targetDate ? daysUntil(today, goal.targetDate) : null;

  return (
    <Stack gap={6}>
      <Heading level={1} size={1}>Ta progression</Heading>

      {/* Décision 2026-12-08-eleve-pages-larges : à l’ordinateur, le volume et les entraînements à gauche, le reste à droite. */}
      <div className={t.duo}>
      <Stack gap={6}>
      {/* D-282 · Le volume d’abord : c’est ce que l’élève vient voir. */}
      <Card pad={4} as="section" aria-labelledby="mon-activite" data-tour="progress-volume">
        <Stack gap={3}>
          <Heading level={2} size={4} id="mon-activite">Ton volume</Heading>
          <ActivityChart acts={acts ?? []} today={today} you />
        </Stack>
      </Card>

      <StatsPanel volumeBars={false} s={data.summary} delta={data.delta} trend={data.trend} weeks={weeks} periodHref={(n) => `/athlete/${wid}/progress?periode=${n}`} you />
      </Stack>
      <Stack gap={6}>
      <LinkList label="Objectif et zones">
        {goal ? (
          <LinkListItem href={`/athlete/${wid}/schedule`} leading={<Icon name="flag" size={18} />}
            title={<span className={s.row}><strong>{goal.title}</strong><span className={s.rowSub}>{SPORT_LABELS[goal.sport]}{goal.targetDate ? ` · ${formatLongDate(goal.targetDate)}` : ''}</span></span>}
            meta={left !== null ? <span className={s.countSm}>{left > 0 ? `J-${left}` : left === 0 ? 'Jour J' : 'Passé'}</span> : undefined} />
        ) : (
          <LinkListItem href={`/athlete/${wid}/messages/coach`} leading={<Icon name="flag" size={18} />}
            title={<span className={s.row}><strong>Fixer ton objectif</strong><span className={s.rowSub}>Avec ton coach</span></span>} />
        )}
        <LinkListItem tour="progress-zones" href={`/athlete/${wid}/zones`} leading={<Icon name="bolt" size={18} />}
          title={<span className={s.row}><strong>Mes zones</strong><span className={s.rowSub}>Allures, puissances et tests</span></span>} />
      </LinkList>

      {score ? (
        <Card pad={4} as="section" aria-labelledby="mon-score">
          <EnduranceScoreCard data={score} you headingId="mon-score" />
        </Card>
      ) : null}


      {loads.length ? (
        <Stack as="section" gap={3} aria-labelledby="mes-charges">
          <Stack gap={1}>
            <Heading level={2} size={4} id="mes-charges">Tes charges</Heading>
            <Text size="sm" muted>D’après tes retours de renforcement.</Text>
          </Stack>
          <LoadProgress series={loads} you />
        </Stack>
      ) : null}

      {results.length ? (
        <Stack as="section" gap={3} aria-labelledby="mes-resultats">
          <Heading level={2} size={4} id="mes-resultats">Tes résultats de référence</Heading>
          <ul className={s.results}>
            {results.map((r) => {
              const eq = equivalents(r);
              return (
                <li key={r.id} className={s.result}>
                  <span className={s.resultText}>
                    <strong>{r.name ?? PERFORMANCE_KIND_LABELS[r.kind]}</strong>
                    <Text as="span" size="sm" muted>{km(r.distanceM)} · {formatLongDate(r.doneOn).toLowerCase()}</Text>
                    {eq.length ? <Text as="span" size="sm" muted>Équivalences : {eq.map((e) => `${e.label} ${formatDuration2(e.seconds)}`).join(' · ')}</Text> : null}
                  </span>
                  <span className={s.time}>{formatDuration2(r.durationS)}</span>
                </li>
              );
            })}
          </ul>
        </Stack>
      ) : null}
      </Stack>
      </div>
    </Stack>
  );
}
