import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  addDays, BUCKET_LABELS, BUCKETS, bucketOf, dayLoad, formatEstimate, formatLongDate, formatShortDate, formatWeekday, isLocalDate,
  PRIORITY_LABELS, TASK_KIND_LABELS, TASK_KINDS, TASK_RECURRENCE_LABELS, todayIn, weekNeedsLook, weekStart, workDate, type Priority, type TaskKind,
} from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { home, type HomeTask } from '@/server/repo/portfolio';
import { relances } from '@/server/repo/relances';
import { firstSteps, openReviews } from '@/server/repo/coach';
import { coachInbox } from '@/server/repo/messages';
import { readJoinLink, recentJoins } from '@/server/commands/join-links';
import { pageOrigin } from '@/server/page-origin';
import { countMyPushDevices } from '@/server/commands/push';
import { isSimpleMode } from '@/server/simple-mode';
import { FirstSteps } from '@/views/coach/home/first-steps';
import { FirstDecision } from '@/views/coach/home/first-decision';
import { Button, Card, Cluster, Disclosure, EmptyState, Eyebrow, Heading, Icon, LinkButton, PhoneFold, Select, Stack, Text } from '@/design';
import { Agenda } from '@/views/coach/home/agenda';
import { BriefTiles, type BriefTile } from '@/views/coach/home/brief-tiles';
import { HomeActions } from '@/views/coach/home/home-actions';
import { MorningBrief } from '@/views/coach/home/morning-brief';
import { Adjustments } from '@/views/coach/home/adjustments';
import { pendingAdjustments } from '@/server/commands/adjustments';
import { Relances } from '@/views/coach/home/relances';
import { TaskItem } from '@/views/coach/home/task-item';
import { taskView } from '@/views/coach/home/task-view';
import s from '@/views/coach/home/home.module.css';
import { aiEnabled } from '@/server/ai/settings';

export const metadata = { title: 'Accueil' };

type Search = { week?: string; athlete?: string; team?: string; kind?: string; priority?: string };


/**
 * Accueil du coach (CE-H-01, CE-H-05), refonte Chrono (D-144) : le brief du jour en tuiles (D-271), puis qui a besoin de moi
 * (relances, à faire avec leur raison et leur échéance) et ma semaine. Toutes les fonctions du Planning sont gardées.
 */
export default async function CoachHome({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<Search> }) {
  const { wid } = await params;
  const sp = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const tz = ctx.workspace.timeZone;
  const monday = weekStart(sp.week && isLocalDate(sp.week) ? sp.week : todayIn(tz));
  const owner = ctx.role === 'owner';
  const [data, rl, reviews, inbox, steps, simple, joins, joinLink, ai, pushDevices, adjust] = await Promise.all([
    home(actor.userId, wid, tz, monday), relances(actor.userId, wid), openReviews(actor.userId, wid), coachInbox(actor.userId, wid),
    firstSteps(actor.userId, wid), isSimpleMode(), recentJoins(actor.userId, wid, 7),
    owner ? readJoinLink(actor.userId, wid, await pageOrigin()) : null, aiEnabled(actor.userId, wid),
    owner ? countMyPushDevices(actor.userId, wid) : 0,
    // Décision 2026-12-08-ajustements-et-regles : selon les règles du coach (éteintes par défaut : rien à lire).
    pendingAdjustments(actor.userId, wid, tz),
  ]);
  const unread = inbox.reduce((k, e) => k + e.unread, 0);
  const pendingReviews = reviews.length;
  const today = data.today;
  const base = `/coach/${wid}`;
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `${base}/planning${q.size ? `?${q}` : ''}`;
  };

  // Filtres (élève, groupe, type, priorité), conservés dans l’adresse.
  const inTeam = (t: HomeTask) => !sp.team || t.team?.id === sp.team || (t.athlete && data.roster.find((a) => a.id === t.athlete!.id)?.teams.some((m) => m.id === sp.team));
  const tasks = data.tasks.filter((t) =>
    (!sp.athlete || t.athlete?.id === sp.athlete) && inTeam(t) && (!sp.kind || t.kind === sp.kind) && (!sp.priority || t.priority >= Number(sp.priority)),
  );
  const filtered = Boolean(sp.athlete || sp.team || sp.kind || sp.priority);
  // D-169 : après un ajout groupé, une seule ligne pour les invitations en attente plutôt qu’une par élève.
  const isInvite = (t: HomeTask) => t.source === 'auto' && t.rule === 'invite_pending';
  const invites = tasks.filter(isInvite);
  const listed = invites.length >= 3 ? tasks.filter((t) => !isInvite(t)) : tasks;

  // Le brief (D-144, D-169) : ce qui m’attend aujourd’hui, par urgence et avec son lien — retours, messages, tâches,
  // rendez-vous, relances —, puis les élèves sans séance et ceux qui n’ont pas encore rejoint.
  const overdue = data.tasks.filter((t) => bucketOf(t.dueOn, today) === 'overdue').length;
  const dueToday = data.tasks.filter((t) => bucketOf(workDate(t, today), today) === 'today').length;
  const appts = (data.week.find((d) => d.date === today)?.appointments ?? []).filter((a) => a.status !== 'done');
  const toRelance = rl.filter((x) => x.relance && x.relance !== 'bravo' && !x.waitingSince).length;
  const toPlan = data.roster.filter((a) => a.state === 'active' && !a.upcoming7).length;
  const load = dayLoad(data.tasks, today);
  const apptMin = appts.reduce((m, a) => m + a.durationMin, 0);
  // Audit UX du 13 décembre : seuls les liens créés comptent comme invitations en attente ; une fiche seule n’attend rien.
  const invited = data.roster.filter((a) => a.state === 'invited' && a.invite !== null && a.invite !== 'none').length;
  // D-271 : le brief en tuiles (un chiffre, deux mots, un lien), de la plus urgente à la moins urgente.
  const plural = (k: number, one: string, many: string) => (k > 1 ? many : one);
  const tiles: BriefTile[] = [];
  // D-272 : retours de séance et messages non lus dans la même boîte, donc dans la même tuile.
  const inboxCount = pendingReviews + unread;
  // Audit UX : un seul retour à traiter, sans autre message, s’ouvre directement.
  if (inboxCount) tiles.push({ key: 'messages', count: inboxCount, label: plural(inboxCount, 'Message', 'Messages'), sub: 'à traiter', href: inboxCount === 1 && pendingReviews === 1 ? `${base}/review/${reviews[0]!.id}` : `${base}/messages`, tone: 'urgent',
    full: `${inboxCount} ${plural(inboxCount, 'message', 'messages')} à traiter : ${[pendingReviews ? `${pendingReviews} ${plural(pendingReviews, 'retour', 'retours')} de séance` : '', unread ? `${unread} ${plural(unread, 'message non lu', 'messages non lus')}` : ''].filter(Boolean).join(', ')}` });
  const due = dueToday + overdue;
  if (due) tiles.push({ key: 'tasks', count: due, label: plural(due, 'Tâche', 'Tâches'), sub: !overdue ? 'aujourd’hui' : overdue === due ? 'en retard' : `dont ${overdue} en retard`, href: '#a-faire',
    tone: overdue ? 'urgent' : undefined, full: `${due} ${plural(due, 'tâche', 'tâches')} ${!overdue ? 'aujourd’hui' : overdue === due ? 'en retard' : `aujourd’hui, dont ${overdue} en retard`}` });
  if (appts.length) tiles.push({ key: 'appointments', count: appts.length, label: 'Rendez-vous', sub: appts.map((a) => a.localTime).join(', '), href: '#semaine',
    full: `${appts.length} rendez-vous aujourd’hui (${appts.map((a) => a.localTime).join(', ')})` });
  if (toRelance) tiles.push({ key: 'relances', count: toRelance, label: plural(toRelance, 'Relance', 'Relances'), sub: 'à envoyer', href: '#relances',
    full: `${toRelance} ${plural(toRelance, 'relance', 'relances')} à envoyer` });
  if (toPlan) tiles.push({ key: 'to-plan', count: toPlan, label: 'Sans séance', sub: 'sur 7 jours', href: `${base}/to-plan`,
    full: `${toPlan} ${plural(toPlan, 'élève', 'élèves')} sans séance publiée sur 7 jours` });
  if (invited) tiles.push({ key: 'invited', count: invited, label: plural(invited, 'Invitation', 'Invitations'), sub: 'en attente', href: `${base}/athletes?status=invited`,
    full: `${invited} ${plural(invited, 'invitation', 'invitations')} en attente : ${plural(invited, 'élève qui n’a', 'élèves qui n’ont')} pas encore rejoint ton espace` });
  // Audit UX : une fiche seule n’attend rien ; elle se signale sans urgence, « à inviter » quand le coach le voudra.
  const alone = data.roster.filter((a) => a.state === 'invited' && a.invite === 'none').length;
  if (alone) tiles.push({ key: 'to-invite', count: alone, label: 'À inviter', sub: plural(alone, 'fiche seule', 'fiches seules'), href: `${base}/athletes?status=invited`, tone: 'quiet',
    full: `${alone} ${plural(alone, 'élève', 'élèves')} à inviter : ${plural(alone, 'fiche préparée', 'fiches préparées')} sans lien d’invitation` });
  // D-217 : élèves arrivés d’eux-mêmes par le lien d’invitation cette semaine ; un seul : son dossier, plusieurs : la liste.
  if (joins.length) tiles.push({ key: 'joins', count: joins.length, label: plural(joins.length, 'Nouveau', 'Nouveaux'), sub: joins.map((j) => j.name).join(', '), tone: 'quiet',
    href: joins.length === 1 ? `${base}/athletes/${joins[0]!.athleteId}` : `${base}/athletes`,
    full: `${joins.length} ${plural(joins.length, 'nouveau', 'nouveaux')} cette semaine par ton lien d’invitation : ${joins.map((j) => j.name).join(', ')}` });
  const workMin = simple ? 0 : load.minutes + apptMin;
  const stepsState = { athletes: data.roster.length, teams: data.teams.length, published: steps.published, joined: data.roster.some((a) => a.state === 'active'), reviewed: steps.reviewed };
  const showSteps = owner && !(stepsState.athletes && stepsState.published && stepsState.joined && stepsState.reviewed);

  // Décision 2026-12-08-accueil-file-unique : l’effectif en une ligne, gestion par exception (qui va bien, qui regarder).
  const active = data.roster.filter((a) => a.state === 'active');
  const toLook = active.filter((a) => weekNeedsLook(a.week)).length;
  const fine = active.length - toLook;
  const athletes = data.roster.map((a) => ({ id: a.id, name: a.name, timeZone: a.timeZone }));
  const first = actor.displayName.split(' ')[0] ?? actor.displayName;

  return (
    <Stack gap={8}>
      <Stack gap={5}>
        <Stack gap={4}>
          <Stack gap={2}>
            <Eyebrow tone="coach">{formatLongDate(today)}{workMin ? ` · environ ${formatEstimate(workMin)} de travail` : ''}</Eyebrow>
            <Heading level={1} size={1}>Bonjour {first}</Heading>
          </Stack>
          {data.roster.length ? <FirstDecision base={base} reviews={reviews} tasks={tasks} /> : null}
          {!data.roster.length ? <Text className={s.brief}>Ajoute tes élèves : chaque jour, cet écran te dira ensuite qui a besoin de toi.</Text>
            : tiles.length ? <BriefTiles items={tiles} />
              : <p className={s.calm}><Icon name="check" size={18} /> Rien d’urgent aujourd’hui.</p>}
          {active.length ? (
            <p className={s.squad} data-testid="effectif-semaine">
              <span>Cette semaine : <strong>{fine} {plural(fine, 'élève', 'élèves')} sans souci</strong></span>
              {toLook ? <> · <Link href={`${base}/athletes?status=regarder`}>{toLook} à regarder</Link></> : null}
            </p>
          ) : null}
          {ai && active.length ? <PhoneFold summary="Préparer mon brief"><MorningBrief wid={wid} today={today} /></PhoneFold> : null}
        </Stack>
        <HomeActions wid={wid} athletes={athletes} teams={data.teams} today={today} timeZone={tz} work={!simple}
          join={owner ? { link: joinLink, coachFirstName: first, pushDevices } : null} ask={Boolean(data.roster.length && ai)} />
      </Stack>

      {showSteps ? (data.roster.length ? <PhoneFold summary="Premiers pas"><FirstSteps base={base} state={stepsState} /></PhoneFold> : <FirstSteps base={base} state={stepsState} />) : !data.roster.length ? (
        <EmptyState icon="users" title="Pas encore d’élève">Le propriétaire de l’espace ajoute les élèves ; ton Accueil te dira ensuite quoi faire chaque jour.</EmptyState>
      ) : null}

      <div className={s.columns}>
        <Stack gap={6}>
          {data.roster.length || data.tasks.length ? (
          <Card as="section" pad={5} id="a-faire" className={s.anchor} aria-labelledby="todo-title" data-tour="planning-todo">
            <Stack gap={5}>
              <Cluster between gap={2}>
                <Heading level={2} size={4} id="todo-title">Tous les suivis</Heading>
                <Text size="sm" muted>{tasks.length} {plural(tasks.length, 'tâche', 'tâches')} · <Link href={`${base}/settings?onglet=suivis`}>Régler les suivis</Link></Text>
              </Cluster>
              {/* Décision 2026-12-08-accueil-file-unique : relances, retours, messages, élèves sans séance et tâches dans une seule file. */}
              {data.roster.length ? (
                <Relances embedded wid={wid} items={rl.map((x) => ({ athleteId: x.athleteId, name: x.name, first: x.first, status: x.status, reason: x.reason, relance: x.relance, draft: x.draft, waitingSince: x.waitingSince, workoutId: x.workout?.id ?? null }))} />
              ) : null}
              <Adjustments wid={wid} items={adjust} />
              {simple && !filtered ? null : <Disclosure summary={filtered ? 'Filtres actifs' : 'Filtrer par élève, groupe, type ou priorité'} open={filtered}>
              <form method="get" action={`${base}/planning`}>
                {sp.week ? <input type="hidden" name="week" value={sp.week} /> : null}
                <div className={s.filters}>
                  <Select name="athlete" aria-label="Élève" defaultValue={sp.athlete ?? ''}>
                    <option value="">Tous les élèves</option>{data.roster.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                  {data.teams.length ? (
                    <Select name="team" aria-label="Groupe" defaultValue={sp.team ?? ''}>
                      <option value="">Tous les groupes</option>{data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </Select>
                  ) : null}
                  <Select name="kind" aria-label="Type" defaultValue={sp.kind ?? ''}>
                    <option value="">Tous les types</option>{TASK_KINDS.map((k) => <option key={k} value={k}>{TASK_KIND_LABELS[k]}</option>)}
                  </Select>
                  <Select name="priority" aria-label="Priorité minimale" defaultValue={sp.priority ?? ''}>
                    <option value="">Toutes priorités</option><option value="2">Haute et urgente</option><option value="3">Urgente</option>
                  </Select>
                  <Cluster gap={2}>
                    <Button type="submit" size="sm">Filtrer</Button>
                    {filtered ? <LinkButton href={keep({ athlete: '', team: '', kind: '', priority: '' })} size="sm" variant="ghost">Effacer</LinkButton> : null}
                  </Cluster>
                </div>
              </form>
              </Disclosure>}

              {listed !== tasks ? (
                <Stack as="section" gap={2} aria-labelledby="bucket-invites">
                  <Eyebrow as="h3" id="bucket-invites">Invitations · {invites.length}</Eyebrow>
                  <Cluster between gap={3}>
                    <Text size="sm">{invites.length} élèves n’ont pas encore rejoint ton espace : envoie-leur leur lien, ou renvoie-le s’il a expiré.</Text>
                    <LinkButton href={`${base}/athletes?status=invited`} size="sm" icon="send">Élèves à inviter</LinkButton>
                  </Cluster>
                </Stack>
              ) : null}
              {listed.length ? BUCKETS.map((b) => {
                // D-065 : une tâche planifiée avant son échéance se range au jour de son créneau.
                const inBucket = listed.filter((t) => bucketOf(workDate(t, today), today) === b);
                if (!inBucket.length) return null;
                return (
                  <Stack as="section" key={b} gap={2} aria-labelledby={`bucket-${b}`}>
                    <Eyebrow as="h3" id={`bucket-${b}`} tone={b === 'overdue' ? 'signal' : undefined}>{BUCKET_LABELS[b]} · {inBucket.length}</Eyebrow>
                    <ul className={s.tasks}>
                      {inBucket.map((t) => <TaskItem key={t.key} wid={wid} task={taskView(t, today, { athleteHref: t.athlete ? `${base}/athletes/${t.athlete.id}?from=${encodeURIComponent(keep({}))}` : null })} today={today} timeZone={tz} />)}
                    </ul>
                  </Stack>
                );
              }) : listed !== tasks ? null : (
                <EmptyState icon="check" title={filtered ? 'Aucune tâche pour ces filtres' : 'Rien à faire pour l’instant'}>
                  {filtered ? 'Change ou efface les filtres.' : 'Tes élèves sont à jour.'}
                </EmptyState>
              )}
            </Stack>
          </Card>
          ) : null}
        </Stack>

        <Agenda base={base} week={data.week} monday={monday} today={today} timeZone={tz} href={(w) => keep({ week: w })} />
      </div>
      {simple ? (
        <Text size="sm" muted>Mode simple : tâches manuelles, rendez-vous, filtres, méthode et notifications sont masqués. <Link href={`${base}/settings?onglet=apparence`}>Tout afficher</Link></Text>
      ) : null}
    </Stack>
  );
}
