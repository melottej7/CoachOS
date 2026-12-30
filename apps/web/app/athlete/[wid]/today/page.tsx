import { InstallGuide } from '@/views/athlete/install-guide';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { KeepOffline } from '@/components/offline';
import {
  addDays, bilanCompletion, canGiveFeedback, deriveBilan, effortGap, formatLongDate, formatShortDate, RESULT_STATE_LABELS, sessionIntent, sessionView, SPORT_LABELS, streak, STREAK_MAX_WEEKS, todayIn, weekStart,
  type References, isStrength
} from '@coachos/domain';
import { myCheckinState } from '@/server/commands/checkins';
import { requireActor } from '@/server/auth/session';
import { syncMineSoon } from '@/server/google/soon';
import { athleteSchedule, nextWorkout, type AthleteWorkout } from '@/server/repo/athlete';
import { athleteContext } from '@/server/repo/context';
import { athleteActivities } from '@/server/repo/stats';
import { ActivityMini } from '@/views/stats/activity-chart';
import { readAthleteBackground } from '@/server/commands/athlete-background';
import { readAthleteProfile, readBilanDraft } from '@/server/commands/athlete-profile';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import {
  Badge, Banner, Card, Cluster, Disclosure, EmptyState, Eyebrow, Heading, Icon, LinkButton, LinkList, LinkListItem, SessionStrip, Stack, Text, VisuallyHidden, ZoneChip, type ZoneLevel,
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
/** La première phrase de la consigne du coach, 140 caractères au plus ; null sans consigne. */
function coachLine(instructions: string): string | null {
  const first = instructions.trim().split(/(?<=[.!?])\s|\n/)[0]?.trim() ?? '';
  if (!first) return null;
  return first.length > 140 ? `${first.slice(0, 139).trimEnd()}…` : first;
}

export default async function Today({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { wid } = await params;
  const { notice } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const aid = ctx.athlete.id;
  syncMineSoon(wid, actor.userId); // décision 2026-12-12-google-agenda : son Google Agenda suit, après la réponse (sans lien : rien).
  const today = todayIn(ctx.athlete.timeZone);
  const yesterday = addDays(today, -1);
  const monday = weekStart(today);
  const [todays, pastDay, week, next, profile, est, point, history, acts] = await Promise.all([
    athleteSchedule(actor.userId, wid, aid, today, today),
    athleteSchedule(actor.userId, wid, aid, yesterday, yesterday),
    athleteSchedule(actor.userId, wid, aid, addDays(today, 1), addDays(today, 6)),
    nextWorkout(actor.userId, wid, aid, today),
    readAthleteProfile(actor.userId, wid, aid),
    readEstimateReferences(actor.userId, wid, aid), // D-266 : VMA déduite pour la durée et la distance
    myCheckinState(actor.userId, wid, aid, today), // point de la semaine, si le coach l’a activé
    // Décision 2026-12-08-audit-interface : ses semaines complètes d’affilée, sous le retour envoyé.
    athleteSchedule(actor.userId, wid, aid, addDays(monday, -7 * STREAK_MAX_WEEKS), addDays(monday, 6)),
    // Retour de Jérôme (9 déc. 2026) : la progression en tête d’Aujourd’hui, la séance en aperçu dessous.
    athleteActivities(actor.userId, wid, aid, today),
  ]);
  const run = streak(today, history.filter((w) => !w.canceled).map((w) => ({ localDate: w.localDate, state: w.feedbackState })));
  const refs: References = est.refs;
  const draft = profile ? null : await readBilanDraft(actor.userId, wid, aid);
  const background = profile ? await readAthleteBackground(actor.userId, wid, aid, profile) : null;
  const progress = draft ? bilanCompletion(deriveBilan(draft.answers)) : null;
  const pending = pastDay.filter((w) => !w.canceled && !w.feedbackState);
  const upcoming = week.filter((w) => !w.canceled).slice(0, 4);
  const base = `/athlete/${wid}`;

  const feedback = (w: AthleteWorkout, when: string) => {
    if (w.canceled || !canGiveFeedback(w.localDate, today, w.canceled)) return null;
    const intent = sessionIntent(w.intervals);
    const detailHref = `${base}/workouts/${w.id}/feedback`;
    if (!w.feedbackState) return <QuickFeedback wid={wid} aid={aid} sid={w.id} revision={w.revision} intent={intent} when={when} detailHref={detailHref} intervals={w.intervals} />;
    return <FeedbackSent wid={wid} aid={aid} sid={w.id} stateLabel={RESULT_STATE_LABELS[w.feedbackState]} rpe={w.feedbackRpe} gap={effortGap(intent, w.feedbackRpe)} intent={intent} detailHref={detailHref} streak={run.text} />;
  };

  return (
    <Stack gap={6}>
      <KeepOffline urls={[...todays, ...week].filter((w) => !w.canceled).flatMap((w) => [`${base}/workouts/${w.id}`, ...(isStrength(w.sport) ? [`${base}/workouts/${w.id}/suivre`] : [])])} />
      <VisuallyHidden><h1>Aujourd’hui</h1></VisuallyHidden>
      {notice === 'joined' ? <Banner tone="success" title={`Bienvenue dans ${ctx.workspace.name}`}>Tes séances publiées apparaissent ici et dans Programme.</Banner> : null}
      {/* Décision 2026-12-08-eleve-deux-colonnes : à l’ordinateur, la séance à gauche, le reste de la semaine à droite. */}
      <div className={t.duo}>
      <Stack gap={6}>
      <ActivityMini acts={acts ?? []} today={today} href={`${base}/progress`} />
      {todays.length ? todays.map((w, k) => {
        const view = sessionView(w.intervals, w.sport, refs, w.durationSeconds, est.estimate);
        const fb = feedback(w, 'd’aujourd’hui');
        const follow = strength(w) && w.intervals.length > 0 && !w.canceled;
        const meta = [
          view.minutes ? `${view.minutesAtLeast ? 'au moins ' : ''}${view.minutes} min` : null,
          view.km ? `${view.kmAtLeast ? 'au moins ' : view.kmApprox ? '~' : ''}${view.km}` : null,
          view.keyZone ? `Z${view.keyZone}` : null,
        ].filter(Boolean).join(' · ');
        const href = `${base}/workouts/${w.id}`;
        // L’essentiel d’abord (9 déc. 2026) : un aperçu qu’on touche pour ouvrir la séance, et « Faite » juste dessous ;
        // chiffres en grand, consignes et blocs restent dans la séance.
        return (
          <Card key={w.id} as="article" pad={4} className={t.card} aria-labelledby={`t-${w.id}`} data-tour={k === 0 ? 'today-card' : undefined}>
            {w.canceled ? null : <MarkSeen wid={wid} sid={w.id} revision={w.revision} />}
            <div className={t.peek}>
              <Eyebrow tone="coach">{k === 0 ? 'Aujourd’hui' : formatLongDate(today)} · {SPORT_LABELS[w.sport]}</Eyebrow>
              <Cluster between gap={2} nowrap>
                <Heading level={2} size={3} id={`t-${w.id}`}>
                  <Link href={href} className={t.peekLink} data-tour={k === 0 ? 'today-open' : undefined}>{w.title}</Link>
                </Heading>
                {w.canceled ? <Badge tone="warning">Annulée</Badge> : <Icon name="chevronRight" size={20} />}
              </Cluster>
              {meta ? <Text size="sm" muted>{meta}</Text> : null}
              {/* Audit UX du 13 décembre : une phrase du coach sous le titre, avant de partir. */}
              {coachLine(w.instructions) ? <Text size="sm" className={t.coachLine}>« {coachLine(w.instructions)} »</Text> : null}
              <SessionStrip view={view} />
              {w.canceled ? null : <span className={t.peekMore} aria-hidden="true">Voir ma séance<Icon name="chevronRight" size={14} /></span>}
            </div>
            {follow ? <Cluster gap={2} grow><FollowButton href={`${base}/workouts/${w.id}/suivre`} sid={w.id} /></Cluster> : null}
            {fb ? <><hr className={t.rule} />{fb}</> : null}
          </Card>
        );
      }) : (
        <Stack gap={4}>
          <Stack gap={1}><Eyebrow tone="coach">{formatLongDate(today)}</Eyebrow><Heading level={2} size={1}>Repos</Heading></Stack>
          <div data-tour="today-empty">
            <EmptyState icon="calendar" title="Pas de séance aujourd’hui" action={<Cluster gap={2}>
              {next ? <LinkButton href={`${base}/workouts/${next.id}`} variant="coach">Voir la prochaine</LinkButton> : null}
              {/* D-255 : du sport fait quand même, son coach le voit. */}
              <LinkButton href={`${base}/workouts/new`} variant="secondary" icon="plus">J’ai fait une séance</LinkButton>
            </Cluster>}>
              {next ? `Prochaine séance : ${next.title}, ${dayLabel(next.localDate)}.` : 'Ton coach n’a pas encore publié la suite. Tu seras prévenu·e.'}
            </EmptyState>
          </div>
        </Stack>
      )}

      {/* Retour de Jérôme (10 déc. 2026) : les boutons du retour ne s’affichent d’office que pour la séance du jour ;
          celle d’hier tient en une ligne, qu’on touche pour faire apparaître Faite / En partie / Pas faite. */}
      {pending.map((w) => {
        const fb = feedback(w, 'd’hier');
        return fb ? (
          <section key={w.id} aria-labelledby={`p-${w.id}`} className={t.yesterday}>
            <Disclosure summary={<span id={`p-${w.id}`} className={t.yesterdayTitle}>Hier · {w.title}<Text as="span" size="sm" muted> · faite ?</Text></span>}>{fb}</Disclosure>
          </section>
        ) : null;
      })}

      {/* Retour de Jérôme (10 déc. 2026) : un petit « J’ai fait une séance », du programme ou une autre. */}
      {todays.length ? <div><LinkButton href={`${base}/workouts/new`} variant="ghost" size="sm" icon="plus" data-testid="today-did">J’ai fait une séance</LinkButton></div> : null}

      </Stack>
      <Stack gap={6}>
      {!profile ? (
        // Audit UX du 13 décembre : « Commencer » en couleur prêtait à confusion avant une sortie ; le bilan devient une ligne calme.
        <LinkList label="Ton bilan">
          <LinkListItem href={`${base}/setup?bilan=1`} title="Ton bilan pour ton programme"
            meta={progress ? `${progress.answered}/${progress.total}` : '2 min'} />
        </LinkList>
      ) : !background?.completedAt ? (
        // Décision 2026-12-30-bilan-approfondi : la suite facultative, une ligne calme jusqu’à l’envoi.
        <LinkList label="Ton bilan">
          <LinkListItem href={`${base}/setup/parcours`} title="Ton bilan : pour aller plus loin" meta={background ? 'à finir' : '4 min'} />
        </LinkList>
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
    </Stack>
  );
}
