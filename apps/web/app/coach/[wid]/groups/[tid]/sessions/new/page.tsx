import { notFound } from 'next/navigation';
import { addDays, coachosSession, linkCatalogExercises, templateOption, todayIn, type Block, type LibraryWorkout } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext, isUuid } from '@/server/repo/context';
import { teamRecipients } from '@/server/repo/group-sessions';
import { dayFlagsOf } from '@/server/commands/day-flags';
import { listLibrary, readTemplate } from '@/server/repo/library';
import { listExercises } from '@/server/repo/exercises';
import { Cluster, EmptyState, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { GroupSessionForm } from '@/views/coach/group/group-session-form';
import { aiEnabled } from '@/server/ai/settings';
import { toExerciseOption } from '@/views/coach/workout/exercise-option';

export const metadata = { title: 'Séance pour un groupe' };

/** CE-G2-01, refonte Chrono (D-148) : préparer une séance pour un groupe (base commune, destinataires exacts). */
export default async function NewGroupSession({ params, searchParams }: { params: Promise<{ wid: string; tid: string }>; searchParams: Promise<{ modele?: string; date?: string }> }) {
  const { wid, tid } = await params;
  const { modele, date } = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx || !isUuid(tid)) notFound();
  const [team, tpl, exercises, library] = await Promise.all([
    teamRecipients(actor.userId, wid, tid),
    modele && isUuid(modele) ? readTemplate(actor.userId, wid, modele) : Promise.resolve(null),
    listExercises(actor.userId, wid),
    listLibrary(actor.userId, wid),
  ]);
  if (!team) notFound();
  // D-214 : une séance CoachOS, exercices reliés à ceux du coach par leur clé de catalogue.
  const cos = tpl ? null : coachosSession(modele);
  const mineByKey = new Map(exercises.filter((x) => x.starterKey).map((x) => [x.starterKey!, { id: x.id, name: x.name }]));
  const base: LibraryWorkout | undefined = tpl?.workout
    ?? (cos ? { ...cos.workout, intervals: linkCatalogExercises(cos.workout.intervals as Block[], mineByKey) as LibraryWorkout['intervals'] } : undefined);
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : addDays(todayIn(ctx.workspace.timeZone), 1);
  // D-213 : jours « Pas de grosse séance » des membres, pour prévenir le coach sur la date choisie.
  const flagged = await dayFlagsOf(actor.userId, wid, team.members.map((m) => m.id), addDays(day, -60), addDays(day, 120));
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={`/coach/${wid}/group-sessions`} variant="ghost" size="sm" icon="chevronLeft">Séances de groupe</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach">Groupe · {team.name}</Eyebrow>
        <Heading level={1} size={1}>Séance pour le groupe</Heading>
        <Text muted>{base ? `À partir de « ${base.title} »${cos ? ' (séance CoachOS)' : ''}. ` : ''}Un brouillon par élève : tu pourras adapter chaque séance avant de publier.</Text>
      </Stack>
      {team.members.length ? (
        <GroupSessionForm key={tpl?.id ?? cos?.id ?? 'vide'} templates={library.map(templateOption)} ai={await aiEnabled(actor.userId, wid)} modules={ctx.modules} exercises={exercises.map(toExerciseOption)} wid={wid} teamId={tid} teamName={team.name}
          members={team.members.map((m) => ({ id: m.id, name: m.name, state: m.state }))} date={day} initial={base} flagged={flagged} />
      ) : <EmptyState icon="users" title="Aucun élève suivi dans ce groupe" action={<LinkButton href={`/coach/${wid}/athletes?team=${tid}`} variant="primary">Ajouter des élèves</LinkButton>} />}
    </Stack>
  );
}
