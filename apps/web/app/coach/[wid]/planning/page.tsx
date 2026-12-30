import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  bucketOf, dayLoad, homeQueue, formatEstimate, formatLongDate, isLocalDate, TASK_KIND_LABELS, TASK_KINDS, todayIn, weekNeedsLook, weekStart, workDate,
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
import { Button, Cluster, EmptyState, Eyebrow, Heading, LinkButton, PhoneFold, Select, Stack, Text } from '@/design';
import { Agenda } from '@/views/coach/home/agenda';
import { BriefTiles, type BriefTile } from '@/views/coach/home/brief-tiles';
import { HomeActions } from '@/views/coach/home/home-actions';
import { MorningBrief } from '@/views/coach/home/morning-brief';
import { Adjustments } from '@/views/coach/home/adjustments';
import { pendingAdjustments } from '@/server/commands/adjustments';
import type { RelanceItem } from '@/views/coach/home/relances';
import { HomeQueue, type QueueEntry } from '@/views/coach/home/home-queue';
import { reviewLine } from '@/views/coach/home/review-line';
import { TaskItem } from '@/views/coach/home/task-item';
import { taskView } from '@/views/coach/home/task-view';
import s from '@/views/coach/home/home.module.css';
import { aiEnabled } from '@/server/ai/settings';

export const metadata = { title: 'Accueil' };

type Search = { week?: string; athlete?: string; team?: string; kind?: string; priority?: string };


/**
 * Accueil du coach (CE-H-01, CE-H-05) : une question, « qui a besoin de moi ? », une ligne par élève (30 décembre 2026).
 * À côté : ajouter, le brief de l’IA et ma semaine. Toutes les fonctions du Planning sont gardées, au toucher.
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

  // Ce qui attend le coach, une ligne par élève (30 décembre 2026) ; ses propres tâches ont leur liste.
  const mine = tasks.filter((t) => t.source === 'manual');
  const mineDue = mine.filter((t) => { const d = workDate(t, today); return d !== null && d <= today; }).length;
  const mineLate = mine.filter((t) => bucketOf(t.dueOn, today) === 'overdue').length;
  const appts = (data.week.find((d) => d.date === today)?.appointments ?? []).filter((a) => a.status !== 'done');
  const toPlan = data.roster.filter((a) => a.state === 'active' && !a.upcoming7).length;
  const load = dayLoad(data.tasks, today);
  const apptMin = appts.reduce((m, a) => m + a.durationMin, 0);
  // Audit UX du 13 décembre : seuls les liens créés comptent comme invitations en attente ; une fiche seule n’attend rien.
  const invited = data.roster.filter((a) => a.state === 'invited' && a.invite !== null && a.invite !== 'none').length;
  // D-271 : le reste de la journée en chiffres, un toucher chacun, du plus urgent au moins urgent.
  const plural = (k: number, one: string, many: string) => (k > 1 ? many : one);
  const tiles: BriefTile[] = [];
  // D-272 : retours de séance et messages non lus dans la même boîte, donc dans la même tuile.
  const inboxCount = pendingReviews + unread;
  // Audit UX : un seul retour à traiter, sans autre message, s’ouvre directement.
  if (inboxCount) tiles.push({ key: 'messages', count: inboxCount, label: plural(inboxCount, 'message', 'messages'), href: inboxCount === 1 && pendingReviews === 1 ? `${base}/review/${reviews[0]!.id}` : `${base}/messages`, tone: 'urgent',
    full: `${inboxCount} ${plural(inboxCount, 'message', 'messages')} à traiter : ${[pendingReviews ? `${pendingReviews} ${plural(pendingReviews, 'retour', 'retours')} de séance` : '', unread ? `${unread} ${plural(unread, 'message non lu', 'messages non lus')}` : ''].filter(Boolean).join(', ')}` });
  if (mineDue) tiles.push({ key: 'tasks', count: mineDue, label: plural(mineDue, 'tâche', 'tâches'), href: '#mes-taches', tone: mineLate ? 'urgent' : undefined,
    full: `${mineDue} ${plural(mineDue, 'tâche', 'tâches')} à toi aujourd’hui${mineLate ? `, dont ${mineLate} en retard` : ''}` });
  if (appts.length) tiles.push({ key: 'appointments', count: appts.length, label: 'rendez-vous', href: '#semaine',
    full: `${appts.length} rendez-vous aujourd’hui (${appts.map((a) => a.localTime).join(', ')})` });
  if (toPlan) tiles.push({ key: 'to-plan', count: toPlan, label: 'sans séance', href: `${base}/to-plan`,
    full: `${toPlan} ${plural(toPlan, 'élève', 'élèves')} sans séance publiée sur 7 jours` });
  if (invited) tiles.push({ key: 'invited', count: invited, label: plural(invited, 'invitation', 'invitations'), href: `${base}/athletes?status=invited`,
    full: `${invited} ${plural(invited, 'invitation', 'invitations')} en attente : ${plural(invited, 'élève qui n’a', 'élèves qui n’ont')} pas encore rejoint ton espace` });
  // Audit UX : une fiche seule n’attend rien ; elle se signale sans urgence, « à inviter » quand le coach le voudra.
  const alone = data.roster.filter((a) => a.state === 'invited' && a.invite === 'none').length;
  if (alone) tiles.push({ key: 'to-invite', count: alone, label: 'à inviter', href: `${base}/athletes?status=invited`, tone: 'quiet',
    full: `${alone} ${plural(alone, 'élève', 'élèves')} à inviter : ${plural(alone, 'fiche préparée', 'fiches préparées')} sans lien d’invitation` });
  // D-217 : élèves arrivés d’eux-mêmes par le lien d’invitation cette semaine ; un seul : son dossier, plusieurs : la liste.
  if (joins.length) tiles.push({ key: 'joins', count: joins.length, label: plural(joins.length, 'nouveau', 'nouveaux'), tone: 'quiet',
    href: joins.length === 1 ? `${base}/athletes/${joins[0]!.athleteId}` : `${base}/athletes`,
    full: `${joins.length} ${plural(joins.length, 'nouveau', 'nouveaux')} cette semaine par ton lien d’invitation : ${joins.map((j) => j.name).join(', ')}` });
  const workMin = simple ? 0 : load.minutes + apptMin;
  const stepsState = { athletes: data.roster.length, teams: data.teams.length, published: steps.published, joined: data.roster.some((a) => a.state === 'active'), reviewed: steps.reviewed };
  const showSteps = owner && !(stepsState.athletes && stepsState.published && stepsState.joined && stepsState.reviewed);

  // Décision 2026-12-08-accueil-file-unique : l’effectif en une ligne, gestion par exception (qui va bien, qui regarder).
  const active = data.roster.filter((a) => a.state === 'active');
  const toLook = active.filter((a) => weekNeedsLook(a.week)).length;
  const fine = active.length - toLook;
  const weekOf = new Map(active.map((a) => [a.id, a.week]));
  const taskViews = new Map(tasks.map((t) => [t.key, taskView(t, today, { athleteHref: t.athlete ? `${base}/athletes/${t.athlete.id}?from=${encodeURIComponent(keep({}))}` : null })]));
  const relance = (x: (typeof rl)[number]): RelanceItem => ({ athleteId: x.athleteId, name: x.name, first: x.first, status: x.status, reason: x.reason, relance: x.relance, draft: x.draft, waitingSince: x.waitingSince, workoutId: x.workout?.id ?? null });
  const keepRelance = (x: (typeof rl)[number]) => !filtered || tasks.some((t) => t.athlete?.id === x.athleteId);
  const toContact = rl.filter((x) => x.relance && x.relance !== 'bravo' && !x.waitingSince && keepRelance(x));
  const queue = homeQueue(
    listed.filter((t) => t.source === 'auto').map((t) => ({ key: t.key, rule: t.rule, ref: t.ref, dueOn: t.dueOn, reason: t.reason, who: t.athlete ? { id: t.athlete.id, name: t.athlete.name, group: false } : t.team ? { id: t.team.id, name: t.team.name, group: true } : null })),
    reviews.map((r) => ({ id: r.id, title: r.title, resultState: r.resultState, rpe: r.rpe, words: r.excerpt })),
    toContact.map((x) => ({ athleteId: x.athleteId, name: x.name, kind: x.relance!, status: x.status, reason: x.reason })),
    (r) => [r.title, reviewLine({ resultState: r.resultState, rpe: r.rpe, excerpt: r.words })].filter(Boolean).join(' · '),
  );
  const people: QueueEntry[] = queue.people.map((p) => {
    const x = toContact.find((r) => r.athleteId === p.id);
    return { ...p, week: weekOf.get(p.id) ?? null, relance: x ? relance(x) : null, tasks: p.needs.flatMap((n) => taskViews.get(n.key) ?? []) };
  });
  const athletes = data.roster.map((a) => ({ id: a.id, name: a.name, timeZone: a.timeZone }));
  const first = actor.displayName.split(' ')[0] ?? actor.displayName;

  return (
    <Stack gap={8}>
      <Stack gap={5}>
        <Stack gap={4}>
          <Stack gap={2}>
            <Eyebrow tone="coach">{formatLongDate(today)}{workMin ? ` · environ ${formatEstimate(workMin)} de travail` : ''}</Eyebrow>
            <Heading level={1} size={1}>Bonjour {first}</Heading>
            {active.length ? (
              <p className={s.squad} data-testid="effectif-semaine">
                Séances de la semaine : <strong>{fine} {plural(fine, 'élève', 'élèves')} à jour</strong>
                {toLook ? <> · <Link href={`${base}/athletes?status=regarder`}>{toLook} à regarder</Link></> : null}
              </p>
            ) : null}
          </Stack>
          {!data.roster.length ? <Text className={s.brief}>Ajoute tes élèves : chaque jour, cet écran te dira ensuite qui a besoin de toi.</Text>
            : tiles.length ? <BriefTiles items={tiles} /> : null}
        </Stack>
      </Stack>

      {showSteps ? (data.roster.length ? <PhoneFold summary="Premiers pas"><FirstSteps base={base} state={stepsState} /></PhoneFold> : <FirstSteps base={base} state={stepsState} />) : !data.roster.length ? (
        <EmptyState icon="users" title="Pas encore d’élève">Le propriétaire de l’espace ajoute les élèves ; ton Accueil te dira ensuite quoi faire chaque jour.</EmptyState>
      ) : null}

      <div className={s.columns}>
        <Stack gap={6}>
          {data.roster.length || data.tasks.length ? (
            <HomeQueue wid={wid} people={people} quiet={queue.quiet.flatMap((k) => taskViews.get(k) ?? [])} invites={listed !== tasks ? invites.length : 0}
              bravo={rl.filter((x) => x.relance === 'bravo' && !x.waitingSince && keepRelance(x)).map(relance)}
              waiting={rl.filter((x) => x.relance && x.relance !== 'bravo' && x.waitingSince && keepRelance(x)).map((x) => ({ id: x.athleteId, first: x.first }))}
              today={today} timeZone={tz} filtered={filtered} simple={simple && !filtered} before={<Adjustments wid={wid} items={adjust} />}
              filters={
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
              } />
          ) : null}
          {mine.length ? (
            <Stack as="section" gap={3} id="mes-taches" className={s.anchor} aria-labelledby="mine-title">
              <Heading level={2} size={4} id="mine-title">Mes tâches</Heading>
              <ul className={s.tasks}>{mine.map((t) => <TaskItem key={t.key} wid={wid} task={taskViews.get(t.key)!} today={today} timeZone={tz} />)}</ul>
            </Stack>
          ) : null}
        </Stack>

        <Stack gap={6}>
          <HomeActions wid={wid} athletes={athletes} teams={data.teams} today={today} timeZone={tz} work={!simple}
            join={owner ? { link: joinLink, coachFirstName: first, pushDevices } : null} ask={Boolean(data.roster.length && ai)} />
          {ai && active.length ? <MorningBrief wid={wid} today={today} /> : null}
        <Agenda base={base} week={data.week} monday={monday} today={today} timeZone={tz} href={(w) => keep({ week: w })} />
        </Stack>
      </div>
      {simple ? (
        <Text size="sm" muted>Mode simple : l’essentiel seulement. <Link href={`${base}/settings?onglet=apparence`}>Tout afficher</Link></Text>
      ) : null}
    </Stack>
  );
}
