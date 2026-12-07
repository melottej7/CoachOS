import { notFound } from 'next/navigation';
import { addDays, lastDoneByExercise, loadProgress } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachWorkout } from '@/server/repo/coach';
import { dayFlags } from '@/server/commands/day-flags';
import { athleteLevels, listBlockTemplates } from '@/server/repo/library';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import { listExercises } from '@/server/repo/exercises';
import { coachContext } from '@/server/repo/context';
import { athleteGear } from '@/server/commands/athlete-profile';
import { strengthHistory } from '@/server/repo/stats';
import { Cluster, Eyebrow, Heading, LinkButton, Stack } from '@/design';
import { WorkoutForm } from '@/views/coach/workout/workout-form';
import { AthleteLink } from '@/views/coach/athlete-link';
import { aiEnabled } from '@/server/ai/settings';
import { toExerciseOption } from '@/views/coach/workout/exercise-option';

export const metadata = { title: 'Modifier la séance' };

/** X21, refonte Chrono (D-147) : chaque enregistrement crée une révision immuable. Lectures en parallèle. */
export default async function EditWorkout({ params, searchParams }: { params: Promise<{ wid: string; aid: string; sid: string }>; searchParams: Promise<{ from?: string }> }) {
  const { wid, aid, sid } = await params;
  const { from } = await searchParams;
  // Retour sûr : seulement une page coach du même espace (séance de groupe, D-042).
  const returnTo = from && from.startsWith(`/coach/${wid}/`) && !from.includes('//') ? from : undefined;
  const actor = await requireActor();
  const [w, ctx, exercises, gear, history, savedBlocks, est, levels] = await Promise.all([
    coachWorkout(actor.userId, wid, aid, sid),
    coachContext(actor.userId, wid),
    listExercises(actor.userId, wid),
    athleteGear(actor.userId, wid, aid),
    strengthHistory(actor.userId, wid, aid),
    listBlockTemplates(actor.userId, wid),
    readEstimateReferences(actor.userId, wid, aid), // D-266
    athleteLevels(actor.userId, wid, aid),
  ]);
  if (!w) notFound();
  // D-213 : jours « Pas de grosse séance » autour de la date de la séance.
  const flagged = await dayFlags(actor.userId, wid, aid, addDays(w.working.localDate, -60), addDays(w.working.localDate, 120));
  const detail = `/coach/${wid}/athletes/${aid}/workouts/${sid}`;
  const r = w.working;
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={returnTo ?? detail} variant="ghost" size="sm" icon="chevronLeft">{returnTo ? 'Séance de groupe' : 'Retour à la séance'}</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach"><AthleteLink wid={wid} id={aid}>{w.athlete.displayName}</AthleteLink> · version {r.number}</Eyebrow>
        <Heading level={1} size={1}>Modifier la séance</Heading>
      </Stack>
      <WorkoutForm flagged={flagged} levels={levels} ai={await aiEnabled(actor.userId, wid)} modules={ctx?.modules} exercises={exercises.map(toExerciseOption)} gear={gear} lastDone={lastDoneByExercise(loadProgress(history))}
        savedBlocks={savedBlocks} refs={est.refs} estimate={est.estimate} wid={wid} aid={aid} athleteName={w.athlete.displayName} timeZone={r.timeZone} cancelHref={returnTo ?? detail} returnTo={returnTo}
        edit={{ sid, expectedRevision: r.number, published: w.published !== null }}
        initial={{ title: r.title, localDate: r.localDate, sport: r.sport, minutes: r.durationSeconds ? String(Math.round(r.durationSeconds / 60)) : '', instructions: r.instructions, intervals: r.intervals }} />
    </Stack>
  );
}
