import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ADHERENCE_LABELS, INVITE_LABEL, addDays, daysUntil, formatShortDate, formatWeekday, LEVEL_LABELS, LEVELS, READINESS_COACH, readinessAlert, SPORT_LABELS, SPORTS, urgencyLabel, weekNeedsLook, type Level } from '@coachos/domain';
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
  Avatar, Badge, Banner, Button, Cluster, Disclosure, EmptyState, Eyebrow, Heading, Icon, Input, LinkButton, Meter, SegmentedLinks, Select, Stack, Text, type Tone,
} from '@/design';
import { cx } from '@/design/cx';
import { ActionButton } from '@/views/coach/action-button';
import { CreateTeamForm, TeamTools } from '@/views/coach/roster/team-tools';
import { WeekDotsLine } from '@/views/week-dots';
import { BulkBar, BulkProvider, SelectAll, SelectBox } from '@/views/coach/roster/bulk';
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

const URGENCY_TONE: Record<string, Tone> = { Urgent: 'danger', 'À suivre': 'warning', 'À jour': 'neutral' };
const ADHERENCE_TONE: Record<string, Tone> = { silent: 'danger', at_risk: 'warning', watch: 'info' };

const levelOf = (a: RosterEntry): { level: Level | null; confirmed: boolean } => {
  const c = a.sport ? a.levels.find((l) => l.sport === a.sport) : a.levels[0];
  if (c) return { level: c.level, confirmed: true };
  return { level: a.declaredLevel, confirmed: false };
};

/** Régularité des 4 dernières semaines (D-043) : jauge et chiffres, jamais la couleur seule. */
function Regularity({ r }: { r: { due: number; done: number; pct: number | null; avgRpe: number | null } }) {
  if (r.pct === null) return <Text size="sm" muted>Régularité : pas encore de séance passée sur 4 semaines</Text>;
  return (
    <div className={cx(s.reg, r.pct < 50 && s.regLow)}>
      <Meter value={r.pct} tone={r.pct < 50 ? 'signal' : 'coach'} />
      <span>Régularité {r.pct} % · {r.done} faite{r.done > 1 ? 's' : ''} sur {r.due} en 4 semaines{r.avgRpe !== null ? ` · effort moyen ${String(r.avgRpe).replace('.', ',')}/10` : ''}</span>
    </div>
  );
}

/**
 * Lot G, refonte Chrono (D-150) : groupes et élèves, regroupés par urgence, groupe ou niveau, avec recherche et filtres
 * (CE-G-03, CE-G-04) ; régularité, objectif, relance et suivis de chaque élève.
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
  const list = roster.filter((a) =>
    (!q || a.name.toLocaleLowerCase('fr').includes(q)) &&
    (!sp.sport || (a.sport ?? a.sessionSport) === sp.sport) &&
    (!sp.team || a.teams.some((t) => t.id === sp.team)) &&
    (!sp.level || levelOf(a).level === sp.level) &&
    (!sp.goal || (sp.goal === 'none' ? !a.nextGoal : sp.goal === 'soon'
      ? Boolean(a.nextGoal?.targetDate && a.nextGoal.targetDate <= addDays(today, 56)) : Boolean(a.nextGoal))) &&
    (!sp.status || (sp.status === 'invited' ? a.state === 'invited' : sp.status === 'active' ? a.state === 'active'
      : sp.status === 'irregular' ? a.regularity.pct !== null && a.regularity.due >= 2 && a.regularity.pct < 50
      : sp.status === 'regarder' ? a.state === 'active' && weekNeedsLook(a.week) : a.urgency > 0)),
  );
  const filtered = Boolean(sp.sport || sp.level || sp.status || sp.goal);
  const dense = sp.vue === 'compact';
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
    groups = (['Urgent', 'À suivre', 'À jour'] as const).map((u) => ({ key: u, title: u, items: sorted.filter((a) => urgencyLabel(a.urgency) === u) }));
  } else {
    groups = [{ key: 'all', title: 'Tous les élèves', items: list }];
  }

  return (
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
        <RosterMenus base={base} owner={owner} dense={dense} compactHref={href({ vue: 'compact' })} detailedHref={href({ vue: '' })} />
      </div>

      {/* L’essentiel d’abord : le lien tient sur une ligne, ses options dans « ⋯ » ; la liste vient tout de suite. */}
      {owner ? <JoinLinkCard wid={wid} link={joinLink} coachFirstName={actor.displayName.split(' ')[0] ?? actor.displayName} pushDevices={pushDevices} compact /> : null}

      <BulkProvider>
      <Stack as="section" gap={4} aria-labelledby="list-title">
        <Cluster between gap={3}>
          <Heading level={2} size={4} id="list-title" className={sp.team ? undefined : 'ds-hide-narrow'}>{sp.team ? `Groupe « ${teams.find((t) => t.id === sp.team)?.name ?? ''} »` : 'Tous les élèves'}</Heading>
          <div data-tour="roster-group"><SegmentedLinks label="Regrouper par" items={BY.map((b) => ({ href: href({ by: b.k }), label: b.label, current: by === b.k }))} /></div>
        </Cluster>
        {/* Audit d’usage (T1) : jusqu’à six élèves, la liste se lit d’un coup d’œil ; recherche et filtres n’arrivent qu’après. */}
        {roster.length > 6 || filtered || searched ? <form method="get" action={`${base}/athletes`}>
          <input type="hidden" name="by" value={by} />
          {dense ? <input type="hidden" name="vue" value="compact" /> : null}
          {sp.team ? <input type="hidden" name="team" value={sp.team} /> : null}
          <Stack gap={3}>
            {/* Recherche lancée par la touche Entrée (ou « Rechercher » du clavier du téléphone) : pas de bouton à part. */}
            <label className="ds-visually-hidden" htmlFor="q">Rechercher un élève</label>
            <Input id="q" name="q" type="search" enterKeyHint="search" placeholder="Rechercher un élève" defaultValue={sp.q ?? ''} />
            <Disclosure summary={filtered ? 'Filtres actifs' : 'Filtres'} open={filtered}>
              <div className={s.filters}>
                <Select name="sport" aria-label="Sport" defaultValue={sp.sport ?? ''}><option value="">Tous les sports</option>{SPORTS.map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}</Select>
                <Select name="level" aria-label="Niveau" defaultValue={sp.level ?? ''}><option value="">Tous les niveaux</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l].label}</option>)}</Select>
                <Select name="status" aria-label="Statut" defaultValue={sp.status ?? ''}>
                  <option value="">Tous les statuts</option><option value="attention">Demande une action</option><option value="active">Actif</option><option value="invited">Pas encore connecté·e</option><option value="irregular">Régularité sous 50 %</option><option value="regarder">Semaine à regarder</option>
                </Select>
                <Select name="goal" aria-label="Objectif" defaultValue={sp.goal ?? ''}>
                  <option value="">Tous les objectifs</option><option value="with">Avec un objectif</option><option value="soon">Objectif dans les 8 semaines</option><option value="none">Sans objectif</option>
                </Select>
                <Cluster gap={2}>
                  <Button type="submit" size="sm">Filtrer</Button>
                  {filtered || searched ? <LinkButton href={href({ q: '', sport: '', level: '', status: '', goal: '' })} size="sm" variant="ghost">Effacer</LinkButton> : null}
                </Cluster>
              </div>
            </Disclosure>
          </Stack>
        </form> : null}

        {/* Au téléphone, chaque élève se coche dans sa ligne ; « Tout sélectionner » et l’affichage restent sur ordinateur (« ⋯ » sinon). */}
        {list.length > 1 ? (
          <div className="ds-hide-narrow">
            <Cluster between gap={2}>
              <SelectAll ids={list.map((a) => a.id)} />
              <SegmentedLinks label="Affichage" items={[{ href: href({ vue: '' }), label: 'Détaillé', current: !dense }, { href: href({ vue: 'compact' }), label: 'Compact', current: dense }]} />
            </Cluster>
          </div>
        ) : null}
        {list.length ? groups.filter((g) => g.items.length).map((g) => (
          <Stack as="section" key={g.key} gap={2} aria-label={groups.length > 1 ? g.title : undefined}>
            {groups.length > 1 ? <Eyebrow as="h3" tone={g.key === 'Urgent' ? 'signal' : undefined}>{g.title} · {g.items.length}{g.hint ? ` · ${g.hint}` : ''}</Eyebrow> : null}
            <ul className={cx(s.list, dense && s.dense)} data-tour="roster-list">
              {g.items.map((a) => {
                const lv = levelOf(a);
                const u = urgencyLabel(a.urgency);
                const r = adherence.get(a.id);
                const flagged = r && ['silent', 'at_risk', 'watch'].includes(r.status);
                return (
                  <li key={`${g.key}-${a.id}`} className={s.row}>
                    <SelectBox id={a.id} name={a.name} />
                    <Avatar name={a.name} size={dense ? 32 : 40} />
                    <div className={s.rowText}>
                      <Cluster gap={2}>
                        <Link className={s.rowName} href={`${base}/athletes/${a.id}?from=${encodeURIComponent(here)}`}>{a.name}</Link>
                        {a.state === 'invited' ? <Badge>{INVITE_LABEL[a.invite ?? 'none']}</Badge> : null}
                        {joinedByLink.has(a.id) ? <Badge tone="info">Arrivé·e par ton lien</Badge> : null}
                        <Badge tone={URGENCY_TONE[u] ?? 'neutral'} dot={u !== 'À jour'}>{u}</Badge>
                        {flagged ? <Badge tone={ADHERENCE_TONE[r!.status] ?? 'neutral'}>{ADHERENCE_LABELS[r!.status]}</Badge>
                          : readinessAlert(a.readiness?.value) ? <Badge tone="warning">{READINESS_COACH[a.readiness!.value]}</Badge> : null}
                      </Cluster>
                      <span className={s.meta}>
                        {a.sport ? SPORT_LABELS[a.sport] : a.sessionSport ? <>{SPORT_LABELS[a.sessionSport]}<span className="ds-hide-narrow"> (d’après ses séances)</span></> : 'Sport non renseigné'}
                        {lv.level ? ` · ${LEVEL_LABELS[lv.level].label}${lv.confirmed ? '' : ' (déclaré, à confirmer)'}` : ''}
                        {a.teams.length ? ` · ${a.teams.map((t) => t.name).join(', ')}` : ''}
                        {' · '}{a.nextWorkout ? `prochaine séance ${formatWeekday(a.nextWorkout).toLowerCase()} ${formatShortDate(a.nextWorkout)}` : 'aucune séance publiée à venir'}
                      </span>
                      {/* Sa semaine en sept pastilles, visible aussi sur téléphone : qui a fait, qui décroche, sans ouvrir de dossier. */}
                      {a.state === 'active' ? <WeekDotsLine week={a.week} today={today} /> : null}
                      {/* Audit d’usage (T1) : sur téléphone, le nom, l’urgence et une ligne ; objectif, régularité et suivis restent dans le dossier. */}
                      {a.nextGoal ? <span className={cx(s.line, s.phoneHide)}><Icon name="flag" size={14} />{a.nextGoal.title}{a.nextGoal.targetDate ? ` · ${formatShortDate(a.nextGoal.targetDate)} (J-${daysUntil(today, a.nextGoal.targetDate)})` : ''}</span> : null}
                      {a.state === 'active' ? <div className={s.phoneHide}><Regularity r={a.regularity} /></div> : null}
                      {flagged ? (
                        <span className={s.line}><Icon name="alert" size={14} />{r!.reason}{r!.waitingSince ? ' · relancé, en attente de réponse' : r!.relance ? <> · <Link href={`${base}/planning#relances-title`}>Relancer</Link></> : null}</span>
                      ) : null}
                      {a.todo.length ? <span className={cx(s.meta, s.phoneHide)}>{a.todo.slice(0, 3).map((t) => t.title + (t.source === 'auto' ? '' : ' (tâche)')).join(' · ')}{a.todo.length > 3 ? ` · +${a.todo.length - 3}` : ''}</span> : null}
                    </div>
                    {/* Au téléphone, l’icône seule (nom lu par le lecteur d’écran) : la ligne garde sa hauteur. */}
                    <LinkButton href={`${base}/calendar?athlete=${a.id}`} size="sm" icon="calendar" title="Séances"><span className="ds-hide-narrow">Séances</span></LinkButton>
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
        <Text size="sm" muted className="ds-hide-narrow">Urgence calculée à partir des suivis ouverts : retours à traiter, semaine sans séance publiée, invitation en attente, profil ou niveau à confirmer, tâches en retard.</Text>
        <BulkBar wid={wid} canGroup={owner} teams={activeTeams.map((t) => ({ id: t.id, name: t.name }))}
          people={list.map((a) => ({ id: a.id, name: a.name, first: a.name.split(' ')[0] ?? a.name, active: a.state === 'active' }))} />
      </Stack>
      </BulkProvider>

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
        ) : <Text muted>Crée des groupes pour organiser ton travail : débutants, préparation marathon, groupe du mardi… Un élève peut appartenir à plusieurs groupes.</Text>}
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
  );
}
