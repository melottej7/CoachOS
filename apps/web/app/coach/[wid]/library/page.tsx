import { notFound } from 'next/navigation';
import { describeBlock, fouleeOutdated, SPORT_LABELS } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { isFounder } from '@/server/founder';
import { coachContext } from '@/server/repo/context';
import { fouleeMeta, listBlockTemplates, listLibrary, listWeekTemplates } from '@/server/repo/library';
import { listAssignedAthletes, teamsWithMembers } from '@/server/repo/coach';
import Link from 'next/link';
import { Banner, Cluster, Heading, LinkButton, Stack, Text } from '@/design';
import { ActionButton } from '@/views/coach/action-button';
import { FouleeButton, LibraryBrowser } from '@/views/coach/library/library-browser';
import { CoachosCatalog } from '@/views/coach/library/coachos-catalog';
import { CoachosPrograms } from '@/views/coach/library/coachos-programs';
import { DrillCatalog } from '@/views/coach/library/drill-catalog';
import { Shelves } from '@/components/shelves';
import { coachosCountFor, coachosProgramsFor, DRILL_SPORTS, DRILLS } from '@coachos/domain';
import { WeekTemplateList } from '@/views/coach/library/week-templates';
import s from '@/views/coach/library/library.module.css';

export const metadata = { title: 'Séances types' };

/** CE-B-01, refonte Chrono (D-154) : séances types, semaines types et blocs du coach, à réutiliser pour tous ses élèves. */
export default async function Library({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ pour?: string }> }) {
  const { wid } = await params;
  const { pour } = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const [items, roster, teams, weeks, myBlocks] = await Promise.all([
    listLibrary(actor.userId, wid),
    listAssignedAthletes(actor.userId, wid),
    teamsWithMembers(actor.userId, wid),
    listWeekTemplates(actor.userId, wid),
    listBlockTemplates(actor.userId, wid),
  ]);
  const forAthlete = pour ? roster.find((a) => a.id === pour) ?? null : null;
  const athletes = roster.map((a) => ({ id: a.id, name: a.displayName, timeZone: a.timeZone, joined: a.state === 'active' }));
  // D-093 : fractions courtes Foulée encore en Z7 (import antérieur, non modifiées par le coach).
  const foulee = items.filter((i) => i.meta?.source === 'foulee');
  // D-214 : séances CoachOS déjà copiées par le coach (une seule copie active par séance).
  const copies = Object.fromEntries(items.flatMap((i) => (i.meta?.source === 'coachos' && i.mine ? [[i.meta.session, i.id]] : [])));
  // Décision 2026-12-08-programmes-coachos : programmes CoachOS déjà copiés dans les semaines types.
  const programCopies = Object.fromEntries(weeks.flatMap((w) => (w.program ? [[w.program, { id: w.id, offsets: w.days.map((d) => d.offset) }]] : [])));
  const programs = coachosProgramsFor(ctx.modules).length;
  const outdated = fouleeOutdated(foulee.map((i) => ({ title: i.workout.title, intervals: i.workout.intervals })));
  return (
    <Stack gap={5}>
      {/* Audit UX du 13 décembre : venu du dossier d’un élève, son nom reste en tête jusqu’au choix du plan. */}
      {forAthlete ? (
        <Banner tone="coach" title={`Programme pour ${forAthlete.displayName.split(' ')[0]}`}>
          Il arrive en brouillons, rien n’est publié sans toi. <Link href={`/coach/${wid}/athletes/${forAthlete.id}`}>Son dossier</Link>
        </Banner>
      ) : null}
      <Cluster between gap={3} align="end">
        <Heading level={1} size={1}>Séances types</Heading>
        <Cluster gap={2}>
          {/* Audit d’usage (T6) : la bibliothèque Foulée est une source du fondateur, pas un geste pour un coach. */}
          {isFounder(actor) && ctx.modules.endurance && (foulee.length < 324 || outdated) ? <FouleeButton wid={wid} outdated={outdated} /> : null}
          <LinkButton href={`/coach/${wid}/library/import`} icon="upload" aria-label="Importer"><span className="ds-hide-narrow">Importer</span></LinkButton>
          <LinkButton href={`/coach/${wid}/library/new`} variant="primary" icon="plus">Nouvelle séance</LinkButton>
        </Cluster>
      </Cluster>

      <Shelves initial={pour ? (programs ? 'programmes-coachos' : 'semaines') : 'seances'} tabs={[
        { id: 'seances', label: 'Mes séances', count: items.length, panel: (
          <Stack as="section" gap={3} aria-label="Séances">
            <LibraryBrowser wid={wid} athletes={athletes} preselect={pour} teams={teams}
              items={items.map((i) => ({ id: i.id, revision: i.revision, category: i.category, workout: i.workout, meta: fouleeMeta(i.meta), favorite: i.favorite, level: i.level, coachos: i.meta?.source === 'coachos', mine: i.mine }))} />
          </Stack>
        ) },
        { id: 'coachos', label: 'Séances CoachOS', count: coachosCountFor(ctx.modules), tour: 'library-coachos', panel: (
          <section aria-labelledby="coachos-title"><CoachosCatalog wid={wid} athletes={athletes} copies={copies} modules={ctx.modules} /></section>
        ) },
        ...(programs ? [{ id: 'programmes-coachos', label: 'Programmes CoachOS', count: programs, panel: (
          <section aria-labelledby="coachos-programs-title"><CoachosPrograms wid={wid} athletes={athletes} copies={programCopies} modules={ctx.modules} preselect={pour} /></section>
        ) }] : []),
        { id: 'semaines', label: 'Semaines types', count: weeks.length, panel: (
          <Stack as="section" gap={3} aria-labelledby="weeks-title">
            <Heading level={2} size={3} id="weeks-title" className="ds-visually-hidden">Semaines types</Heading>
            <WeekTemplateList wid={wid} athletes={athletes} preselect={pour} items={weeks.map((w) => ({ id: w.id, revision: w.revision, title: w.title, days: w.days, weeks: w.weeks, notes: w.notes }))} />
          </Stack>
        ) },
        ...(ctx.modules.endurance ? [{ id: 'educatifs', label: 'Éducatifs', count: DRILLS.length, panel: (
          <section aria-labelledby="educatifs-title"><DrillCatalog sports={DRILL_SPORTS} /></section>
        ) }] : []),
        { id: 'blocs', label: 'Mes blocs', count: myBlocks.length, panel: (
          <Stack as="section" gap={3} aria-labelledby="blocs-title">
            <Heading level={2} size={3} id="blocs-title" className="ds-visually-hidden">Mes blocs</Heading>
            {myBlocks.length ? (
              <ul className={s.list}>
                {myBlocks.map((b) => (
                  <li key={b.id} className={s.row}>
                    <div className={s.rowMain}>
                      <Text strong>{b.title}</Text>
                      <Text size="sm" muted>{b.sport ? SPORT_LABELS[b.sport] : 'Tous les sports'} · {b.blocks.map((x) => describeBlock(x, b.sport ?? 'running')).join(' + ')}</Text>
                    </div>
                    <Cluster gap={2}>
                      <ActionButton method="DELETE" url={`/api/v1/workspaces/${wid}/block-templates/${b.id}`} icon="trash" label={`Retirer le bloc « ${b.title} »`}
                        confirm={`Retirer le bloc « ${b.title} » ? Les séances qui l’ont utilisé ne changent pas.`}>Retirer</ActionButton>
                    </Cluster>
                  </li>
                ))}
              </ul>
            ) : <Text muted>Aucun bloc pour l’instant. Dans une séance, « Ajouter des blocs à ma bibliothèque » en garde un.</Text>}
          </Stack>
        ) },
      ]} />
    </Stack>
  );
}
