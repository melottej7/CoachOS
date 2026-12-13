import { notFound } from 'next/navigation';
import { requireActor } from '@/server/auth/session';
import { addDays, isLocalDate, todayIn, weekStart } from '@coachos/domain';
import { plannedDates } from '@/server/commands/programs';
import { coachContext } from '@/server/repo/context';
import { listAssignedAthletes } from '@/server/repo/coach';
import { listLibrary } from '@/server/repo/library';
import { Cluster, Heading, LinkButton, SegmentedLinks, Stack, Text } from '@/design';
import { LibraryImport, ProgramImport } from '@/views/coach/library/import';
import { aiEnabled } from '@/server/ai/settings';

export const metadata = { title: 'Importer' };

/**
 * D-079 (CE-B-06, CE-B-07) : la base du coach entre dans sa bibliothèque, après aperçu ligne par ligne.
 * D-234 : un programme peut aller droit chez un élève (`eleve`, `semaine`), en brouillons.
 * D-085 : un ancien programme entier devient un programme type (semaines), après aperçu semaine par semaine. Refonte Chrono (D-154).
 */
export default async function ImportLibraryPage({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ mode?: string; eleve?: string; semaine?: string }> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const program = sp.mode === 'programme';
  const actor = await requireActor();
  if (!(await coachContext(actor.userId, wid))) notFound();
  const existing = program ? [] : (await listLibrary(actor.userId, wid)).map((i) => i.workout.title.toLowerCase());
  const base = `/coach/${wid}/library/import`;
  // D-234 : élèves suivis par ce coach seulement ; un identifiant inconnu retombe sur la bibliothèque.
  const roster = program ? (await listAssignedAthletes(actor.userId, wid)).filter((a) => a.state !== 'archived') : [];
  const chosen = roster.find((a) => a.id === sp.eleve) ?? null;
  const today = chosen ? todayIn(chosen.timeZone) : null;
  const monday = today ? weekStart(sp.semaine && isLocalDate(sp.semaine) ? sp.semaine : today) : null;
  const from = today && monday ? (monday < weekStart(today) ? monday : weekStart(today)) : null;
  const target = chosen && today && monday && from ? {
    id: chosen.id, name: chosen.displayName, today, monday,
    planned: await plannedDates(actor.userId, wid, chosen.id, from, addDays(from, 7 * 40)),
  } : null;
  const first = chosen ? (chosen.displayName.split(' ')[0] ?? chosen.displayName) : null;
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Stack gap={2}>
        <Cluster>{chosen
          ? <LinkButton href={`/coach/${wid}/calendar?athlete=${chosen.id}${monday ? `&week=${monday}` : ''}`} variant="ghost" size="sm" icon="chevronLeft">Semaine de {first}</LinkButton>
          : <LinkButton href={`/coach/${wid}/library`} variant="ghost" size="sm" icon="chevronLeft">Séances types</LinkButton>}</Cluster>
        <Heading level={1} size={1}>{program ? (first ? `Importer un programme pour ${first}` : 'Importer un programme') : 'Importer mes séances'}</Heading>
        <Text muted>{program
          ? (first
            ? `Choisis tes fichiers, ou colle le texte. Tu vérifies chaque séance, puis elles vont dans le calendrier de ${first}, en brouillons : rien n’est visible avant que tu publies.`
            : 'Choisis tes fichiers, ou colle le texte. Tu vérifies chaque séance, puis tu envoies le programme chez un élève (en brouillons) ou dans ta bibliothèque.')
          : 'Reprends ta base existante : un fichier Excel, CSV ou Word, des cellules copiées d’un tableur, ou une séance par ligne « Titre : séance ». Tu vois chaque séance avant d’importer ; rien n’est écrasé.'}</Text>
      </Stack>
      {chosen ? null : <SegmentedLinks label="Que veux-tu importer ?" items={[
        { href: base, label: 'Des séances', current: !program },
        { href: `${base}?mode=programme`, label: 'Un programme entier', current: program },
      ]} />}
      {program ? <ProgramImport wid={wid} ai={await aiEnabled(actor.userId, wid)} athletes={roster.map((a) => ({ id: a.id, name: a.displayName, joined: a.state === 'active' }))} target={target} /> : <LibraryImport wid={wid} existing={existing} />}
    </Stack>
  );
}
