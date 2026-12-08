import Link from 'next/link';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { addDays, formatLongDate, isLocalDate, SPORT_LABELS, todayIn, weekStart, type WeekPrepState } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { weekPrep, type WeekPrepRow } from '@/server/commands/week-prep';
import { Avatar, Badge, Cluster, Disclosure, EmptyState, Heading, LinkButton, SegmentedLinks, Stack, Text } from '@/design';
import { CopyWeeks, PublishWeeks } from '@/views/coach/calendar/week-prep-actions';
import s from '@/views/coach/calendar/calendar.module.css';

export const metadata = { title: 'Préparer la semaine' };

type Search = { semaine?: string; team?: string };
const pl = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Décision 2026-12-08-preparer-la-semaine · « Préparer la semaine » pour tout l’effectif (remplace « À préparer » élève
 * par élève) : chaque élève dans un seul état pour la semaine visée. Ceux qui vont bien se traitent en lot (reprendre
 * la semaine d’avant en brouillons, publier ce qui est prêt) ; ceux à regarder s’ouvrent un par un.
 */
export default async function PrepareWeek({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<Search> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const tz = ctx.workspace.timeZone;
  const thisMonday = weekStart(todayIn(tz));
  const monday = sp.semaine && isLocalDate(sp.semaine) ? weekStart(sp.semaine) : addDays(thisMonday, 7);
  const all = await weekPrep(actor.userId, wid, tz, monday);
  const teams = [...new Map(all.flatMap((r) => r.teams).map((t) => [t.id, t])).values()];
  const team = teams.some((t) => t.id === sp.team) ? sp.team! : null;
  const rows = team ? all.filter((r) => r.teams.some((t) => t.id === team)) : all;
  const base = `/coach/${wid}`;
  const here = (p: { semaine?: string; team?: string | null }) => {
    const q = new URLSearchParams();
    const w = p.semaine ?? monday; if (w !== addDays(thisMonday, 7)) q.set('semaine', w);
    const t = p.team === undefined ? team : p.team; if (t) q.set('team', t);
    const qs = q.toString();
    return `${base}/to-plan${qs ? `?${qs}` : ''}`;
  };
  const by = (st: WeekPrepState) => rows.filter((r) => r.state === st);
  const look = by('look'), empty = by('empty'), draft = by('draft'), ready = by('ready');
  const weekHref = (r: WeekPrepRow) => `${base}/calendar?athlete=${r.athleteId}&week=${monday}`;
  const meta = (r: WeekPrepRow, extra: string) => [r.sport ? SPORT_LABELS[r.sport] : null, r.invited ? 'invité' : null, r.teams.map((t) => t.name).join(', ') || null, extra].filter(Boolean).join(' · ');
  const planned = (r: WeekPrepRow) => !r.sessions && !r.drafts.length ? 'rien de prévu' : `${pl(r.sessions, 'séance prévue', 'séances prévues')}${r.drafts.length ? `, ${pl(r.drafts.length, 'brouillon', 'brouillons')}` : ''}`;
  const row = (r: WeekPrepRow, extra: string, action: ReactNode) => (
    <li key={r.athleteId}>
      <Avatar name={r.name} size={40} />
      <span className={s.rowText}>
        <Link className={s.rowTitle} href={`${base}/athletes/${r.athleteId}`}>{r.name}</Link>
        <span className={s.rowMeta}>{meta(r, extra)}</span>
      </span>
      {action}
    </li>
  );
  const parts = [
    draft.length ? `${pl(draft.length, 'prête', 'prêtes')} à publier` : null,
    empty.length ? `${empty.length} à préparer` : null,
    look.length ? `${look.length} à regarder` : null,
    ready.length ? `${pl(ready.length, 'publiée', 'publiées')}` : null,
  ].filter(Boolean);
  const copyIds = empty.filter((r) => r.previous > 0).map((r) => r.athleteId);

  return (
    <Stack gap={8}>
      <Stack gap={3}>
        <Stack gap={1}>
          <Heading level={1} size={1}>Préparer la semaine</Heading>
          <p className={s.prepSum} data-testid="prep-resume"><strong>Semaine du {formatLongDate(monday).toLowerCase()}</strong>{parts.length ? ` : ${parts.join(' · ')}` : ' : aucun élève'}</p>
        </Stack>
        <SegmentedLinks label="Quelle semaine ?" items={[
          { href: here({ semaine: thisMonday }), label: 'Cette semaine', current: monday === thisMonday },
          { href: here({ semaine: addDays(thisMonday, 7) }), label: 'La suivante', current: monday === addDays(thisMonday, 7) },
          { href: here({ semaine: addDays(thisMonday, 14) }), label: 'Dans 2 semaines', current: monday === addDays(thisMonday, 14) },
        ]} />
        {teams.length ? <SegmentedLinks label="Quel groupe ?" items={[{ href: here({ team: null }), label: 'Tous', current: !team }, ...teams.map((t) => ({ href: here({ team: t.id }), label: t.name, current: team === t.id }))]} /> : null}
      </Stack>

      {look.length ? (
        <Stack as="section" gap={3} aria-labelledby="prep-look">
          <Cluster gap={2}><Heading level={2} size={4} id="prep-look">À regarder d’abord</Heading><Badge tone="signal">{pl(look.length, 'élève', 'élèves')}</Badge></Cluster>
          <Text size="sm" muted>Leur semaine en cours demande ton œil : ouvre-les un par un avant de publier la suite.</Text>
          <ul className={s.rows}>
            {look.map((r) => row(r, `cette semaine : ${r.lookText ?? 'à regarder'} · semaine visée : ${planned(r)}`, <LinkButton href={weekHref(r)} size="sm" variant="primary">Ouvrir sa semaine</LinkButton>))}
          </ul>
        </Stack>
      ) : null}

      <Stack as="section" gap={3} aria-labelledby="prep-empty">
        <Cluster gap={2}><Heading level={2} size={4} id="prep-empty">À préparer</Heading>{empty.length ? <Badge tone="warning">{pl(empty.length, 'élève', 'élèves')}</Badge> : null}</Cluster>
        {empty.length ? (
          <>
            <ul className={s.rows}>
              {empty.map((r) => row(r, r.previous ? `semaine d’avant : ${pl(r.previous, 'séance', 'séances')} à reprendre` : 'rien la semaine d’avant',
                <Cluster gap={2}>
                  <LinkButton href={`${base}/library?pour=${r.athleteId}`} size="sm">Depuis la bibliothèque</LinkButton>
                  <LinkButton href={weekHref(r)} size="sm">Écrire</LinkButton>
                </Cluster>))}
            </ul>
            <CopyWeeks wid={wid} to={monday} athleteIds={copyIds} />
          </>
        ) : <EmptyState icon="check" title="Rien à préparer">Chaque élève a déjà des séances cette semaine-là.</EmptyState>}
      </Stack>

      {draft.length ? (
        <Stack as="section" gap={3} aria-labelledby="prep-draft">
          <Cluster gap={2}><Heading level={2} size={4} id="prep-draft">Prêtes à publier</Heading><Badge tone="success">{pl(draft.length, 'élève', 'élèves')}</Badge></Cluster>
          <ul className={s.rows}>
            {draft.map((r) => row(r, planned(r), <LinkButton href={weekHref(r)} size="sm">Relire</LinkButton>))}
          </ul>
        </Stack>
      ) : null}

      {ready.length ? (
        <Disclosure summary={`Déjà publiées (${pl(ready.length, 'élève', 'élèves')})`}>
          <ul className={s.rows}>
            {ready.map((r) => row(r, planned(r), <LinkButton href={weekHref(r)} size="sm">Voir</LinkButton>))}
          </ul>
        </Disclosure>
      ) : null}

      <PublishWeeks wid={wid} items={draft.map((r) => ({ athleteId: r.athleteId, changes: r.drafts }))} />
    </Stack>
  );
}
