import Link from 'next/link';
import { SectionTabFromHash } from '@/views/coach/athlete-file-hash';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireActor } from '@/server/auth/session';
import { athleteFileTab,
  APPOINTMENT_KIND_LABELS, APPOINTMENT_STATUS_LABELS, DAY_LABELS, EXPERIENCE_LABELS, formatLongDate, formatShortDate, formatWeekday, GOAL_STATE_LABELS,
  addDays, addMonths, defaultReportMonth, formatMonth, monthStart, type LocalDate, isLocalDate, PUBLISH_BATCH_MAX, weekDates, LEVEL_LABELS, RESULT_STATE_LABELS, SPORT_LABELS, todayIn, weekDots, weekStart, attentionOf, daysUntil, type Attention, utcToLocal, WEEKLY_HOURS_LABELS, WEEKLY_SESSIONS_LABELS,
  EQUIPMENT_LABELS, PREFERRED_TIME_LABELS, WEEKDAY_MINUTES_LABELS, STRENGTH_FOCUS_LABELS, TRAINING_PLACE_LABELS,
  interviewPoints, longestPastRace, measureFreshness, assessGoal, bilanEstimates, describeReference, COMMITMENT_HINTS, COMMITMENT_LABELS, INTERVALS_TASTE_LABELS, RECENT_HOURS_LABELS, WEEKEND_MINUTES_LABELS, BILAN_FIELD_LABELS, BILAN_STATUS_LABELS, chronoFromTitle, BREAK_LENGTH_LABELS, DEFAULT_GOAL_KM, distanceFromTitle, FEASIBILITY_LABELS, bilanCompletion, deriveBilan, LONGEST_RECENT_LABELS, PRACTICE_STATUS_LABELS, RESUMED_SINCE_LABELS,
  type ResultState, type Sport, loadProgress, describeGoal, GOAL_KIND_LABELS, usesVma,
  formatSplit, PACE_TABLE_DISTANCES_M, paceTable, INVITE_LABEL,
} from '@coachos/domain';
import { readAthleteBackground } from '@/server/commands/athlete-background';
import { profileAnswers, readAthleteProfile, readBilanDraft, readBilanVersions } from '@/server/commands/athlete-profile';
import { goalsAwaitingProgram } from '@/server/commands/programs';
import { readAthleteReferenceDetails } from '@/server/commands/athlete-references';
import { latestInvitation } from '@/server/commands/invitations';
import { pendingErasure } from '@/server/commands/privacy';
import { coachContext } from '@/server/repo/context';
import { athleteFile } from '@/server/repo/portfolio';
import { relances } from '@/server/repo/relances';
import { athleteActivities, athleteScore, athleteStats, strengthHistory } from '@/server/repo/stats';
import { athleteMeasureFacts, athleteWeekReview } from '@/server/repo/week-review';
import { readPerformances } from '@/server/commands/performances';
import { readGoalDecisions } from '@/server/commands/goal-decisions';
import { dayFlags } from '@/server/commands/day-flags';
import { athleteDraftsFrom, coachWeek, weekRaces } from '@/server/repo/coach';
import { WeekGrid } from '@/views/coach/calendar/week-grid';
import { WeekDotsLine } from '@/views/week-dots';
import { athleteCheckins } from '@/server/commands/checkins';
import { BackgroundBadge, BackgroundPanel, InterviewPoints } from '@/views/coach/athlete/background-panel';
import { CheckinPanel } from '@/views/coach/athlete/checkin-panel';
import { AddRace } from '@/views/coach/calendar/add-race';
import { PublishDrafts } from '@/views/coach/calendar/publish-drafts';
import { WeekNav } from '@/views/coach/calendar/week-nav';
import {
  Badge, Banner, Card, Cluster, DataTable, Disclosure, EmptyState, Facts, Heading, Icon, LinkButton, SectionTabs, Stack, Text, type Tone,
} from '@/design';
import { ActionButton } from '@/views/coach/action-button';
import { RelanceRow } from '@/views/coach/home/relances';
import { TaskItem } from '@/views/coach/home/task-item';
import { taskView } from '@/views/coach/home/task-view';
import { ResendInvitation, RevokeInvitation } from '@/views/coach/roster/invitation';
import { DossierHead } from '@/views/coach/athlete/dossier-actions';
import { AppointmentReport, EraseAthlete, GoalForm, LevelConfirm, NoteForm, TeamMembership, WeekReviewCard } from '@/views/coach/athlete/fiche-panels';
import { FeasibilityPanel, FEASIBILITY_TONE } from '@/views/coach/athlete/feasibility-panel';
import { HistoryTable } from '@/views/coach/athlete/history-table';
import { PerformancesPanel } from '@/views/coach/athlete/performances-panel';
import { ReferencesForm } from '@/views/coach/athlete/references-form';
import { VmaPanel } from '@/views/coach/athlete/vma-panel';
import { LoadProgress } from '@/views/stats/load-progress';
import { StatsPanel } from '@/views/stats/stats-panel';
import { ActivityChart } from '@/views/stats/activity-chart';
import { EnduranceScoreCard, scoreTitle } from '@/views/stats/endurance-score-card';
import s from '@/views/coach/athlete/fiche.module.css';
import { aiEnabled } from '@/server/ai/settings';
import { aiJournal } from '@/server/commands/ai-journal';
import { AiJournal } from '@/views/coach/athlete/ai-journal';
import { MonthReport } from '@/views/coach/athlete/month-report';
import { Shelves } from '@/components/shelves';

export const metadata = { title: 'Fiche élève' };

const NOTICES: Record<string, { title: string; text?: string }> = {
  created: { title: 'Fiche créée', text: 'Fiche seule pour l’instant : prépare ses séances quand tu veux, invite-le quand tu as son adresse.' },
  link: { title: 'Lien prêt', text: 'À toi de le partager (SMS, WhatsApp, e-mail). Ses séances l’attendent dès qu’il rejoint ton espace.' },
  invited: { title: 'Invitation envoyée', text: 'Le lien précédent, s’il existait, ne fonctionne plus.' },
  revoked: { title: 'Invitation annulée', text: 'Le lien ne permet plus de rejoindre l’espace.' },
  bilan: { title: 'Bilan de l’entretien enregistré et confirmé' },
  parcours: { title: 'Réponses de l’entretien enregistrées' },
};
const TABS = [
  { k: 'apercu', label: 'Vue d’ensemble' },
  { k: 'progression', label: 'Progression' },
  { k: 'bilan', label: 'Bilan' },
  { k: 'notes', label: 'Notes' },
  { k: 'donnees', label: 'Données' },
] as const;
type Tab = (typeof TABS)[number]['k'];
const ATTENTION_TONE: Record<Attention, Tone> = { Urgent: 'danger', 'À suivre': 'neutral', 'À jour': 'neutral' };

/** Le mois proposé d’abord (le précédent en début de mois), puis l’autre. */
const reportMonths = (today: LocalDate) => {
  const first = defaultReportMonth(today);
  const other = first === monthStart(today) ? addMonths(first, -1) : monthStart(today);
  const label = (d: LocalDate) => (d === monthStart(today) ? `Ce mois-ci (${formatMonth(d).split(' ')[0]})` : `Mois dernier (${formatMonth(d).split(' ')[0]})`);
  return [first, other].map((d) => ({ value: d.slice(0, 7), label: label(d) }));
};
const fmt = (iso: string, tz: string) => new Intl.DateTimeFormat('fr-BE', { dateStyle: 'long', timeZone: tz }).format(new Date(iso));
/** Retour vers la liste avec groupe, filtres et regroupement conservés (CE-G-04). */
const safeFrom = (from: string | undefined, wid: string) => (from && from.startsWith(`/coach/${wid}/`) && !from.includes('//') ? from : `/coach/${wid}/athletes`);

function Section({ id, title, aside, children }: { id: string; title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" pad={5} className={s.anchor} aria-labelledby={`${id}-title`} id={id}>
      <Stack gap={4}>
        <Cluster between gap={2}><Heading level={2} size={4} id={`${id}-title`}>{title}</Heading>{aside}</Cluster>
        {children}
      </Stack>
    </Card>
  );
}

/**
 * CE-G-06, refonte Chrono (D-151) : fiche élève centrale, en onglets (docs/18_REFONTE.md §2.2) — vue d’ensemble, progression,
 * bilan, notes, données. Toutes les fonctions de l’ancienne fiche sont gardées ; les lectures indépendantes partent ensemble.
 */
export default async function AthletePage({ params, searchParams }: { params: Promise<{ wid: string; aid: string }>; searchParams: Promise<{ notice?: string; from?: string; periode?: string; onglet?: string; semaine?: string; effacer?: string; relancer?: string }> }) {
  const { wid, aid } = await params;
  const { notice, from, periode, onglet, semaine, effacer, relancer } = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const tz = ctx.workspace.timeZone;
  const file = await athleteFile(actor.userId, wid, aid, tz);
  const a = file.entry;
  if (!a) notFound();
  const owner = ctx.role === 'owner';
  const aiOn = await aiEnabled(actor.userId, wid);
  const tab: Tab = TABS.some((t) => t.k === onglet) && (onglet !== 'donnees' || owner) ? (onglet as Tab) : 'apercu';
  const today = todayIn(tz);
  const goalToday = todayIn(a.timeZone);
  const active = a.state === 'active';
  // D-073 : résumé de la semaine dernière (complète), dans le fuseau de l’élève.
  const pastMonday = addDays(weekStart(goalToday), -7);
  const weeks = [4, 8, 12].includes(Number(periode)) ? Number(periode) : 8;
  // D-256 : la semaine de l’élève (la même grille que le calendrier) en tête de la vue d’ensemble, dans son fuseau.
  const monday = weekStart(semaine && isLocalDate(semaine) ? semaine : goalToday);
  const days = weekDates(monday);
  const overview = tab === 'apercu';
  // Décision 2026-12-30-dossier-et-eleves : chaque onglet ne lit que ce qu’il montre.
  const progress = tab === 'progression', interview = tab === 'bilan';
  const [awaiting, drop, inv, erasure, profile, bilanDraft, bilanVersions, lastReview, measures, history, performances, goalDecisions, refs, stats, checkins, acts, score, week, flags, races, pending, journal] = await Promise.all([
    goalsAwaitingProgram(actor.userId, wid, aid),
    // D-103 : décroche-t-il, et a-t-il déjà été relancé ? Le même calcul que sur l’Accueil et la page Élèves.
    active ? relances(actor.userId, wid, aid).then((x) => x[0] ?? null) : null,
    overview && a.state === 'invited' ? latestInvitation(actor.userId, wid, aid) : null,
    // D-115 : demande d’effacement en cours, visible du propriétaire seulement.
    tab === 'donnees' ? pendingErasure(actor.userId, wid, aid) : null,
    active && (progress || interview) ? readAthleteProfile(actor.userId, wid, aid) : null,
    active && interview ? readBilanDraft(actor.userId, wid, aid) : null,
    active && interview ? readBilanVersions(actor.userId, wid, aid) : [],
    active && overview ? athleteWeekReview(actor.userId, wid, aid, pastMonday, goalToday) : null,
    // D-075 : d’où viennent les chiffres de la fiche, et depuis quand.
    active && progress ? athleteMeasureFacts(actor.userId, wid, aid, goalToday, a.timeZone) : null,
    progress ? strengthHistory(actor.userId, wid, aid) : [],
    progress ? readPerformances(actor.userId, wid, aid) : [],
    active && progress ? readGoalDecisions(actor.userId, wid, aid) : [],
    progress ? readAthleteReferenceDetails(actor.userId, wid, aid) : null,
    // Suivi de l’entraînement (D-037) : semaines du fuseau de l’élève.
    active && progress ? athleteStats(actor.userId, wid, aid, addDays(weekStart(goalToday), -7 * (weeks - 1)), addDays(weekStart(goalToday), 6), goalToday) : null,
    // Point de la semaine (décision 2026-12-08-point-de-la-semaine), activité par sport (D-220), score d’endurance (D-238).
    active && progress ? athleteCheckins(actor.userId, wid, aid) : null,
    active && progress ? athleteActivities(actor.userId, wid, aid, goalToday) : null,
    active && progress ? athleteScore(actor.userId, wid, aid, goalToday) : null,
    overview ? coachWeek(actor.userId, wid, aid, days[0]!, days[6]!) : [],
    overview ? dayFlags(actor.userId, wid, aid, days[0]!, days[6]!) : [],
    overview ? weekRaces(actor.userId, wid, aid, days[0]!, days[6]!) : [],
    // D-269 : tout ce qui attend d’être publié à partir de cette semaine (« tout le programme »).
    overview ? athleteDraftsFrom(actor.userId, wid, aid, weekStart(goalToday), PUBLISH_BATCH_MAX + 1) : [],
    // Décision 2026-12-08-journal-ia : les changements faits avec l’IA, annulables 7 jours, en tête de l’aperçu.
    overview ? aiJournal(actor.userId, wid, aid) : [],
  ]);
  // Comme au calendrier : une séance annulée jamais publiée n’a rien à montrer (D-063).
  const workouts = week.filter((w) => !(w.canceled && (w.publishedRevision === null || w.status === 'published'))); // supprimée : hors du calendrier (décision 2026-12-13-supprimer-seance)
  // D-280 : la VMA que donne le chrono du bilan (marathon ramené au semi), rappelée tant qu’aucune n’est fixée.
  const bilanVma = profile ? bilanEstimates(profile).vmaKmh : null;
  // Décision 2026-12-30-bilan-approfondi : « Pour aller plus loin », lu pour l’onglet Bilan et pour la faisabilité (courses déjà faites).
  const background = profile ? await readAthleteBackground(actor.userId, wid, aid, profile) : null;
  const toDig = profile && background && interview ? interviewPoints(profileAnswers(profile), background.answers, goalToday) : [];
  const shownDraft = profile ? null : bilanDraft;
  // Si la semaine dernière est trop mince, la semaine en cours (séances déjà passées) prend le relais.
  const thisReview = lastReview?.status === 'insufficient' ? await athleteWeekReview(actor.userId, wid, aid, weekStart(goalToday), goalToday) : null;
  const current = thisReview?.status === 'ok';
  const review = current ? thisReview : lastReview;
  const lastMonday = current ? weekStart(goalToday) : pastMonday;
  const freshness = measures ? measureFreshness(measures, goalToday) : null;
  // CE-P-07 (D-057) : faisabilité du prochain objectif daté (sinon de la course déclarée dans le bilan).
  const goalCandidate = file.goals.filter((g) => g.state === 'planned' && g.targetDate && g.targetDate > goalToday).sort((x, y) => (x.targetDate! < y.targetDate! ? -1 : 1))[0]
    ?? (profile?.nextEventDate && profile.nextEventDate > goalToday ? { title: profile.nextEventName ?? 'Prochaine course', sport: profile.sport, targetDate: profile.nextEventDate } : null);
  // Passif (D-058) : ce que l’élève a vraiment fait ces 6 dernières semaines, sa régularité réelle et ses objectifs atteints.
  const past = progress && profile && goalCandidate ? await athleteStats(actor.userId, wid, aid, addDays(goalToday, -41), goalToday, goalToday) : null;
  // D-096 (M4) : progression des charges, exercice par exercice.
  const loads = loadProgress(history);
  const done = (past?.history ?? []).filter((r) => !r.canceled && (r.state === 'completed' || r.state === 'partial'));
  const last4 = (past?.history ?? []).filter((r) => !r.canceled && r.localDate > addDays(goalToday, -28));
  const achievedKm = Math.max(
    ...file.goals.filter((g) => g.state === 'achieved' && goalCandidate && g.sport === goalCandidate.sport).map((g) => distanceFromTitle(g.title) ?? 0),
    ...performances.filter((x) => goalCandidate && x.sport === goalCandidate.sport && x.kind === 'race').map((x) => x.distanceM / 1000),
    (goalCandidate && longestPastRace(background?.answers ?? null, goalCandidate.sport)) ?? 0,
  ) || null;
  const feasibility = progress && profile && goalCandidate ? {
    title: goalCandidate.title,
    goalId: 'id' in goalCandidate ? (goalCandidate.id as string) : null,
    input: {
      sport: goalCandidate.sport, distanceKm: distanceFromTitle(goalCandidate.title) ?? (goalCandidate.targetDate === profile.nextEventDate ? background?.answers.goalKm : null) ?? DEFAULT_GOAL_KM[goalCandidate.sport], eventDate: goalCandidate.targetDate!,
      targetSeconds: chronoFromTitle(goalCandidate.title), level: profile.level, practiceStatus: profile.practiceStatus, longestRecent: profile.longestRecent,
      weeklySessions: profile.weeklySessions, weeklyHours: profile.weeklyHours, today: goalToday,
      history: {
        experience: profile.experience, breakLength: profile.breakLength, resumedSince: profile.resumedSince,
        recentLongestDoneMin: done.reduce((m, r) => Math.max(m, Math.round((r.doneSeconds ?? (r.state === 'completed' ? r.plannedSeconds ?? 0 : 0)) / 60)), 0) || null,
        regularity: last4.length ? { due: last4.length, done: last4.filter((r) => r.state === 'completed' || r.state === 'partial').length } : null,
        achievedKm,
      },
    },
  } : null;
  const feasibilityStatus = feasibility ? assessGoal(feasibility.input).status : null;
  const bilanDraftDone = shownDraft ? bilanCompletion(deriveBilan(shownDraft.answers)) : null;
  const first = a.name.split(' ')[0] ?? a.name;
  const base = `/coach/${wid}`;
  const back = safeFrom(from, wid);
  const attention = attentionOf(a.todo, drop, a.heavyReviews, today);
  const toRelaunch = drop?.relance && drop.relance !== 'bravo' && !drop.waitingSince ? drop : null;
  const sports = [...new Set([...(a.sport ? [a.sport] : []), ...a.levels.map((l) => l.sport)])] as Sport[];
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ onglet: tab, from: from ?? '', periode: periode ?? '', ...extra }).filter(([, v]) => v) as [string, string][]);
    return `${base}/athletes/${aid}${q.size ? `?${q}` : ''}`;
  };
  const weekHref = (m: string) => `${keep({ onglet: '', semaine: m })}#sa-semaine`;
  const periodHref = (n: number) => `${keep({ periode: String(n), onglet: 'progression' })}#suivi`;
  // D-183 : un lien de tâche vers ce dossier reste sur la page si sa section est dans l’onglet ouvert (simple ancre),
  // sinon il ouvre l’onglet de la section (« Confirmer le bilan » → onglet Bilan).
  const here = (link: string | null | undefined): string | null => {
    if (!link?.startsWith(`${base}/athletes/${aid}`)) return link ?? null;
    const section = link.includes('#') ? link.split('#')[1]! : '';
    const target = section ? athleteFileTab(section) : 'apercu';
    // Pas encore de rendez-vous : l’appel se planifie dans la ligne même (« Planifier »).
    if (section === 'rdv' && overview && !file.appointments.length) return null;
    if (target === tab) return section ? `#${section}` : null;
    return `${keep({ onglet: target === 'apercu' ? '' : target })}${section ? `#${section}` : ''}`;
  };
  // Décision 2026-12-30-supprimer-un-eleve : « Supprimer définitivement » ouvre la confirmation de l’onglet Données.
  const eraseHref = `${keep({ onglet: 'donnees', effacer: '1' })}#donnees`;
  const n = notice ? NOTICES[notice] : null;
  const self = { id: a.id, name: a.name, timeZone: a.timeZone };

  return (
    <Stack gap={6}>
      {/* Au téléphone, la flèche de l’en-tête fait déjà ce retour. */}
      <Cluster className="ds-hide-narrow"><LinkButton href={back} variant="ghost" size="sm" icon="chevronLeft">{back.includes('/planning') ? 'Accueil' : 'Élèves'}</LinkButton></Cluster>
      {n ? <Banner tone="success" title={n.title}>{n.text}</Banner> : null}
      {awaiting.map((g) => (
        <Banner key={g.id} tone="coach" title="Prochaine étape"
          action={<LinkButton href={`${base}/athletes/${aid}/programme?objectif=${g.id}`} size="sm" variant="primary" icon="calendar">Générer le programme</LinkButton>}>
          L’objectif « {g.title} » est validé. Génère le programme qui permet de l’atteindre : tu relis les risques, rien n’est publié.
        </Banner>
      ))}

      <DossierHead wid={wid} athlete={self} first={first} today={today} owner={owner} eraseHref={eraseHref}>
        <Cluster gap={2}>
          {active ? null : <Badge>{INVITE_LABEL[a.invite ?? 'none']}</Badge>}
          {attention.level === 'À jour' ? null : <Badge tone={ATTENTION_TONE[attention.level]} dot>{attention.level}</Badge>}
          <Text as="span" size="sm" muted>{[
            a.sport ?? a.sessionSport ? SPORT_LABELS[(a.sport ?? a.sessionSport)!] : null,
            a.levels.find((l) => l.sport === a.sport) ? LEVEL_LABELS[a.levels.find((l) => l.sport === a.sport)!.level].label : a.declaredLevel ? `${LEVEL_LABELS[a.declaredLevel].label} (déclaré)` : null,
            a.timeZone === tz ? null : `heure de ${a.timeZone.split('/').at(-1)!.replace(/_/g, ' ')}`,
          ].filter(Boolean).join(' · ')}</Text>
          {a.nextGoal || a.regularity.pct !== null ? (
            <div className={s.keyFacts}>
              {a.nextGoal ? <span><Icon name="flag" size={14} /><span className={s.goalTitle}>{a.nextGoal.title}</span>{a.nextGoal.targetDate ? <strong title={formatLongDate(a.nextGoal.targetDate)}>J-{daysUntil(goalToday, a.nextGoal.targetDate)}</strong> : null}</span> : null}
              {a.regularity.pct !== null ? <span title={`${a.regularity.done} séances faites sur ${a.regularity.due} en 4 semaines`}><Icon name="chart" size={14} />Régularité <strong>{a.regularity.pct} %</strong></span> : null}
            </div>
          ) : null}
        </Cluster>
      </DossierHead>

      {/* Onglets soulignés : ils défilent sur téléphone au lieu d’élargir la page. */}
      <SectionTabFromHash current={tab} />
      <SectionTabs label={`Fiche de ${first}`} items={TABS.filter((t) => t.k !== 'donnees' || owner).map((t) => ({ href: keep({ onglet: t.k === 'apercu' ? '' : t.k }), label: t.label, current: tab === t.k }))} />

      {tab === 'apercu' ? (
        <Stack gap={6}>
          {a.state === 'invited' ? (
            <Section id="inv" title={`Accès de ${first}`}>
              {!inv ? <Text>Fiche seule : {first} n’a pas encore reçu d’invitation.</Text> : null}
              {inv?.state === 'pending' ? <Text>Lien créé le {fmt(inv.createdAt, tz)}, valable jusqu’au {fmt(inv.expiresAt, tz)}. {first} doit créer son compte avec l’adresse saisie pour l’invitation. Lien perdu ? Crée un nouveau lien ci-dessous : l’ancien cessera de fonctionner.</Text> : null}
              {inv?.state === 'expired' ? <Banner tone="warning" title="Lien expiré">Le dernier lien a expiré le {fmt(inv.expiresAt, tz)}. Crée-en un nouveau.</Banner> : null}
              {inv?.state === 'revoked' ? <Text>Le dernier lien a été annulé.</Text> : null}
              <Text size="sm" muted>Tu peux préparer et publier ses séances dès maintenant : {first} y aura accès en rejoignant ton espace.</Text>
              <ResendInvitation wid={wid} aid={aid} name={first} label={inv ? 'Créer un nouveau lien' : `Inviter ${first}`} />
              {inv?.state === 'pending' && owner ? <RevokeInvitation wid={wid} aid={aid} iid={inv.id} /> : null}
            </Section>
          ) : null}

          <AiJournal wid={wid} aid={aid} first={first} entries={journal} timeZone={tz} />

          {/* D-256 : la semaine de l’élève d’un coup d’œil, modifiable comme au calendrier (glisser, déplacer, ajouter). */}
          <Stack as="section" gap={3} id="sa-semaine" aria-labelledby="sa-semaine-title">
            <Cluster between gap={2}>
              <Heading level={2} size={4} id="sa-semaine-title" className="ds-hide-narrow">Semaine de {first}</Heading>
              {/* Au téléphone : seulement la semaine entre les flèches ; calendrier et course sont sous « Séances ». */}
              <Cluster gap={2} nowrap>
                {/* D-269 : la semaine affichée entre les flèches ; « Revenir à cette semaine » à part, depuis une autre semaine. */}
                <WeekNav monday={monday} today={goalToday} href={weekHref} size="sm" />
                <Link href={`${base}/calendar?athlete=${aid}&week=${monday}`} className="ds-hide-narrow">Calendrier</Link>
                <span className="ds-hide-narrow"><AddRace wid={wid} aid={aid} sport={a.sport} weekParam="semaine" compact /></span>
              </Cluster>
            </Cluster>
            {/* Les mêmes pastilles que sur la page Élèves, pour la semaine affichée : seules comptent les séances publiées, non annulées. */}
            <WeekDotsLine today={goalToday} week={weekDots(goalToday, workouts.filter((w) => w.publishedRevision !== null && !w.canceled).map((w) => ({ localDate: w.localDate, state: w.feedback?.state ?? null })), { monday })} />
            {/* D-269 : publier la semaine affichée ou tout le programme, là où le coach regarde. */}
            <PublishDrafts wid={wid} athleteId={aid} first={first} joined={active} programCapped={pending.length > PUBLISH_BATCH_MAX} program={pending.slice(0, PUBLISH_BATCH_MAX)}
              week={workouts.filter((w) => w.status !== 'published').map((w) => ({ id: w.id, revision: w.workingRevision, title: w.title, localDate: w.localDate, changed: w.status === 'changed', canceled: w.canceled }))} />
            <WeekGrid wid={wid} aid={aid} first={first} joined={active} days={days} workouts={workouts} today={goalToday} tourDay="" flagged={flags} races={races} sport={a.sport} />
            {/* Décision 2026-12-30-programme-vue-ensemble : de la semaine à tout le programme. */}
            <Cluster><LinkButton href={`${base}/athletes/${aid}/ensemble`} size="sm" icon="chart">Voir tout son programme</LinkButton></Cluster>
          </Stack>

          <div className={s.overview}>
            <div className={s.column}>
              <Section id="todo" title="À faire">
                {toRelaunch ? <ul className={s.plain}><RelanceRow wid={wid} solo startOpen={relancer === '1'}
                  item={{ athleteId: aid, name: a.name, first, status: toRelaunch.status, reason: toRelaunch.reason, relance: toRelaunch.relance, draft: toRelaunch.draft, waitingSince: toRelaunch.waitingSince, workoutId: toRelaunch.workout?.id ?? null }} /></ul> : null}
                {a.todo.length ? (
                  <Stack as="ul" gap={2}>
                    {a.todo.map((t) => (
                      <TaskItem key={t.key} wid={wid} today={today} timeZone={a.timeZone} solo
                        task={taskView({ ...t, athlete: t.athlete ?? self }, today, { athleteHref: null, link: here(t.link) })} />
                    ))}
                  </Stack>
                ) : toRelaunch ? null : <Text muted>Rien à faire pour {first}.</Text>}
              </Section>

              {file.appointments.length ? (
                <Section id="rdv" title="Rendez-vous">
                  <ul className={s.list}>
                    {file.appointments.map((p) => {
                      const local = utcToLocal(new Date(p.startsAt), p.timeZone);
                      return (
                        <li key={p.id}>
                          <Stack gap={1} className={s.grow}>
                            <Cluster gap={2}><Text strong>{formatWeekday(local.date)} {formatShortDate(local.date)} à {local.time}</Text><Badge tone={p.status === 'planned' ? 'info' : 'neutral'}>{APPOINTMENT_STATUS_LABELS[p.status]}</Badge></Cluster>
                            <Text size="sm">{p.title} · {APPOINTMENT_KIND_LABELS[p.kind]}, {p.durationMin} min{p.timeZone === tz ? null : <Text as="span" size="sm" muted> ({p.timeZone.replace(/_/g, ' ')})</Text>}</Text>
                            {p.videoUrl && p.status === 'planned' ? <a href={p.videoUrl} target="_blank" rel="noopener noreferrer">Lien de visio</a> : null}
                            {p.prepNotes ? <Text size="sm" muted>Préparation : {p.prepNotes}</Text> : null}
                            {p.report ? <Text size="sm" prose>Compte rendu : {p.report}</Text> : null}
                          </Stack>
                          {p.status !== 'canceled' ? (
                            <Cluster gap={2}>
                              <AppointmentReport wid={wid} id={p.id} revision={p.revision} report={p.report} />
                              {p.status === 'planned' ? <ActionButton method="PATCH" url={`/api/v1/workspaces/${wid}/appointments/${p.id}`} body={{ expectedRevision: p.revision, status: 'canceled', notify: true }} confirm={`Annuler ce rendez-vous ? ${first} sera prévenu·e dans la conversation.`}>Annuler</ActionButton> : null}
                            </Cluster>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </Section>
              ) : null}
            </div>

            <div className={s.column}>
              {/* D-230 : sans assez de séances publiées, la semaine dernière n’a rien à dire. */}
              {review && review.status !== 'insufficient' ? (
                <Section id="semaine" title={current ? 'Cette semaine, jusqu’à hier' : 'Semaine dernière'}
                  aside={<Text size="sm" muted>{current ? `depuis le ${formatShortDate(lastMonday)}` : `${formatShortDate(lastMonday)} – ${formatShortDate(addDays(lastMonday, 6))}`}</Text>}>
                  <WeekReviewCard review={review} wid={wid} aid={aid} first={first} />
                </Section>
              ) : null}

              {file.recentFeedback.length ? (
                <Section id="fb" title="Derniers retours">
                  <ul className={s.feedback}>
                    {file.recentFeedback.map((f) => (
                      <li key={f.workoutId}>
                        <Link href={`${base}/athletes/${aid}/workouts/${f.workoutId}`}>
                          <span className={s.fbDate}>{formatShortDate(f.localDate)}</span>
                          <span className={s.fbTitle}>{f.title}</span>
                          <span className={s.fbState}>{RESULT_STATE_LABELS[f.state as ResultState]}{f.rpe !== null ? ` · ${f.rpe}/10` : ''}</span>
                          {f.reviewed ? null : <Badge tone="signal" dot>À traiter</Badge>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}

              {file.allTeams.length ? <Section id="groups" title="Groupes"><TeamMembership wid={wid} aid={aid} teams={a.teams} all={file.allTeams} /></Section> : null}
            </div>
          </div>
        </Stack>
      ) : null}

      {/* 30 décembre 2026 : une colonne de neuf blocs (six écrans de téléphone) rangée en rayons, un sujet à la fois. */}
      {tab === 'progression' ? (
        <Shelves label={`Progression de ${first}`} tabs={[
          { id: 'entrainement', label: 'Entraînement', panel: (
            <div className={`${s.grid} ${s.dash}`}>
              {/* D-282 : le volume d’abord, comme chez l’élève. */}
              <div className={s.column}>
                {acts ? (
                  <Section id="activite" title="Activité par sport">
                    <ActivityChart acts={acts} today={goalToday} you={false} />
                  </Section>
                ) : null}
                {score ? (
                  <Section id="score" title={scoreTitle(score.kind, false)} aside={<Text size="sm" muted>Visible par {first}</Text>}>
                    <EnduranceScoreCard data={score} you={false} />
                  </Section>
                ) : null}
              </div>
              <div className={s.column}>
                {stats ? (
                  <Card as="section" pad={5} className={s.anchor} aria-labelledby="suivi-title" id="suivi">
                    <Stack gap={4}>
                      {freshness?.stale ? <Text size="sm" tone="danger">{freshness.lines.at(-1)}</Text> : null}
                      <StatsPanel s={stats.summary} delta={stats.delta} trend={stats.trend} weeks={weeks} periodHref={periodHref} you={false} sources={freshness?.lines.slice(0, 2)} />
                      <HistoryTable rows={stats.history} weeks={weeks} href={(sid) => `${base}/athletes/${aid}/workouts/${sid}`} />
                    </Stack>
                  </Card>
                ) : <EmptyState icon="chart" title="Pas encore de suivi">Le suivi apparaîtra quand {first} aura rejoint l’espace et fait ses premières séances.</EmptyState>}
                {loads.length ? (
                  <Section id="charges" title="Charges en musculation">
                    <LoadProgress series={loads} limit={12} />
                  </Section>
                ) : null}
              </div>
            </div>
          ) },
          { id: 'objectifs', label: 'Objectifs', panel: (
            <div className={s.grid}>
              <div className={s.column}>
                <Section id="goals" title="Objectifs" aside={<Text size="sm" muted>Visibles par {first}</Text>}>
                  {file.goals.length ? (
                    <ul className={s.list}>
                      {file.goals.map((g) => (
                        <li key={g.id}>
                          <Stack gap={1} className={s.grow}>
                            <Cluster gap={2}>
                              <Text strong>{g.title}</Text>
                              <Badge tone={g.state === 'planned' ? 'info' : 'neutral'}>{GOAL_STATE_LABELS[g.state]}</Badge>
                              {goalDecisions.some((d) => d.goalId === g.id) ? <Badge tone="success">Validé par toi</Badge> : null}
                            </Cluster>
                            <Text size="sm" muted>{SPORT_LABELS[g.sport]}{g.targetDate ? ` · ${formatLongDate(g.targetDate).toLowerCase()}` : ''}</Text>
                          </Stack>
                          {g.state === 'planned' ? (
                            <Cluster gap={1}>
                              {goalDecisions.some((d) => d.goalId === g.id) ? <LinkButton href={`${base}/athletes/${aid}/programme?objectif=${g.id}`} size="sm" icon="calendar">Programme</LinkButton> : null}
                              <ActionButton method="PATCH" url={`/api/v1/workspaces/${wid}/athletes/${aid}/goals/${g.id}`} body={{ state: 'achieved' }}>Atteint</ActionButton>
                              <ActionButton method="PATCH" url={`/api/v1/workspaces/${wid}/athletes/${aid}/goals/${g.id}`} body={{ state: 'canceled' }} confirm="Marquer cet objectif comme abandonné ?">Abandonné</ActionButton>
                            </Cluster>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : <Text muted>Aucun objectif enregistré.{profile?.mainGoal ? ` ${first} a écrit : « ${profile.mainGoal} »` : ''}</Text>}
                  <GoalForm wid={wid} aid={aid} sport={a.sport} />
                </Section>
                {feasibility ? (
                  <Section id="faisabilite" title={`Faisabilité · ${feasibility.title}`} aside={<Badge tone={FEASIBILITY_TONE[feasibilityStatus!]} dot>{FEASIBILITY_LABELS[feasibilityStatus!]}</Badge>}>
                    <Disclosure summary="Voir le détail, les solutions et décider">
                      <FeasibilityPanel wid={wid} aid={aid} first={first} goalTitle={feasibility.title} goalId={feasibility.goalId} initial={feasibility.input}
                        decision={goalDecisions.find((d) => d.goalId === feasibility.goalId) ?? null} performances={performances} />
                    </Disclosure>
                  </Section>
                ) : null}
              </div>
              <div className={s.column}>
                <Section id="levels" title="Niveau par sport">
                  {sports.length ? sports.map((x) => (
                    <LevelConfirm key={x} wid={wid} aid={aid} sport={x} first={first} declared={a.sport === x ? a.declaredLevel : null} confirmed={a.levels.find((l) => l.sport === x)?.level ?? null} />
                  )) : <Text muted>Le niveau s’affichera quand {first} aura rempli son profil sportif.</Text>}
                </Section>
                <Section id="resultats" title="Résultats de référence">
                  <PerformancesPanel wid={wid} aid={aid} first={first} sport={a.sport} items={performances} today={goalToday} vmaKmh={refs?.vmaKmh ?? null} />
                </Section>
              </div>
            </div>
          ) },
          ...(refs ? [{ id: 'reperes', label: 'Repères', panel: (
            <Section id="refs" title="Repères d’entraînement">
              {/* D-270, D-279 : les quatre façons de trouver la VMA (test, course récente, entraînements, à la main),
                  ouvertes d’office sans VMA (le lien « Renseigner la VMA » de l’éditeur de séance arrive ici), repliées sinon. */}
              {active && usesVma(a.sport) ? (
                <Disclosure open={refs.vmaKmh === null}
                  summary={refs.vmaKmh === null ? `Pas encore de VMA${bilanVma ? ` (≈ ${String(bilanVma).replace('.', ',')} km/h d’après son bilan)` : ''} : planifier un test ou la déduire de ses performances`
                    : 'Mettre à jour la VMA : planifier un test ou la déduire de ses performances'}>
                  <VmaPanel wid={wid} aid={aid} first={first} />
                </Disclosure>
              ) : null}
              {/* Audit par l’usage : le tableau d’allures que les coachs de course connaissent, calculé depuis la VMA validée. */}
              {paceTable(refs.vmaKmh).length ? (
                <Disclosure summary={`Tableau d’allures de ${first} · VMA ${String(refs.vmaKmh).replace('.', ',')} km/h`}>
                  <DataTable caption={`Temps de passage de ${first} selon le pourcentage de VMA`}
                    head={['% VMA', 'Allure', ...PACE_TABLE_DISTANCES_M.map((m) => (m === 1000 ? '1 km' : `${m} m`))]}
                    rows={paceTable(refs.vmaKmh).map((r) => ({ key: String(r.percent), cells: [`${r.percent} %`, `${formatSplit(r.secPerKm)} /km`, ...r.splits.map(formatSplit)] }))} />
                </Disclosure>
              ) : null}
              <ReferencesForm key={`${refs.vmaKmh ?? 'sans'}-${refs.ftpW ?? ''}-${refs.cssSecPer100 ?? ''}`} wid={wid} aid={aid} first={first} vmaKmh={refs.vmaKmh} ftpW={refs.ftpW} cssSecPer100={refs.cssSecPer100}
                estimate={profile ? bilanEstimates(profile) : null} estimateFrom={profile ? describeReference(profile) : null}
                origins={{ vma: refs.vma, ftp: refs.ftp, css: refs.css }} />
            </Section>
          ) }] : []),
          ...(checkins || (aiOn && active) ? [{ id: 'points', label: 'Bilans réguliers', panel: (
            <div className={s.grid}>
              {/* Décision 2026-12-08-bilan-du-mois : le bilan du mois rédigé par l’IA dans ta voix, envoyé par toi seulement. */}
              {aiOn && active ? (
                <Section id="bilan-du-mois" title="Bilan du mois">
                  <MonthReport wid={wid} aid={aid} first={first} months={reportMonths(goalToday)} />
                </Section>
              ) : null}
              {checkins ? (
                <Section id="point-semaine" title="Point de la semaine" aside={checkins.enabled ? <Badge tone="success">Activé</Badge> : null}>
                  <CheckinPanel wid={wid} aid={aid} first={first} enabled={checkins.enabled} list={checkins.list} />
                </Section>
              ) : null}
            </div>
          ) }] : []),
        ]} />
      ) : null}

      {tab === 'bilan' ? (
        <Stack gap={6}>
        {/* Décision 2026-12-30-bilan-approfondi : ce qu’il y a à creuser avant d’appeler, puis les réponses. */}
        {toDig.length ? <Section id="a-creuser" title={`À creuser avec ${first}`}><InterviewPoints points={toDig} /></Section> : null}
        <Section id="bilan" title="Bilan" aside={(
          <Cluster gap={2}>
            <Badge tone={profile?.status === 'confirmed' ? 'success' : profile ? 'warning' : 'neutral'}>{BILAN_STATUS_LABELS[profile ? profile.status : shownDraft ? 'draft' : 'none']}</Badge>
            {active ? <LinkButton href={`${base}/athletes/${aid}/bilan`} size="sm" icon="edit">{profile ? 'Compléter en entretien' : 'Remplir en entretien'}</LinkButton> : null}
          </Cluster>
        )}>
          {!active ? <Text muted>Le bilan sera disponible quand {first} aura rejoint l’espace.</Text> : profile ? (
            <Stack gap={4}>
              <Facts items={([
                ['sport', profile.otherSports.length ? 'Sport principal' : 'Sport', SPORT_LABELS[profile.sport]],
                ['otherSports', 'Autres sports', profile.otherSports.length ? profile.otherSports.map((x) => SPORT_LABELS[x]).join(', ') : null],
                ['strengthFocus', 'Musculation : à travailler', profile.strengthFocus.length ? profile.strengthFocus.map((x) => STRENGTH_FOCUS_LABELS[x]).join(', ') : null],
                ['trainingPlaces', 'Musculation : où', profile.trainingPlaces.length ? profile.trainingPlaces.map((x) => TRAINING_PLACE_LABELS[x]).join(', ') : null],
                ['practiceStatus', 'Situation', profile.practiceStatus ? PRACTICE_STATUS_LABELS[profile.practiceStatus] : null],
                ['experience', 'Pratique régulière', EXPERIENCE_LABELS[profile.experience]],
                ['breakLength', 'Durée de l’arrêt', profile.breakLength ? BREAK_LENGTH_LABELS[profile.breakLength] : null],
                ['resumedSince', 'Reprise', profile.resumedSince ? RESUMED_SINCE_LABELS[profile.resumedSince] : null],
                ['weeklySessions', 'Séances par semaine (4 dernières sem.)', WEEKLY_SESSIONS_LABELS[profile.weeklySessions]],
                ['recentHours', 'Temps par semaine (4 dernières sem.)', profile.recentHours ? RECENT_HOURS_LABELS[profile.recentHours] : null],
                ['longestRecent', 'Plus longue sortie récente', profile.longestRecent ? LONGEST_RECENT_LABELS[profile.longestRecent] : null],
                ['refRunDistance', 'Repère récent', describeReference(profile)],
                ['level', 'Niveau', LEVEL_LABELS[profile.level].label],
                ['weeklyHours', 'Volume possible par semaine', profile.weeklyHours ? WEEKLY_HOURS_LABELS[profile.weeklyHours] : 'Non précisé'],
                ['availableDays', 'Jours disponibles', profile.availableDays.length ? profile.availableDays.map((d) => DAY_LABELS[d - 1]).join(' ') : 'Non précisés'],
                ['weekdayMinutes', 'Temps pour une séance en semaine', profile.weekdayMinutes ? WEEKDAY_MINUTES_LABELS[profile.weekdayMinutes] : null],
                ['preferredTime', 'Moment préféré', profile.preferredTime ? PREFERRED_TIME_LABELS[profile.preferredTime] : null],
                ['longDay', 'Jour de la séance longue', profile.longDay ? DAY_LABELS[profile.longDay - 1] ?? null : null],
                ['equipment', 'Matériel', profile.equipment.length ? profile.equipment.map((e) => EQUIPMENT_LABELS[e]).join(', ') : null],
                ['practicalConstraints', 'Contraintes', profile.practicalConstraints],
                ['weekendMinutes', 'Temps le week-end (séance longue)', profile.weekendMinutes ? WEEKEND_MINUTES_LABELS[profile.weekendMinutes] : null],
                ['intervalsTaste', 'Fractionné', profile.intervalsTaste ? INTERVALS_TASTE_LABELS[profile.intervalsTaste] : null],
                ['commitment', 'Investissement', profile.commitment ? `${COMMITMENT_LABELS[profile.commitment]} · ${COMMITMENT_HINTS[profile.commitment].toLowerCase()}` : null],
              ] as const).filter(([, , v]) => v !== null).map(([f, label, v]) => ({
                label, value: <>{v}{profile.sources[f] === 'interview' ? <> <Badge>Entretien</Badge></> : null}</>,
              }))} />
              <Stack gap={1}>
                <Text strong>Objectif {(profile.sources.goalKind ?? profile.sources.mainGoal) === 'interview' ? <Badge>Entretien</Badge> : 'déclaré'}</Text>
                {/* D-244 : objectif guidé en une ligne, puis les précisions de l’élève. */}
                {profile.goalKind ? <Text>{GOAL_KIND_LABELS[profile.goalKind]} : {describeGoal(profile) ?? 'à préciser'}</Text> : null}
                {profile.mainGoal ? <Text prose>{profile.goalKind ? `Précisions : ${profile.mainGoal}` : profile.mainGoal}</Text> : !profile.goalKind ? <Text prose>Non précisé.</Text> : null}
                {!profile.goalKind && (profile.nextEventName || profile.nextEventDate) ? <Text size="sm">Prochaine course : {profile.nextEventName ?? 'Sans nom'}{profile.nextEventDate ? `, ${formatLongDate(profile.nextEventDate).toLowerCase()}` : ''}</Text> : null}
              </Stack>
              {profile.status === 'confirmed' ? (
                <Text size="sm" muted>Confirmé{profile.confirmedAt ? ` le ${fmt(profile.confirmedAt, tz)}` : ''}. Si {first} le modifie, il repassera « à confirmer ».</Text>
              ) : (
                <Cluster gap={2}>
                  <ActionButton method="POST" url={`/api/v1/workspaces/${wid}/athletes/${aid}/athlete-profile/confirm`} body={{ expectedRevision: profile.revision }} variant="primary" icon="check">Confirmer le bilan</ActionButton>
                  <Text as="span" size="sm" muted>Envoyé par {first} le {fmt(profile.updatedAt, tz)}.</Text>
                </Cluster>
              )}
              {bilanVersions.length > 1 ? (
                <Disclosure summary={`Historique · ${bilanVersions.length} versions`}>
                  <Stack as="ol" gap={1}>
                    {bilanVersions.map((v) => (
                      <li key={v.revision}><Text size="sm"><strong>{fmt(v.savedAt, tz)}</strong> · {v.source === 'interview' ? 'entretien' : `envoyé par ${first}`} · {v.changed.length ? `modifié : ${v.changed.map((f) => BILAN_FIELD_LABELS[f].toLowerCase()).join(', ')}` : 'première version'}</Text></li>
                    ))}
                  </Stack>
                </Disclosure>
              ) : null}
              <Text size="sm" muted>« Entretien » : réponse notée par toi.</Text>
            </Stack>
          ) : shownDraft ? (
            <Text>{first} a commencé son bilan : {bilanDraftDone!.answered} réponse{bilanDraftDone!.answered > 1 ? 's' : ''} obligatoire{bilanDraftDone!.answered > 1 ? 's' : ''} sur {bilanDraftDone!.total}, dernière réponse le {fmt(shownDraft.updatedAt, tz)}. Tu peux le terminer avec {first} pendant un appel.</Text>
          ) : <Text muted>{first} n’a pas encore commencé son bilan. Tu peux le remplir avec {first} pendant l’appel de bienvenue.</Text>}
        </Section>
        {profile ? (
          <Section id="parcours" title="Pour aller plus loin" aside={(
            <Cluster gap={2}>
              <BackgroundBadge bilan={profileAnswers(profile)} background={background} />
              <LinkButton href={`${base}/athletes/${aid}/bilan/parcours`} size="sm" icon="edit">Poser ces questions</LinkButton>
            </Cluster>
          )}>
            {background && Object.keys(background.answers).length ? (
              <BackgroundPanel wid={wid} aid={aid} bilan={profileAnswers(profile)} background={background} today={goalToday} planned={file.goals.map((g) => g.targetDate)} />
            ) : <Text muted>Courses passées, objectif, habitudes : {first} n’a pas encore répondu.</Text>}
          </Section>
        ) : null}
        </Stack>
      ) : null}

      {tab === 'notes' ? (
        <Section id="notes" title="Notes privées" aside={<Badge>Visibles par toi seul·e</Badge>}>
          {file.notes.length ? (
            <ul className={s.list}>
              {file.notes.map((x) => (
                <li key={x.id}>
                  <Stack gap={1} className={s.grow}><Text prose>{x.body}</Text><Text size="sm" muted>{fmt(x.createdAt, tz)}</Text></Stack>
                  <ActionButton method="DELETE" url={`/api/v1/workspaces/${wid}/athletes/${aid}/notes/${x.id}`} icon="trash" confirm="Effacer cette note ? Elle ne pourra pas être récupérée.">Effacer</ActionButton>
                </li>
              ))}
            </ul>
          ) : null}
          <NoteForm wid={wid} aid={aid} />
        </Section>
      ) : null}

      {tab === 'donnees' && owner ? (
        <Section id="donnees" title={`Données de ${first}`} aside={<Badge>Propriétaire</Badge>}>
          {erasure
            ? <Banner tone="warning" title="Demande d’effacement">{first} a demandé l’effacement de ses données le {fmt(erasure.createdAt, tz)}. À traiter avant le {fmt(erasure.dueAt, tz)}.</Banner>
            : <Text muted>Si {first} arrête d’être suivi·e ou te demande d’effacer ses données, tu peux tout supprimer ici : séances, retours, échanges, bilan. Son compte est supprimé s’il n’est lié à aucun autre espace.</Text>}
          <EraseAthlete wid={wid} aid={aid} name={a.name} requested={Boolean(erasure) || effacer === '1'} />
        </Section>
      ) : null}
    </Stack>
  );
}
