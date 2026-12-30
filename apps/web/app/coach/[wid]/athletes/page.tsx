import Link from 'next/link';
import { notFound } from 'next/navigation';
import { attentionOf, INVITE_LABEL, addDays, daysUntil, formatShortDate, formatWeekday, LEVEL_LABELS, LEVELS, SPORT_LABELS, SPORTS, weekNeedsLook, type Attention, type Level } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { portfolio, type RosterEntry } from '@/server/repo/portfolio';
import { relances } from '@/server/repo/relances';
import { archivedAthletes } from '@/server/repo/coach';
import { RestoreAthlete } from '@/views/coach/athlete/archive-athlete';
import { readJoinLink, recentJoins } from '@/server/commands/join-links';
import { pageOrigin } from '@/server/page-origin';
import { countMyPushDevices } from '@/server/commands/push';
import { JoinLinkCard } from '@/views/coach/roster/join-link';
import {
  Avatar, Badge, Banner, Cluster, Disclosure, EmptyState, Eyebrow, Heading, IconLinkButton, LinkButton, Meter, SegmentedLinks, Stack, Text, type Tone,
} from '@/design';
import { cx } from '@/design/cx';
import { ActionButton } from '@/views/coach/action-button';
import { CreateTeamForm, TeamTools } from '@/views/coach/roster/team-tools';
import { WeekDotsLine } from '@/views/week-dots';
import { BulkBar, BulkProvider, SelectAll, SelectBox } from '@/views/coach/roster/bulk';
import { RosterFilters } from '@/views/coach/roster/roster-filters';
import { RosterMenus } from '@/views/coach/roster/roster-menus';
import s from '@/views/coach/roster/roster.module.css';

export const metadata = { title: 'Élèves' };

type Search = { notice?: string; retire?: string; by?: string; q?: string; sport?: string; status?: string; team?: string; level?: string; goal?: string; vue?: string };
const BY = [
  { k: 'urgency', label: 'Urgence' },
  { k: 'team', label: 'Groupe' },
  { k: 'level', label: 'Niveau' },
  { k: 'none', label: 'Liste' },
] as const;

const LEVEL_TONE: Record<Attention, Tone> = { Urgent: 'danger', 'À suivre': 'neutral', 'À jour': 'neutral' };
/** Ce que veut dire chaque groupe, écrit à côté de son titre. */
const LEVEL_HINT: Partial<Record<Attention, string>> = { Urgent: 'en retard, séance manquée ou très dure, silence' };
const TAGS = 2;

const levelOf = (a: RosterEntry): { level: Level | null; confirmed: boolean } => {
  const c = a.sport ? a.levels.find((l) => l.sport === a.sport) : a.levels[0];
  if (c) return { level: c.level, confirmed: true };
  return { level: a.declaredLevel, confirmed: false };
};

/**
 * Lot G, refonte Chrono (D-150) : groupes et élèves, regroupés par urgence, groupe ou niveau, avec recherche et filtres
 * (CE-G-03, CE-G-04). Décision 2026-12-30-dossier-et-eleves : une ligne par élève, en colonnes sur ordinateur (semaine,
 * régularité, objectif, prochaine séance) ; le détail est dans son dossier, un toucher plus loin.
 */
export default async function Roster({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<Search> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const owner = ctx.role === 'owner';
  const [{ roster, teams, today }, rl, retired, joinLink, joins, pushDevices] = await Promise.all([
    portfolio(actor.userId, wid, ctx.workspace.timeZone), relances(actor.userId, wid), owner ? archivedAthletes(actor.userId, wid) : [],
    owner ? readJoinLink(actor.userId, wid, await pageOrigin()) : null, recentJoins(actor.userId, wid, 14),
    owner ? countMyPushDevices(actor.userId, wid) : 0,
  ]);
  // D-217 : élèves arrivés par le lien depuis deux semaines, signalés dans la liste.
  const joinedByLink = new Set(joins.map((j) => j.athleteId));
  // Bilan produit : élève retiré à l’instant (?retire=…), pour « Annuler ».
  const justRetired = sp.retire ? retired.find((r) => r.id === sp.retire) : undefined;
  // D-104 : statut d’adhésion et relance de chaque élève suivi (D-103).
  const adherence = new Map(rl.map((r) => [r.athleteId, r]));
  const base = `/coach/${wid}`;
  const by = BY.some((b) => b.k === sp.by) ? (sp.by as (typeof BY)[number]['k']) : 'urgency';
  const href = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `${base}/athletes${q.size ? `?${q}` : ''}`;
  };
  const here = href({});

  const q = (sp.q ?? '').trim().toLocaleLowerCase('fr');
  // Décision 2026-12-30-dossier-et-eleves : « Urgent » se mérite, avec les mêmes mots que sur l’Accueil.
  const attention = new Map(roster.map((a) => [a.id, attentionOf(a.todo, adherence.get(a.id) ?? null, a.heavyReviews, today)]));
  const levelNow = (a: RosterEntry) => attention.get(a.id)!.level;
  const list = roster.filter((a) =>
    (!q || a.name.toLocaleLowerCase('fr').includes(q)) &&
    (!sp.sport || (a.sport ?? a.sessionSport) === sp.sport) &&
    (!sp.team || a.teams.some((t) => t.id === sp.team)) &&
    (!sp.level || levelOf(a).level === sp.level) &&
    (!sp.goal || (sp.goal === 'none' ? !a.nextGoal : sp.goal === 'soon'
      ? Boolean(a.nextGoal?.targetDate && a.nextGoal.targetDate <= addDays(today, 56)) : Boolean(a.nextGoal))) &&
    (!sp.status || (sp.status === 'invited' ? a.state === 'invited' : sp.status === 'active' ? a.state === 'active'
      : sp.status === 'irregular' ? a.regularity.pct !== null && a.regularity.due >= 2 && a.regularity.pct < 50
      : sp.status === 'regarder' ? a.state === 'active' && weekNeedsLook(a.week) : levelNow(a) !== 'À jour')),
  );
  const filtered = Boolean(sp.sport || sp.level || sp.status || sp.goal);
  const searched = Boolean(q);
  const activeTeams = teams.filter((t) => !t.archived);

  // Regroupement : un élève dans deux groupes apparaît dans les deux.
  let groups: { key: string; title: string; hint?: string; items: RosterEntry[] }[];
  if (by === 'team') {
    groups = [
      ...activeTeams.map((t) => ({ key: t.id, title: t.name, items: list.filter((a) => a.teams.some((m) => m.id === t.id)) })),
      { key: 'none', title: 'Sans groupe', items: list.filter((a) => !a.teams.length) },
    ];
  } else if (by === 'level') {
    groups = [
      ...LEVELS.map((l) => ({ key: l, title: LEVEL_LABELS[l].label, items: list.filter((a) => levelOf(a).level === l) })),
      { key: 'unknown', title: 'Niveau inconnu', hint: 'profil sportif pas encore rempli', items: list.filter((a) => !levelOf(a).level) },
    ];
  } else if (by === 'urgency') {
    const sorted = [...list].sort((a, b) => b.urgency - a.urgency || a.name.localeCompare(b.name, 'fr'));
    groups = (['Urgent', 'À suivre', 'À jour'] as const).map((u) => ({ key: u, title: u, hint: LEVEL_HINT[u], items: sorted.filter((a) => levelNow(a) === u) }));
  } else {
    groups = [{ key: 'all', title: 'Tous les élèves', items: list }];
  }

  return (
    <BulkProvider>
    <Stack gap={8}>
      {justRetired ? (
        <Banner tone="success" title={`${justRetired.name} retiré·e de ta liste`} action={<RestoreAthlete wid={wid} aid={justRetired.id} label="Annuler" />}>
          Ses séances et retours sont gardés. Tu peux le rétablir plus tard, en bas de cette page.
        </Banner>
      ) : null}
      {sp.notice === 'erased' ? <Banner tone="success" title="Dossier effacé" /> : sp.notice === 'erased-account' ? <Banner tone="success" title="Dossier effacé">Et compte supprimé : il n’était lié à aucun autre espace.</Banner> : null}
      <div className={s.head}>
        <Stack gap={1}>
          <Heading level={1} size={1}>Élèves</Heading>
          <Text muted>{roster.length} élève{roster.length > 1 ? 's' : ''} · {activeTeams.length} groupe{activeTeams.length > 1 ? 's' : ''}</Text>
        </Stack>
        <RosterMenus base={base} owner={owner} many={list.length > 1} />
      </div>

      {/* L’essentiel d’abord : le lien tient sur une ligne, ses options dans « ⋯ » ; la liste vient tout de suite. */}
      {owner ? <JoinLinkCard wid={wid} link={joinLink} coachFirstName={actor.displayName.split(' ')[0] ?? actor.displayName} pushDevices={pushDevices} compact /> : null}

      <Stack as="section" gap={4} aria-labelledby="list-title">
        <Heading level={2} size={4} id="list-title" className={sp.team ? undefined : 'ds-visually-hidden'}>{sp.team ? `Groupe « ${teams.find((t) => t.id === sp.team)?.name ?? ''} »` : 'Tous les élèves'}</Heading>
        <div className={s.toolbar}>
          <div data-tour="roster-group"><SegmentedLinks label="Regrouper par" items={BY.map((b) => ({ href: href({ by: b.k }), label: b.label, current: by === b.k }))} /></div>
          {/* Audit d’usage (T1) : jusqu’à six élèves, la liste se lit d’un coup d’œil ; recherche et filtres n’arrivent qu’après. */}
          {roster.length > 6 || filtered || searched ? <form method="get" action={`${base}/athletes`}>
            <input type="hidden" name="by" value={by} />
            {sp.team ? <input type="hidden" name="team" value={sp.team} /> : null}
            <RosterFilters q={sp.q} sport={sp.sport} level={sp.level} status={sp.status} goal={sp.goal} />
            {filtered || searched ? <Cluster gap={2} className={s.found}><Text as="span" size="sm" muted>{list.length} élève{list.length > 1 ? 's' : ''} sur {roster.length}</Text><LinkButton href={href({ q: '', sport: '', level: '', status: '', goal: '' })} size="sm" variant="ghost" icon="close">Effacer</LinkButton></Cluster> : null}
          </form> : null}
        </div>

        {list.length ? (
          <div className={s.columns}>
            <span>{list.length > 1 ? <SelectAll ids={list.map((a) => a.id)} /> : null}</span>
            <span aria-hidden="true">Semaine</span><span aria-hidden="true">Régularité</span><span aria-hidden="true">Objectif</span><span aria-hidden="true">Prochaine</span><span />
          </div>
        ) : null}
        {list.length ? groups.filter((g) => g.items.length).map((g) => (
          <Stack as="section" key={g.key} gap={2} aria-label={groups.length > 1 ? g.title : undefined}>
            {groups.length > 1 ? <Eyebrow as="h3" tone={g.key === 'Urgent' ? 'signal' : undefined}>{g.title} · {g.items.length}{g.hint ? <span className="ds-hide-narrow"> · {g.hint}</span> : null}</Eyebrow> : null}
            <ul className={s.list} data-tour="roster-list">
              {g.items.map((a) => {
                const lv = levelOf(a);
                const at = attention.get(a.id)!;
                const r = adherence.get(a.id);
                const flagged = r && ['silent', 'at_risk', 'watch'].includes(r.status) ? r : null;
                const sport = a.sport ?? a.sessionSport;
                return (
                  <li key={`${g.key}-${a.id}`} className={cx(s.row, flagged && s.flagged)}>
                    <SelectBox id={a.id} name={a.name} />
                    <Avatar name={a.name} size={40} />
                    <div className={s.who}>
                      <span className={s.nameLine}>
                        <Link className={s.rowName} href={`${base}/athletes/${a.id}?from=${encodeURIComponent(here)}`}>{a.name}</Link>
                        <span className={s.tags}>
                          {a.state === 'invited' ? <Badge>{INVITE_LABEL[a.invite ?? 'none']}</Badge> : null}
                          {joinedByLink.has(a.id) ? <Badge tone="info">Arrivé·e par ton lien</Badge> : null}
                          {by !== 'urgency' && at.level === 'Urgent' ? <Badge tone={LEVEL_TONE[at.level]} dot>{at.level}</Badge> : null}
                          {at.tags.slice(0, TAGS).map((x, i) => <Badge key={x} tone={i === 0 && at.level === 'Urgent' ? 'signal' : 'neutral'}>{x}</Badge>)}
                          {at.tags.length > TAGS ? <span title={at.tags.slice(TAGS).join(', ')}>+{at.tags.length - TAGS}</span> : null}
                        </span>
                      </span>
                      <span className={s.meta}>
                        <span title={!a.sport && sport ? 'D’après ses séances' : undefined}>{sport ? SPORT_LABELS[sport] : 'Sport non renseigné'}</span>
                        {lv.level ? ` · ${LEVEL_LABELS[lv.level].label}${lv.confirmed ? '' : ' (déclaré)'}` : ''}
                        {a.teams.length ? ` · ${a.teams.map((t) => t.name).join(', ')}` : ''}
                      </span>
                      {/* D-103 : pourquoi cet élève décroche ; « Relancer » ouvre son dossier avec le message prêt à relire. */}
                      {flagged ? <span className={s.why}><span className={s.reason}>{flagged.reason}</span>{flagged.waitingSince ? <span className={s.asked}>relancé</span> : flagged.relance && flagged.relance !== 'bravo' ? <Link href={`${base}/athletes/${a.id}?relancer=1&from=${encodeURIComponent(here)}#todo`}>Relancer</Link> : null}</span> : null}
                    </div>
                    {/* Sa semaine en sept pastilles, visible aussi sur téléphone : qui a fait, qui décroche, sans ouvrir de dossier. */}
                    <span className={s.week}>{a.state === 'active' ? <WeekDotsLine week={a.week} today={today} dotsOnly /> : null}</span>
                    {/* Régularité des 4 dernières semaines (D-043) : jauge et chiffre, jamais la couleur seule. */}
                    <span className={cx(s.reg, a.regularity.pct !== null && a.regularity.pct < 50 && s.regLow)}
                      title={a.regularity.pct === null ? undefined : `${a.regularity.done} faite${a.regularity.done > 1 ? 's' : ''} sur ${a.regularity.due} en 4 semaines${a.regularity.avgRpe !== null ? `, effort moyen ${String(a.regularity.avgRpe).replace('.', ',')}/10` : ''}`}>
                      <span className="ds-visually-hidden">Régularité </span>
                      {a.regularity.pct === null ? '–' : <><Meter value={a.regularity.pct} tone={a.regularity.pct < 50 ? 'signal' : 'coach'} /><strong>{a.regularity.pct} %</strong></>}
                    </span>
                    <span className={s.goal} title={a.nextGoal?.targetDate ? `${a.nextGoal.title} · ${formatShortDate(a.nextGoal.targetDate)}` : undefined}>
                      <span className="ds-visually-hidden">Objectif </span>
                      {a.nextGoal ? <><span>{a.nextGoal.title}</span>{a.nextGoal.targetDate ? <strong>J-{daysUntil(today, a.nextGoal.targetDate)}</strong> : null}</> : '–'}
                    </span>
                    <span className={cx(s.next, !a.nextWorkout && s.nothing)}><span className="ds-visually-hidden">Prochaine séance </span>{a.nextWorkout ? `${formatWeekday(a.nextWorkout)} ${formatShortDate(a.nextWorkout)}` : 'Aucune'}</span>
                    {/* L’icône seule (nom lu par le lecteur d’écran) : la ligne garde sa hauteur. */}
                    <IconLinkButton href={`${base}/calendar?athlete=${a.id}`} size="sm" icon="calendar" label="Séances" />
                  </li>
                );
              })}
            </ul>
          </Stack>
        )) : (
          <EmptyState icon="users" title={filtered || searched ? 'Aucun élève ne correspond' : 'Aucun élève pour l’instant'}
            action={!filtered && !searched && owner ? <LinkButton href={`${base}/athletes/new`} variant="primary" icon="plus">Ajouter un élève</LinkButton> : null}>
            {filtered || searched ? 'Change ou efface la recherche et les filtres.' : owner ? 'Envoie ton lien d’invitation (en haut de cette page) : tes élèves s’inscrivent eux-mêmes. Ou ajoute un élève toi-même.' : 'Le propriétaire de l’espace ajoute les élèves.'}
          </EmptyState>
        )}
        <BulkBar wid={wid} canGroup={owner} teams={activeTeams.map((t) => ({ id: t.id, name: t.name }))}
          people={list.map((a) => ({ id: a.id, name: a.name, first: a.name.split(' ')[0] ?? a.name, active: a.state === 'active' }))} />
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="teams-title" data-tour="teams">
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="teams-title">Groupes</Heading>
          {sp.team ? <Link href={href({ team: '' })}>Voir tous les élèves</Link> : null}
        </Cluster>
        {activeTeams.length ? (
          <ul className={s.teamRows} aria-label="Groupes">
            {activeTeams.map((t, i) => (
              <li key={t.id} className={cx(s.teamRow, sp.team === t.id && s.teamRowOn)}>
                <div className={s.teamRowText}>
                  <Link className={s.teamName} href={href({ team: sp.team === t.id ? '' : t.id, by: by === 'team' ? 'none' : by })} aria-current={sp.team === t.id ? 'true' : undefined}>{t.name}</Link>
                  <span className={s.teamRowFacts}>
                    {t.members} élève{t.members > 1 ? 's' : ''}
                    {t.openReviews ? <> · <span className={s.attn}>{t.openReviews} retour{t.openReviews > 1 ? 's' : ''} à traiter</span></> : null}
                    {t.withoutUpcoming ? <> · <span className={s.attn}>{t.withoutUpcoming} sans séance sur 7 jours</span></> : null}
                    {t.regularity !== null ? <> · <span className={t.regularity < 50 ? s.attn : undefined}>régularité {t.regularity} %</span></> : null}
                  </span>
                </div>
                <Cluster gap={2}>
                  {owner ? <LinkButton href={`${base}/athletes/import?groupe=${encodeURIComponent(t.name)}`} size="sm" icon="users">Ajouter des élèves</LinkButton> : null}
                  {t.members ? <LinkButton href={`${base}/groups/${t.id}/sessions/new`} size="sm" icon="plus">Séance de groupe</LinkButton> : null}
                  {owner ? <TeamTools wid={wid} id={t.id} name={t.name} prevSortOrder={i > 0 ? activeTeams[i - 1]!.sortOrder : null} /> : null}
                </Cluster>
              </li>
            ))}
          </ul>
        ) : <Text muted>Une séance pour tout un groupe, en une fois. Un élève peut être dans plusieurs groupes.</Text>}
        {owner ? <CreateTeamForm wid={wid} /> : null}
        {owner && teams.some((t) => t.archived) ? (
          <Disclosure summary="Groupes archivés">
            <Stack as="ul" gap={2}>
              {teams.filter((t) => t.archived).map((t) => (
                <li key={t.id}><Cluster gap={2}><Text>{t.name}</Text><ActionButton method="PATCH" url={`/api/v1/workspaces/${wid}/teams/${t.id}`} body={{ archived: false }}>Désarchiver</ActionButton></Cluster></li>
              ))}
            </Stack>
          </Disclosure>
        ) : null}
        {retired.length ? (
          <Disclosure summary={`Élèves retirés (${retired.length})`}>
            <ul className={s.retired} aria-label="Élèves retirés">
              {retired.map((r) => <li key={r.id}><span>{r.name}</span><RestoreAthlete wid={wid} aid={r.id} label="Rétablir" variant="ghost" /></li>)}
            </ul>
          </Disclosure>
        ) : null}
      </Stack>
    </Stack>
    </BulkProvider>
  );
}
