import { notFound } from 'next/navigation';
import { addDays, coachosSession, isLocalDate, linkCatalogExercises, todayIn, weekStart, lastDoneByExercise, loadProgress, parseNotation, sportsFor, templateOption, type Block, type LibraryWorkout } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { listAssignedAthletes, usualSport } from '@/server/repo/coach';
import { dayFlags } from '@/server/commands/day-flags';
import { athleteLevels, listBlockTemplates, readTemplate, listLibrary } from '@/server/repo/library';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import { coachContext, isUuid } from '@/server/repo/context';
import { listExercises } from '@/server/repo/exercises';
import { athleteGear, readAthleteProfile } from '@/server/commands/athlete-profile';
import { strengthHistory } from '@/server/repo/stats';
import { Cluster, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { WorkoutForm } from '@/views/coach/workout/workout-form';
import { AthleteLink } from '@/views/coach/athlete-link';
import { AddRace } from '@/views/coach/calendar/add-race';
import { aiEnabled } from '@/server/ai/settings';
import { toExerciseOption } from '@/views/coach/workout/exercise-option';

export const metadata = { title: 'Nouvelle séance' };

/** X20, refonte Chrono (D-147) : créer une prescription, enregistrée en brouillon. Lectures en parallèle. */
export default async function NewWorkout({ params, searchParams }: { params: Promise<{ wid: string; aid: string }>; searchParams: Promise<{ date?: string; template?: string; sport?: string; titre?: string; notation?: string }> }) {
  const { wid, aid } = await params;
  const { date, template, sport: sportParam, titre, notation } = await searchParams;
  const actor = await requireActor();
  const athlete = (await listAssignedAthletes(actor.userId, wid)).find((a) => a.id === aid);
  if (!athlete) notFound();
  const localDate = date && isLocalDate(date) ? date : todayIn(athlete.timeZone);
  const back = `/coach/${wid}/calendar?athlete=${aid}&week=${weekStart(localDate)}`;
  const [t, ctx, profile, exercises, gear, history, savedBlocks, est, library, usual, flagged, levels] = await Promise.all([
    // Depuis la bibliothèque : la séance part du modèle choisi, modifiable avant enregistrement.
    template && isUuid(template) ? readTemplate(actor.userId, wid, template) : Promise.resolve(null),
    coachContext(actor.userId, wid),
    athlete.state === 'active' ? readAthleteProfile(actor.userId, wid, aid) : Promise.resolve(null),
    listExercises(actor.userId, wid),
    athleteGear(actor.userId, wid, aid),
    strengthHistory(actor.userId, wid, aid),
    listBlockTemplates(actor.userId, wid),
    readEstimateReferences(actor.userId, wid, aid), // D-266
    listLibrary(actor.userId, wid),
    usualSport(actor.userId, wid, aid),
    dayFlags(actor.userId, wid, aid, addDays(localDate, -60), addDays(localDate, 120)), // D-213
    athleteLevels(actor.userId, wid, aid),
  ]);
  // D-214 : une séance CoachOS (lecture seule) ; ses exercices se relient à ceux du coach par leur clé de catalogue.
  const cos = t ? null : coachosSession(template);
  const mineByKey = new Map(exercises.filter((x) => x.starterKey).map((x) => [x.starterKey!, { id: x.id, name: x.name }]));
  const w: LibraryWorkout | undefined = t?.workout
    ?? (cos ? { ...cos.workout, intervals: linkCatalogExercises(cos.workout.intervals as Block[], mineByKey) as LibraryWorkout['intervals'] } : undefined);
  const fromId = t?.id ?? cos?.id;
  // D-121 : le sport proposé est celui de l’élève (bilan), sinon le premier du module actif ; jamais « course » par défaut pour un cycliste.
  // D-212 : sans bilan, celui de ses dernières séances.
  const modules = ctx?.modules ?? { endurance: true, strength: true };
  const allowed = sportsFor(modules);
  const defaultSport = profile?.sport && allowed.includes(profile.sport) ? profile.sport
    : usual && allowed.includes(usual) ? usual : (allowed[0] ?? 'running');
  const first = athlete.displayName.split(' ')[0] ?? athlete.displayName;
  // IA-4 (D-192) : brouillon de séance de l’assistant (sport, titre, notation) ; relu ici, rien n’est enregistré sans le coach.
  const aiSport = sportParam && (allowed as string[]).includes(sportParam) ? (sportParam as typeof defaultSport) : null;
  const aiDraft = !w && aiSport && notation && notation.length <= 700 ? parseNotation(notation, aiSport) : null;
  const fromAi = aiDraft && !aiDraft.errors.length && aiDraft.blocks.length ? { title: (titre ?? '').slice(0, 120), sport: aiSport!, intervals: aiDraft.blocks } : null;
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={back} variant="ghost" size="sm" icon="chevronLeft">Semaine de {first}</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach"><AthleteLink wid={wid} id={aid}>{athlete.displayName}</AthleteLink></Eyebrow>
        <Heading level={1} size={1}>Nouvelle séance</Heading>
        {w ? <Text muted>À partir de « {w.title} » ({cos ? 'séance CoachOS' : 'bibliothèque'}). Ajuste-la pour {first} : la séance {cos ? 'CoachOS' : 'de la bibliothèque'} ne change pas.</Text> : null}
        {fromAi ? <Text muted>Brouillon préparé par l’IA : relis-le et corrige-le ; rien n’est enregistré ni publié tant que tu ne le fais pas.</Text> : null}
      </Stack>
      {/* D-201 : choisir une séance type recharge la page ; la clé repart d’un formulaire neuf, prérempli. */}
      <WorkoutForm flagged={flagged} key={fromId ?? 'vide'} startedFrom={fromId ? 'template' : fromAi ? 'ai' : 'hand'} templates={library.map(templateOption)} levels={levels} ai={await aiEnabled(actor.userId, wid)} modules={modules} exercises={exercises.map(toExerciseOption)} gear={gear} lastDone={lastDoneByExercise(loadProgress(history))}
        savedBlocks={savedBlocks} refs={est.refs} estimate={est.estimate} wid={wid} aid={aid} athleteName={athlete.displayName} timeZone={athlete.timeZone} cancelHref={back}
        initial={w
          ? { title: w.title, localDate, sport: w.sport, minutes: w.durationSeconds ? String(Math.round(w.durationSeconds / 60)) : '', instructions: w.instructions ?? '', intervals: w.intervals }
          : fromAi ? { title: fromAi.title, localDate, sport: fromAi.sport, minutes: '', instructions: '', intervals: fromAi.intervals }
          : { title: '', localDate, sport: defaultSport, minutes: '45', instructions: '' }} />
      {/* D-257 : une course se note en trois champs, sans bâtir une séance ; audit UX : après le formulaire, plus avant le titre. */}
      {w || fromAi ? null : (
        <Cluster gap={2}><Text muted>Une course ce jour-là ?</Text><AddRace wid={wid} aid={aid} sport={defaultSport} date={localDate} after={back} /></Cluster>
      )}
    </Stack>
  );
}
