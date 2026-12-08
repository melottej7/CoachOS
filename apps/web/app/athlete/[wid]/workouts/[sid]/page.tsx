import { notFound } from 'next/navigation';
import { stravaStatus } from '@/server/commands/strava';
import {
  addDays, canGiveFeedback, formatDuration, formatLongDate, RESULT_STATE_LABELS, sessionView, SPORT_LABELS, strengthPlan, todayIn, type Block, type References, isStrength, describeWodScore,
} from '@coachos/domain';
import t from '@/views/athlete/today.module.css';
import { requireActor } from '@/server/auth/session';
import { athleteSchedule, athleteWorkout } from '@/server/repo/athlete';
import { MarkSeen } from '@/views/athlete/mark-seen';
import { athleteContext, isUuid } from '@/server/repo/context';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import { exerciseMap } from '@/server/repo/exercises';
import {
  AnchorButton, Badge, Banner, Card, Cluster, Disclosure, Eyebrow, Heading, LinkButton, SessionRows, SessionStats, SessionStrip, Stack, Text,
} from '@/design';
import { ExerciseHowTo } from '@/views/athlete/exercise-howto';
import { SessionDrills } from '@/views/shared/drill-sheet';
import { StrengthLog } from '@/views/athlete/strength-log';
import { FollowButton } from '@/views/athlete/follow-button';

export const metadata = { title: 'Séance' };

/**
 * X42 · Lecture de la version publiée (refonte Chrono, D-129) : la séance d’un coup d’œil, ses cibles personnelles,
 * « Voir comment faire » sous chaque exercice, la montre, et le retour.
 */
export default async function AthleteWorkoutPage({ params, searchParams }: { params: Promise<{ wid: string; sid: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { wid, sid } = await params;
  const { notice } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx || !isUuid(sid)) notFound();
  const aid = ctx.athlete.id;
  const [found, est] = await Promise.all([
    athleteWorkout(actor.userId, wid, aid, sid),
    readEstimateReferences(actor.userId, wid, aid), // D-266 : VMA déduite pour la durée et la distance
  ]);
  const refs: References = est.refs;
  if (!found) notFound();
  const { workout: w, feedback } = found;
  // Décision 2026-12-08-seance-precedente-suivante : passer d’une séance à l’autre sans revenir au Programme (trois semaines de part et d’autre).
  const [exercises, around] = await Promise.all([
    exerciseMap(actor.userId, wid, w.intervals),
    athleteSchedule(actor.userId, wid, aid, addDays(w.localDate, -21), addDays(w.localDate, 21)),
  ]);
  const at = around.findIndex((x) => x.id === w.id);
  const prev = at > 0 ? around[at - 1] : undefined;
  const next = at >= 0 ? around[at + 1] : undefined;
  const today = todayIn(ctx.athlete.timeZone);
  const open = canGiveFeedback(w.localDate, today, w.canceled);
  const strava = open && !feedback && !isStrength(w.sport) ? await stravaStatus(actor.userId, wid) : null; // D-276
  const base = `/athlete/${wid}`;
  const view = sessionView(w.intervals, w.sport, refs, w.durationSeconds, est.estimate);
  const plan = strengthPlan(w.intervals);
  const followable = !w.canceled && w.intervals.length > 0 && (isStrength(w.sport) || plan.length > 0);
  const back = w.localDate === today ? { href: `${base}/today`, label: 'Aujourd’hui' } : { href: `${base}/schedule?week=${w.localDate}`, label: 'Programme' };

  return (
    <Stack gap={6}>
      <Cluster between>
        <LinkButton href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</LinkButton>
        {prev || next ? (
          <Cluster as="nav" gap={1} nowrap aria-label="Autres séances">
            {prev ? <LinkButton href={`${base}/workouts/${prev.id}`} variant="ghost" size="sm" icon="chevronLeft" aria-label={`Séance précédente : ${prev.title}, ${formatLongDate(prev.localDate)}`}>Précédente</LinkButton> : null}
            {next ? <LinkButton href={`${base}/workouts/${next.id}`} variant="ghost" size="sm" iconRight="chevronRight" aria-label={`Séance suivante : ${next.title}, ${formatLongDate(next.localDate)}`}>Suivante</LinkButton> : null}
          </Cluster>
        ) : null}
      </Cluster>
      <MarkSeen wid={wid} sid={w.id} revision={w.revision} />
      {notice === 'sent' ? <Banner tone="success" title="Retour envoyé">Ton coach le verra dans ses Retours.</Banner> : null}

      <Stack gap={1}>
        <Eyebrow tone="coach">{formatLongDate(w.localDate)} · {SPORT_LABELS[w.sport]}</Eyebrow>
        <Cluster gap={3} align="baseline"><Heading level={1} size={1}>{w.title}</Heading>{w.canceled ? <Badge tone="warning">Annulée</Badge> : null}</Cluster>
      </Stack>

      {/* Décision 2026-12-08-seance-deux-colonnes : à l’ordinateur, le déroulé à gauche, les gestes et le retour à droite ; au téléphone, l’ordre d’avant (propriété order). */}
      <div className={t.mix}>
      <div className={t.col}>
        <div className={t.cell} style={{ order: 1 }}>
          <div data-tour="workout-details"><SessionStats view={view} /></div>
        </div>
        <div className={t.cell} style={{ order: 3 }}>
          {w.intervals.length ? <Stack gap={6} data-tour="structure">
            <SessionStrip view={view} profile />
            <SessionRows view={view} extra={(r) => r.exerciseIds.length ? (
              <Stack gap={1}>{r.exerciseIds.map((id) => exercises[id] ? <ExerciseHowTo key={id} wid={wid} exercise={exercises[id]} /> : null)}</Stack>
            ) : null} />
            {/* Bibliothèque, tranche 3 : les éducatifs nommés dans les notes, chacun avec sa fiche. */}
            <SessionDrills blocks={w.intervals as Block[]} />
          </Stack> : null}
        </div>
        <div className={t.cell} style={{ order: 4 }}>
          {w.instructions ? (
            <Card pad={4}><Stack gap={1}><Eyebrow>Consignes de ton coach</Eyebrow><Text prose>{w.instructions}</Text></Stack></Card>
          ) : !w.intervals.length ? <Text muted>Aucune consigne supplémentaire.</Text> : null}
        </div>
      </div>
      <div className={t.col}>
        <div className={t.cell} style={{ order: 2 }}>
          {/* D-276 : la séance faite, le retour se donne d’ici, sans descendre ; avec Strava relié, la sortie se choisit en un geste. */}
          {open && !feedback ? (
            <Stack gap={2}>
              <Text strong>Séance faite ?</Text>
              <Cluster gap={2} grow>
                {strava?.available && strava.connected ? <LinkButton href={`${base}/workouts/${sid}/feedback?strava=1`} variant="coach" size="lg" icon="download">Depuis Strava</LinkButton> : null}
                <LinkButton href={`${base}/workouts/${sid}/feedback`} variant={strava?.available && strava.connected ? 'secondary' : 'coach'} size="lg" icon="check">J’ai fait ma séance</LinkButton>
              </Cluster>
            </Stack>
          ) : null}
        </div>
        <div className={t.cell} style={{ order: 5 }}>
          {w.canceled ? null : (
            <Stack gap={2}>
              <Cluster gap={2} grow>
                {followable ? <FollowButton href={`${base}/workouts/${sid}/suivre`} sid={sid} /> : null}
                {/* Audit d’usage (T4) : une séance de musculation se suit sur le téléphone, pas sur la montre. */}
                {isStrength(w.sport) ? null : <AnchorButton href={`/media/workspaces/${wid}/athletes/${aid}/workouts/${sid}/fit`} download size="lg" icon="watch" data-tour="watch">Pour ma montre</AnchorButton>}
              </Cluster>
              {isStrength(w.sport) ? null : <Disclosure summary="Comment la mettre sur ma montre ?">
                <Stack as="ol" gap={2}>
                  <li><Text size="sm">1. Télécharge le fichier sur un ordinateur (il se termine par .fit).</Text></li>
                  <li><Text size="sm">2. Branche ta montre Garmin avec son câble.</Text></li>
                  <li><Text size="sm">3. Copie le fichier dans le dossier GARMIN › NewFiles de la montre, puis débranche-la.</Text></li>
                  <li><Text size="sm">4. Sur la montre : Entraînement › Séances. Les cibles d’allure, de puissance ou de fréquence cardiaque sont reprises ; les zones sans VMA et le ressenti sont dans le nom ou la note de l’étape.</Text></li>
                  <li><Text size="sm" muted>Sur Mac, la montre n’apparaît pas toujours dans le Finder : il faut alors un outil de transfert compatible.</Text></li>
                </Stack>
              </Disclosure>}
            </Stack>
          )}
        </div>
        <div className={t.cell} style={{ order: 6 }}>
          <Card as="section" pad={5} aria-labelledby="mon-retour" data-tour="feedback-cta">
            <Stack gap={4}>
              <Cluster between><Heading level={2} size={4} id="mon-retour">Mon retour</Heading>{feedback ? <Badge tone="success" dot>{feedback.reviewedAt ? 'Lu par ton coach' : 'Envoyé'}</Badge> : null}</Cluster>
              {feedback ? (
                <Text size="md">
                  <strong>{RESULT_STATE_LABELS[feedback.state]}</strong>
                  {feedback.durationSeconds ? ` · ${formatDuration(feedback.durationSeconds)}` : ''}
                  {feedback.rpe !== null ? ` · effort ${feedback.rpe}/10` : ''}
                </Text>
              ) : null}
              {feedback?.wodScore ? <Text size="md" data-wod-score>Score : <strong>{describeWodScore(feedback.wodScore)}</strong></Text> : null}
              {feedback?.strengthLog.length ? <StrengthLog plan={plan} log={feedback.strengthLog} /> : null}
              {feedback && feedback.observedRevision !== w.revision ? (
                <Banner tone="warning">Ton coach a mis à jour cette séance après ton retour. Ton retour porte sur la version précédente.</Banner>
              ) : null}
              {open ? (
                <Cluster gap={2} grow>
                  <LinkButton href={`${base}/workouts/${sid}/feedback`} variant={feedback ? 'secondary' : 'coach'} size="lg">{feedback ? 'Corriger mon retour' : 'Donner mon retour'}</LinkButton>
                  <LinkButton href={`${base}/messages/coach?seance=${sid}`} size="lg" icon="chat">En parler à mon coach</LinkButton>
                </Cluster>
              ) : !feedback ? (
                <Text muted>{w.canceled ? 'Séance annulée : pas de retour attendu.' : 'Tu pourras donner ton retour à partir du jour de la séance.'}</Text>
              ) : null}
            </Stack>
          </Card>
        </div>
      </div>
      </div>
    </Stack>
  );
}
