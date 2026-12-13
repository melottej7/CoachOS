import { notFound } from 'next/navigation';
import { describeBlock, fouleeOutdated, SPORT_LABELS } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { isFounder } from '@/server/founder';
import { coachContext } from '@/server/repo/context';
import { fouleeMeta, listBlockTemplates, listLibrary, listWeekTemplates } from '@/server/repo/library';
import { portfolio } from '@/server/repo/portfolio';
import Link from 'next/link';
import { Banner, Cluster, Heading, LinkButton, Stack, Text } from '@/design';
import { ActionButton } from '@/views/coach/action-button';
import { FouleeButton, LibraryBrowser, StarterButton } from '@/views/coach/library/library-browser';
import { CoachosCatalog } from '@/views/coach/library/coachos-catalog';
import { CoachosPrograms } from '@/views/coach/library/coachos-programs';
import { DrillCatalog } from '@/views/coach/library/drill-catalog';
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
  const [items, p, weeks, myBlocks] = await Promise.all([
    listLibrary(actor.userId, wid),
    portfolio(actor.userId, wid, ctx.workspace.timeZone),
    listWeekTemplates(actor.userId, wid),
    listBlockTemplates(actor.userId, wid),
  ]);
  const forAthlete = pour ? p.roster.find((a) => a.id === pour) ?? null : null;
  const athletes = p.roster.map((a) => ({ id: a.id, name: a.name, timeZone: a.timeZone, joined: a.state === 'active' }));
  // D-093 : fractions courtes Foulée encore en Z7 (import antérieur, non modifiées par le coach).
  const foulee = items.filter((i) => i.meta?.source === 'foulee');
  // D-214 : séances CoachOS déjà copiées par le coach (une seule copie active par séance).
  const copies = Object.fromEntries(items.flatMap((i) => (i.meta?.source === 'coachos' && i.mine ? [[i.meta.session, i.id]] : [])));
  // Décision 2026-12-08-programmes-coachos : programmes CoachOS déjà copiés dans les semaines types.
  const programCopies = Object.fromEntries(weeks.flatMap((w) => (w.program ? [[w.program, { id: w.id, offsets: w.days.map((d) => d.offset) }]] : [])));
  const programs = coachosProgramsFor(ctx.modules).length;
  const outdated = fouleeOutdated(foulee.map((i) => ({ title: i.workout.title, intervals: i.workout.intervals })));
  return (
    <Stack gap={8}>
      {/* Audit UX du 13 décembre : venu du dossier d’un élève, son nom reste en tête jusqu’au choix du plan. */}
      {forAthlete ? (
        <Banner tone="coach" title={`Programme pour ${forAthlete.name.split(' ')[0]}`}>
          Choisis un programme CoachOS ou une semaine type : il arrive en brouillons chez {forAthlete.name.split(' ')[0]}, rien n’est publié sans toi. <Link href={`/coach/${wid}/athletes/${forAthlete.id}`}>Son dossier</Link>
        </Banner>
      ) : null}
      <Cluster between gap={3} align="end">
        <Stack gap={1}>
          <Heading level={1} size={1}>Séances types</Heading>
          <Text muted className="ds-hide-narrow">Crée une séance une fois, utilise-la pour n’importe quel élève.</Text>
        </Stack>
        <Cluster gap={2}>
          {!items.length ? <StarterButton wid={wid} /> : null}
          {/* Audit d’usage (T6) : la bibliothèque Foulée est une source du fondateur, pas un geste pour un coach. */}
          {isFounder(actor) && ctx.modules.endurance && (foulee.length < 324 || outdated) ? <FouleeButton wid={wid} outdated={outdated} /> : null}
          <LinkButton href={`/coach/${wid}/library/import`} icon="upload"><span className="ds-hide-narrow">Importer</span></LinkButton>
          <LinkButton href={`/coach/${wid}/library/new`} variant="primary" icon="plus">Nouvelle séance</LinkButton>
        </Cluster>
      </Cluster>

      {/* D-205 : trois choses vivent sur cette page ; un sommaire pour sauter à chacune. */}
      <nav aria-label="Sur cette page" className={s.toc}>
        <Cluster gap={2} nowrap>
          <LinkButton size="sm" variant="ghost" href="#seances">Séances types · {items.length}</LinkButton>
          <LinkButton size="sm" variant="ghost" href="#coachos">Séances CoachOS · {coachosCountFor(ctx.modules)}</LinkButton>
          {ctx.modules.endurance ? <LinkButton size="sm" variant="ghost" href="#educatifs">Éducatifs · {DRILLS.length}</LinkButton> : null}
          {programs ? <LinkButton size="sm" variant="ghost" href="#programmes-coachos">Programmes CoachOS · {programs}</LinkButton> : null}
          <LinkButton size="sm" variant="ghost" href="#semaines">Semaines types · {weeks.length}</LinkButton>
          <LinkButton size="sm" variant="ghost" href="#blocs">Mes blocs · {myBlocks.length}</LinkButton>
        </Cluster>
      </nav>

      <Stack as="section" gap={3} aria-label="Séances" id="seances" className={s.anchor}>
        <LibraryBrowser wid={wid} athletes={athletes} preselect={pour}
          teams={p.teams.filter((t) => !t.archived && t.members > 0).map((t) => ({ id: t.id, name: t.name }))}
          items={items.map((i) => ({ id: i.id, revision: i.revision, category: i.category, workout: i.workout, meta: fouleeMeta(i.meta), favorite: i.favorite, level: i.level, coachos: i.meta?.source === 'coachos', mine: i.mine }))} />
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="coachos-title" id="coachos" className={s.anchor}>
        <CoachosCatalog wid={wid} athletes={athletes} copies={copies} modules={ctx.modules} />
      </Stack>

      {ctx.modules.endurance ? (
        <Stack as="section" gap={3} aria-labelledby="educatifs-title" id="educatifs" className={s.anchor}>
          <DrillCatalog sports={DRILL_SPORTS} />
        </Stack>
      ) : null}

      {programs ? (
        <Stack as="section" gap={3} aria-labelledby="coachos-programs-title" id="programmes-coachos" className={s.anchor}>
          <CoachosPrograms wid={wid} athletes={athletes} copies={programCopies} modules={ctx.modules} preselect={pour} />
        </Stack>
      ) : null}

      <Stack as="section" gap={3} aria-labelledby="weeks-title" id="semaines" className={s.anchor}>
        <Stack gap={1}>
          <Heading level={2} size={3} id="weeks-title">Semaines types</Heading>
          <Text size="sm" muted className="ds-hide-narrow">Une semaine ou un programme de plusieurs semaines. « Donner à un élève » l’ajoute dans son calendrier, en brouillons.</Text>
        </Stack>
        <WeekTemplateList wid={wid} athletes={athletes} preselect={pour} items={weeks.map((w) => ({ id: w.id, revision: w.revision, title: w.title, days: w.days, weeks: w.weeks, notes: w.notes }))} />
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="blocs-title" id="blocs" className={s.anchor}>
        <Stack gap={1}>
          <Heading level={2} size={3} id="blocs-title">Mes blocs</Heading>
          <Text size="sm" muted className="ds-hide-narrow">Parties de séance à réutiliser : échauffement type, série type…</Text>
        </Stack>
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
        ) : <Text muted>Aucun bloc pour l’instant.<span className="ds-hide-narrow"> Dans l’éditeur d’une séance, « Ajouter des blocs à ma bibliothèque » enregistre un échauffement ou une série ; « Bloc tout prêt » l’ajoute ensuite à n’importe quelle séance.</span></Text>}
      </Stack>
    </Stack>
  );
}
