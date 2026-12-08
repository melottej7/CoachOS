import { InstallGuide } from '@/views/athlete/install-guide';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { KeepOffline } from '@/components/offline';
import {
  addDays, bilanCompletion, canGiveFeedback, deriveBilan, effortGap, formatLongDate, formatShortDate, RESULT_STATE_LABELS, sessionIntent, sessionView, SPORT_LABELS, streak, STREAK_MAX_WEEKS, todayIn, weekStart,
  type References, isStrength
} from '@coachos/domain';
import { myCheckinState } from '@/server/commands/checkins';
import { requireActor } from '@/server/auth/session';
import { athleteSchedule, nextWorkout, type AthleteWorkout } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { readAthleteProfile, readBilanDraft } from '@/server/commands/athlete-profile';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import {
  Badge, Banner, Card, Cluster, EmptyState, Eyebrow, Heading, LinkButton, LinkList, LinkListItem, SessionRows, SessionStats, SessionStrip, Stack, Text, VisuallyHidden, ZoneChip, type ZoneLevel,
} from '@/design';
import { FeedbackSent, QuickFeedback } from '@/views/athlete/quick-feedback';
import { FollowButton } from '@/views/athlete/follow-button';
import t from '@/views/athlete/today.module.css';
import { MarkSeen } from '@/views/athlete/mark-seen';

export const metadata = { title: 'Aujourd’hui' };

const dayLabel = (d: string) => formatShortDate(d).replace(/\.$/, '');
const strength = (w: AthleteWorkout) => isStrength(w.sport) || JSON.stringify(w.intervals).includes('"exercise":{');

/**
 * X40 · Aujourd’hui (refonte Chrono, D-129) : la séance du jour dans ses allures d’un coup d’œil, la suivre,
 * le retour en 15 secondes, puis la suite de la semaine. Toutes les lectures partent en même temps.
 * Fluidité (bilan produit) : la séance et son retour d’abord, sur le premier écran ; le bilan et l’installation ensuite.
 */
export default async function Today({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { wid } = await params;
  const { notice } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const aid = ctx.athlete.id;
  const today = todayIn(ctx.athlete.timeZone);
  const yesterday = addDays(today, -1);
  const monday = weekStart(today);
  const [todays, pastDay, week, next, profile, est, point, history] = await Promise.all([
    athleteSchedule(actor.userId, wid, aid, today, today),
    athleteSchedule(actor.userId, wid, aid, yesterday, yesterday),
    athleteSchedule(actor.userId, wid, aid, addDays(today, 1), addDays(today, 6)),
    nextWorkout(actor.userId, wid, aid, today),
    readAthleteProfile(actor.userId, wid, aid),
    readEstimateReferences(actor.userId, wid, aid), // D-266 : VMA déduite pour la durée et la distance
    myCheckinState(actor.userId, wid, aid, today), // point de la semaine, si le coach l’a activé
    // Décision 2026-12-08-audit-interface : ses semaines complètes d’affilée, sous le retour envoyé.
    athleteSchedule(actor.userId, wid, aid, addDays(monday, -7 * STREAK_MAX_WEEKS), addDays(monday, 6)),
  ]);
  const run = streak(today, history.filter((w) => !w.canceled).map((w) => ({ localDate: w.localDate, state: w.feedbackState })));
  const refs: References = est.refs;
  const draft = profile ? null : await readBilanDraft(actor.userId, wid, aid);
  const progress = draft ? bilanCompletion(deriveBilan(draft.answers)) : null;
  const pending = pastDay.filter((w) => !w.canceled && !w.feedbackState);
  const upcoming = week.filter((w) => !w.canceled).slice(0, 4);
  const base = `/athlete/${wid}`;

  const feedback = (w: AthleteWorkout, when: string) => {
    if (w.canceled || !canGiveFeedback(w.localDate, today, w.canceled)) return null;
    const intent = sessionIntent(w.intervals);
    const detailHref = `${base}/workouts/${w.id}/feedback`;
    if (!w.feedbackState) return <QuickFeedback wid={wid} aid={aid} sid={w.id} revision={w.revision} intent={intent} when={when} detailHref={detailHref} intervals={w.intervals} />;
    return <FeedbackSent stateLabel={RESULT_STATE_LABELS[w.feedbackState]} gap={effortGap(intent, w.feedbackRpe)} intent={intent} detailHref={detailHref} streak={run.text} />;
  };

  return (
    <Stack gap={6}>
      <KeepOffline urls={[...todays, ...week].filter((w) => !w.canceled).flatMap((w) => [`${base}/workouts/${w.id}`, ...(isStrength(w.sport) ? [`${base}/workouts/${w.id}/suivre`] : [])])} />
      <VisuallyHidden><h1>Aujourd’hui</h1></VisuallyHidden>
      {notice === 'joined' ? <Banner tone="success" title={`Bienvenue dans ${ctx.workspace.name}`}>Tes séances publiées apparaissent ici et dans Programme.</Banner> : null}
      {/* Décision 2026-12-08-eleve-deux-colonnes : à l’ordinateur, la séance à gauche, le reste de la semaine à droite. */}
      <div className={t.duo}>
      <Stack gap={6}>
      {todays.length ? todays.map((w, k) => {
        const view = sessionView(w.intervals, w.sport, refs, w.durationSeconds, est.estimate);
        const fb = feedback(w, 'd’aujourd’hui');
        const follow = strength(w) && w.intervals.length > 0 && !w.canceled;
        // Décision 2026-12-08-audit-interface : un seul bouton plein, collé en bas sur téléphone pour la première séance du jour.
        const primary = follow
          ? <FollowButton href={`${base}/workouts/${w.id}/suivre`} sid={w.id} />
          : <LinkButton href={`${base}/workouts/${w.id}`} variant="coach" size="lg" data-tour={k === 0 ? 'today-open' : undefined}>Voir la séance</LinkButton>;
        return (
          <Fragment key={w.id}>
            <Card as="article" pad={4} className={t.card} aria-labelledby={`t-${w.id}`} data-tour={k === 0 ? 'today-card' : undefined}>
              {w.canceled ? null : <MarkSeen wid={wid} sid={w.id} revision={w.revision} />}
              <Stack gap={1}>
                <Eyebrow tone="coach">{formatLongDate(today)} · {SPORT_LABELS[w.sport]}</Eyebrow>
                <Cluster gap={3} align="baseline"><Heading level={2} size={1} id={`t-${w.id}`}>{w.title}</Heading>{w.canceled ? <Badge tone="warning">Annulée</Badge> : null}</Cluster>
              </Stack>
              <SessionStats view={view} />
              <SessionStrip view={view} profile />
              {w.instructions ? <Stack gap={1}><Eyebrow>Consignes de ton coach</Eyebrow><Text prose>{w.instructions}</Text></Stack> : null}
              <SessionRows view={view} />
              {follow ? <Link href={`${base}/workouts/${w.id}`} data-tour={k === 0 ? 'today-open' : undefined}>Voir le détail de la séance</Link> : null}
              {fb ? <><hr className={t.rule} />{fb}</> : null}
            </Card>
            {k === 0 ? <div className={t.thumb} data-testid="today-thumb"><div>{primary}</div></div> : <Cluster gap={2} grow>{primary}</Cluster>}
          </Fragment>
        );
      }) : (
        <Stack gap={4}>
          <Stack gap={1}><Eyebrow tone="coach">{formatLongDate(today)}</Eyebrow><Heading level={2} size={1}>Repos</Heading></Stack>
          <div data-tour="today-empty">
            <EmptyState icon="calendar" title="Pas de séance aujourd’hui" action={<Cluster gap={2}>
              {next ? <LinkButton href={`${base}/workouts/${next.id}`} variant="coach">Voir la prochaine</LinkButton> : null}
              {/* D-255 : du sport fait quand même, son coach le voit. */}
              <LinkButton href={`${base}/workouts/new`} variant="secondary" icon="plus">Ajouter une séance faite</LinkButton>
            </Cluster>}>
              {next ? `Prochaine séance : ${next.title}, ${dayLabel(next.localDate)}.` : 'Ton coach n’a pas encore publié la suite. Tu seras prévenu·e.'}
            </EmptyState>
          </div>
        </Stack>
      )}

      {pending.map((w) => (
        <Card as="section" key={w.id} pad={4} aria-labelledby={`p-${w.id}`}>
          <Stack gap={3}>
            <Stack gap={1}><Eyebrow>Hier · {SPORT_LABELS[w.sport]}</Eyebrow><Heading level={2} size={4} id={`p-${w.id}`}>{w.title}</Heading></Stack>
            {feedback(w, 'd’hier')}
          </Stack>
        </Card>
      ))}

      </Stack>
      <Stack gap={6}>
      {!profile ? (
        <Banner tone="coach" title="Ton bilan" action={<LinkButton href={`${base}/setup?bilan=1`} size="sm" variant="coach">{progress ? 'Continuer' : 'Commencer'}</LinkButton>}>
          {progress ? `${progress.answered} réponse${progress.answered > 1 ? 's' : ''} sur ${progress.total}.` : '2 minutes'} pour que ton coach prépare un programme qui te ressemble.
        </Banner>
      ) : null}
      {/* Point de la semaine : une ligne à toucher, du vendredi au mardi, tant qu’il n’est pas envoyé. */}
      {point.enabled && point.dueWeek && !point.answered ? (
        <LinkList label="Point de la semaine">
          <LinkListItem href={`${base}/point`} title="Ton point de la semaine" meta="4 réponses · 20 secondes" />
        </LinkList>
      ) : null}
      <InstallGuide variant="today" />

      {upcoming.length ? (
        <Stack as="section" gap={3} aria-labelledby="suite">
          <Cluster between align="baseline"><Heading level={2} size={4} id="suite">La suite de ta semaine</Heading><Link href={`${base}/schedule`}>Tout le programme</Link></Cluster>
          <LinkList label="Séances à venir">
            {upcoming.map((w) => {
              const v = sessionView(w.intervals, w.sport, refs, w.durationSeconds, est.estimate);
              return <LinkListItem key={w.id} href={`${base}/workouts/${w.id}`} leading={v.keyZone ? <ZoneChip zone={Math.min(7, v.keyZone) as ZoneLevel} /> : undefined} title={w.title} meta={`${dayLabel(w.localDate)}${v.minutes ? ` · ${v.minutes} min` : ''}`} />;
            })}
          </LinkList>
        </Stack>
      ) : null}
      </Stack>
      </div>
      {/* La place du bouton collé en bas, pour que la fin de la page reste lisible au-dessus. */}
      {todays.length ? <div className={t.spacer} aria-hidden="true" /> : null}
    </Stack>
  );
}
