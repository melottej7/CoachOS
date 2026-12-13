import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  matchesReviewFilter, parseReviewFilter, reviewFilterQuery, snoozeChoices, todayIn, CHANGE_LABELS, describeBlock, DIFFICULTY_LABELS, FEELING_LABELS,
  READINESS_LABELS, READINESS_QUESTION, readinessAlert, formatDistance, formatPace, formatDuration, formatLongDate, formatShortDate, weekStart,
  RESULT_STATE_LABELS, compareToPlan, sessionView, SPORT_LABELS, formatDuration2, strengthPlan, formatRef, testProposal, zoneTestOf, ZONE_REF_LABELS,
  describeWodScore, scoredWod, wodTitle,
} from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachWorkout, openReviews, reviewItem, revisionByNumber } from '@/server/repo/coach';
import { coachContext } from '@/server/repo/context';
import { readEstimateReferences } from '@/server/commands/athlete-references';
import {
  Badge, Banner, Card, Cluster, EmptyState, Eyebrow, Facts, Heading, LinkButton, PhoneFold, SessionRows, SessionStats, SessionStrip, Stack, Stats, Text, type Fact, type StatItem,
} from '@/design';
import { StrengthLog } from '@/views/athlete/strength-log';
import { MarkReviewed, QuickReply, ReviewKeys, SnoozeReview, TestResultActions } from '@/views/coach/review-actions';
import { GestureClock } from '@/components/gesture-clock';
import s from '@/views/coach/review/review.module.css';
import { AthleteLink } from '@/views/coach/athlete-link';
import { PlanCompare } from '@/views/coach/review/plan-compare';
import { LapBlocksView } from '@/views/coach/review/lap-blocks';
import { aiEnabled } from '@/server/ai/settings';

export const metadata = { title: 'Retour' };

/** D-260 : d’où viennent les activités jointes (montre, Strava ou les deux). */
const activitySources = (list: { format: string }[]) => {
  const strava = list.some((a) => a.format === 'strava');
  const files = list.some((a) => a.format !== 'strava');
  return strava && files ? 'de sa montre et de Strava' : strava ? 'de son compte Strava' : 'de sa montre';
};

/**
 * X11/X17, refonte Chrono (D-145) : prévu (version observée) face au réalisé, puis traitement ; au clavier (T, R, J).
 * Le contexte d’origine (file filtrée ou calendrier) est conservé.
 */
export default async function ReviewDetail({ params, searchParams }: { params: Promise<{ wid: string; rid: string }>; searchParams: Promise<{ from?: string; notice?: string; eleve?: string; groupe?: string; seulement?: string }> }) {
  const { wid, rid } = await params;
  const sp = await searchParams;
  const { from, notice } = sp;
  // C09-08 (D-082) : le filtre de la file reste actif au retour du détail et pour le retour suivant.
  const filter = parseReviewFilter(sp);
  const fq = reviewFilterQuery(filter);
  const keep = (extra: string) => { const x = [fq.slice(1), extra].filter(Boolean).join('&'); return x ? `?${x}` : ''; };
  const actor = await requireActor();
  const [item, ctx] = await Promise.all([reviewItem(actor.userId, wid, rid), coachContext(actor.userId, wid)]);
  if (!item || !ctx) notFound();
  const base = `/coach/${wid}`;
  const w = item.workoutId ? await coachWorkout(actor.userId, wid, item.athleteId, item.workoutId) : null;
  const first = item.athleteName.split(' ')[0] ?? item.athleteName;
  const queueHref = `${base}/review${fq}`;
  const calendarHref = w ? `${base}/calendar?athlete=${item.athleteId}&week=${weekStart(w.working.localDate)}` : queueHref;
  // Ouvert depuis la conversation : le retour ramène au fil de l’élève, sans enchaîner sur la file.
  const threadHref = `${base}/messages/${item.athleteId}`;
  const local = from === 'calendar' || from === 'messages';
  const back = from === 'calendar' ? { href: calendarHref, label: `Séances de ${item.athleteName}` }
    : from === 'messages' ? { href: threadHref, label: `Conversation avec ${first}` }
    : { href: queueHref, label: 'Retours à traiter' };

  if (!w || !w.feedback) {
    // C09-04 : expliquer l’indisponibilité plutôt qu’un écran vide.
    return (
      <Stack gap={6}>
        <Cluster><LinkButton href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</LinkButton></Cluster>
        <EmptyState icon="alert" title="Retour indisponible">La séance ou le retour source n’est plus accessible (dossier archivé, affectation retirée ou donnée effacée).</EmptyState>
      </Stack>
    );
  }
  const fb = w.feedback;
  const [est, observed, queue] = await Promise.all([
    readEstimateReferences(actor.userId, wid, item.athleteId), // D-266
    revisionByNumber(actor.userId, wid, item.athleteId, w.id, fb.observedRevision),
    openReviews(actor.userId, wid),
  ]);
  const current = w.published;
  const next = queue.find((r) => r.id !== rid && matchesReviewFilter(r, filter));
  // Bilan produit (fluidité) : depuis la file, « Marquer comme traité » enchaîne sur le retour suivant (un toucher de moins).
  const after = next && !local
    ? `${base}/review/${next.id}${keep('notice=enchaine')}`
    : `${base}/review/${rid}${keep(`notice=reviewed${from ? `&from=${from}` : ''}`)}`;
  const tz = ctx.workspace.timeZone;
  // D-202 : après une réponse, le retour est traité ; on enchaîne sur le suivant comme après « Marquer comme traité ».
  const afterReply = next && !local
    ? `${base}/review/${next.id}${keep('notice=repondu-suivant')}`
    : `${base}/review/${rid}${keep(`notice=repondu${from ? `&from=${from}` : ''}`)}`;
  const snoozeAfter = from === 'calendar' ? calendarHref : from === 'messages' ? threadHref : `${base}/review${keep('notice=snoozed')}`;
  const done = fb.reviewedAt !== null;
  const refs = est.refs;
  const view = observed ? sessionView(observed.intervals, observed.sport, refs, observed.durationSeconds, est.estimate) : null;
  // D-090, D-263 : résultat d’un test (« Test 5 km », 6 minutes, 20 minutes à vélo, 400 m puis 200 m).
  const zt = observed && (fb.state === 'completed' || fb.state === 'partial') ? zoneTestOf(observed.title, observed.sport, observed.intervals) : null;
  const measured = zt?.kind === 'vma6' ? fb.testMeters : zt?.kind === 'ftp20' ? fb.testWatts : zt ? fb.testSeconds : null;
  const wodOf = observed ? scoredWod(observed.intervals) : null;
  const proposal = zt && observed && measured ? testProposal(zt, observed.sport, { seconds: fb.testSeconds, meters: fb.testMeters, watts: fb.testWatts, seconds200: fb.testSeconds200 }) : null;
  const nowRef = proposal ? (proposal.ref === 'vma' ? refs?.vmaKmh : proposal.ref === 'ftp' ? refs?.ftpW : refs?.cssSecPer100) ?? null : null;
  const perf = !zt || !measured ? null
    : zt.kind === 'vma6' ? { meters: fb.testMeters!, seconds: 360 }
    : zt.kind === 'distance' ? { meters: zt.meters, seconds: fb.testSeconds! }
    : zt.kind === 'css' ? { meters: 400, seconds: fb.testSeconds! } : null;
  const TEST_WHY = {
    vma6: 'La VMA est la vitesse tenue sur ces 6 minutes.',
    distance: 'Estimation : la VMA se déduit du temps de ce test, selon sa durée.',
    ftp20: 'La FTP vaut 95 % de la puissance tenue sur ces 20 minutes.',
    css: 'La CSS est l’allure entre les deux efforts : (temps du 400 m − temps du 200 m) / 2.',
  } as const;

  // Ce que l’élève a fait d’abord, en grand ; le prévu sert de repère, sous chaque chiffre puis replié plus bas.
  // Décision 2026-12-10-seance-libre-rapide : séance ajoutée par l’élève, rien de prévu à comparer.
  const unplanned = w.addedByAthlete;
  const vsPlan = !unplanned && observed && (fb.state === 'completed' || fb.state === 'partial') && (!fb.actualSport || fb.actualSport === observed.sport)
    ? compareToPlan({ blocks: observed.intervals, sport: observed.sport, refs: est.estimate ?? refs ?? undefined, seconds: observed.durationSeconds }, { seconds: fb.durationSeconds, meters: fb.distanceM })
    : null;
  const km = fb.distanceM ? formatDistance(fb.distanceM) : null;
  const doneSport = fb.actualSport ?? observed?.sport ?? null;
  const doneStats: StatItem[] = [
    // Audit UX (13 déc. 2026) : sans durée déclarée, la durée prévue d’une séance faite en entier est dite estimée, pas « non renseignée ».
    fb.durationSeconds ? { label: 'Durée', value: Math.round(fb.durationSeconds / 60), unit: ' min' }
      : !unplanned && fb.state === 'completed' && observed?.durationSeconds ? { label: 'Durée', value: Math.round(observed.durationSeconds / 60), unit: ' min', sub: 'prévue · à confirmer' }
      : { label: 'Durée', value: '—', sub: 'non renseignée' },
    ...(km ? [{ label: 'Distance', value: km.replace(/\s?(km|m)$/, ''), unit: `\u00a0${km.endsWith('km') ? 'km' : 'm'}` }] : []),
    // Une allure au kilomètre pour la course ; une vitesse pour le vélo (2:18 /km n’a pas de sens à vélo).
    ...(fb.distanceM && fb.durationSeconds && doneSport === 'cycling' ? [{ label: 'Vitesse', value: (fb.distanceM / fb.durationSeconds * 3.6).toFixed(1).replace('.', ','), unit: '\u00a0km/h' }] : []),
    ...(fb.distanceM && fb.durationSeconds && doneSport !== 'cycling' && doneSport !== 'swimming' ? [{ label: 'Allure', value: formatPace(Math.round(fb.durationSeconds / (fb.distanceM / 1000))).replace(/\s?\/km$/, ''), unit: '/km' }] : []),
    { label: 'Effort', value: fb.rpe ?? '—', unit: fb.rpe !== null ? '/10' : undefined, sub: fb.rpe === null ? 'non renseigné' : undefined },
  ];
  // Jérôme (13 déc. 2026) : ce qui demande une action d’abord, puis les mots de l’élève et les chiffres ; la source en petit, repliée.
  const readinessWarn = fb.readiness ? readinessAlert(fb.readiness) : false;
  const facts: Fact[] = [
    ...(fb.readiness && !readinessWarn ? [{ label: READINESS_QUESTION, value: READINESS_LABELS[fb.readiness] }] : []),
    { label: 'Ressenti général', value: fb.overallFeeling ? FEELING_LABELS[fb.overallFeeling as 1 | 2 | 3 | 4 | 5] : 'Non renseigné' },
    ...(fb.difficulties.length ? [{ label: 'Difficultés', value: fb.difficulties.map((d) => DIFFICULTY_LABELS[d]).join(', ') }] : []),
  ];
  const provenance = fb.durationSeconds || fb.distanceM
    ? (fb.measureFile
      ? (fb.activities.length > 1 ? `Additionnée de ${fb.activities.length} activités ${activitySources(fb.activities)}`
        : fb.measureFile === 'strava' ? 'Choisie dans son compte Strava' : `Lue dans un fichier ${fb.measureFile.toUpperCase()} de sa montre`)
      : fb.activities.length ? `Saisie à la main (activités ${activitySources(fb.activities)} jointes)` : 'Saisie à la main')
    : null;
  const activityLines = fb.activities.map((a) => {
    const t = a.startedAt ? new Intl.DateTimeFormat('fr-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: w.athlete.timeZone }).format(new Date(a.startedAt)) : null;
    return [a.format === 'strava' ? 'Strava' : null, a.sport ? SPORT_LABELS[a.sport] : null, formatDuration(a.seconds), a.distanceM ? formatDistance(a.distanceM) : null, a.elevationM ? `D+ ${a.elevationM} m` : null, t].filter(Boolean).join(' · ');
  });

  return (
    <Stack gap={6}>
      <Cluster><LinkButton href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</LinkButton></Cluster>
      {/* D-212 : après le dernier retour, dire que la file est vide et proposer la suite de la journée. */}
      {(notice === 'reviewed' || notice === 'repondu') && done ? (
        <Banner tone="success" title={notice === 'repondu' ? 'Réponse envoyée, retour traité' : 'Retour marqué comme traité'}
          action={!next && !local ? <Link href={`${base}/planning`}>Retour à l’accueil</Link> : undefined}>
          {!next && !local ? (fq ? 'Plus aucun retour à traiter avec ce filtre.' : 'C’était le dernier : plus aucun retour à traiter.') : undefined}
        </Banner>
      ) : null}
      {notice === 'enchaine' ? <Banner tone="success" title="Retour précédent traité · voici le suivant" /> : null}
      {notice === 'repondu-suivant' ? <Banner tone="success" title="Réponse envoyée, retour précédent traité · voici le suivant" /> : null}
      <Stack gap={2}>
        <Eyebrow tone="coach"><AthleteLink wid={wid} id={item.athleteId}>{item.athleteName}</AthleteLink>{observed ? ` · ${formatLongDate(observed.localDate)}` : ''}</Eyebrow>
        <Heading level={1} size={1}>Retour de {first}</Heading>
        <Cluster gap={2}>
          {done ? <Badge tone="success" dot>Traité</Badge> : <Badge tone="signal" dot>À traiter</Badge>}
          {unplanned ? <Badge tone="info">Hors programme</Badge> : null}
          <Text size="sm" muted>Envoyé le {formatShortDate(fb.createdAt.slice(0, 10))}{fb.revision > 1 ? ` · corrigé par ${first} (version ${fb.revision} du retour)` : ''}</Text>
        </Cluster>
      </Stack>

      {unplanned ? (
        <Banner tone="info" title={`Séance non prévue, ajoutée par ${first}`}
          action={<Link href={calendarHref}>Ajuster sa semaine</Link>}>
          Elle compte dans sa charge et sa progression. Allège ou décale la suite si besoin.
        </Banner>
      ) : null}

      {zt && measured && observed ? (
        <Card as="section" pad={5} tinted aria-labelledby="test-title">
          <Stack gap={3}>
            <Cluster between gap={2}><Heading level={2} size={4} id="test-title">Résultat du test</Heading><Text size="sm" muted>Saisi par {first}</Text></Cluster>
            <Text size="md">
              {zt.kind === 'vma6' ? <><strong>{fb.testMeters} m</strong> en 6 minutes · {formatPace(Math.round(360 / (fb.testMeters! / 1000)))}</> : null}
              {zt.kind === 'distance' ? <><strong>{formatDuration2(fb.testSeconds!)}</strong> sur {formatDistance(zt.meters)} · {formatPace(Math.round(fb.testSeconds! / (zt.meters / 1000)))}</> : null}
              {zt.kind === 'ftp20' ? <><strong>{fb.testWatts} W</strong> de moyenne sur 20 minutes</> : null}
              {zt.kind === 'css' ? <>400 m en <strong>{formatDuration2(fb.testSeconds!)}</strong>{fb.testSeconds200 ? <> · 200 m en <strong>{formatDuration2(fb.testSeconds200)}</strong></> : null}</> : null}
              {proposal ? <> · {ZONE_REF_LABELS[proposal.ref].name} estimée <strong>{formatRef(proposal.ref, proposal.value)}</strong>{' '}
                {nowRef ? `(actuelle : ${formatRef(proposal.ref, nowRef)})` : `(aucune ${ZONE_REF_LABELS[proposal.ref].name} renseignée)`}</> : null}
            </Text>
            {proposal ? <Text size="sm" muted>{TEST_WHY[zt.kind]} Les zones de {first} suivent la {ZONE_REF_LABELS[proposal.ref].name} que tu choisis.</Text> : null}
            <TestResultActions wid={wid} aid={item.athleteId} sport={observed.sport} name={observed.title} doneOn={observed.localDate}
              perf={perf} proposal={proposal} current={refs} />
          </Stack>
        </Card>
      ) : null}

      <div className={unplanned ? undefined : s.compare}>
        <Card as="section" pad={5} aria-labelledby="declared">
          <Stack gap={5}>
            <Cluster between gap={2}><Heading level={2} size={4} id="declared">Fait par {first}</Heading><Badge tone={fb.state === 'completed' ? 'success' : fb.state === 'partial' ? 'warning' : 'neutral'}>{RESULT_STATE_LABELS[fb.state]}</Badge></Cluster>
            {readinessWarn && fb.readiness ? (
              <div className={s.alert} role="note" data-testid="alerte-forme">
                <Text size="sm">{READINESS_QUESTION}</Text>
                <Text strong>« {READINESS_LABELS[fb.readiness]} »</Text>
                <Text size="sm">Parles-en avec l’élève (message ou de vive voix) avant d’ajuster la suite.</Text>
              </div>
            ) : null}
            {fb.comment ? (
              <blockquote className={s.said}>
                <Text size="sm" muted>{first} a écrit</Text>
                <Text prose>{fb.comment}</Text>
              </blockquote>
            ) : null}
            {fb.state === 'completed' || fb.state === 'partial' ? <div className={s.doneStats}><Stats items={doneStats} size={26} /></div> : null}
            {vsPlan ? <PlanCompare c={vsPlan} /> : null}
            {/* Décision 2026-12-10-blocs-de-seance : les tours de la montre ou de Strava, lus en blocs, sans IA. */}
            {fb.activities.filter((a) => a.laps.length >= 2).slice(0, 1).map((a) => (
              <LapBlocksView key="blocs" laps={a.laps} sport={a.sport ?? doneSport} source={a.format === 'strava' ? 'tours Strava' : 'tours de la montre'} />
            ))}
            {fb.wodScore && observed ? (
              <Stack gap={1} data-wod-score>
                <Text size="sm" muted>Score{wodOf ? ` · ${wodTitle(wodOf)}` : ''}</Text>
                <Text size="lg"><strong>{describeWodScore(fb.wodScore)}</strong></Text>
              </Stack>
            ) : null}
            <Facts items={facts} />
            {fb.strengthLog.length && observed ? <StrengthLog plan={strengthPlan(observed.intervals)} log={fb.strengthLog} /> : null}
            {fb.changes.length || fb.actualSport || fb.repeatsDone.length ? (
              <Stack gap={2}>
                <Text strong>Ce qui a changé</Text>
                {fb.changes.length ? <Text>{fb.changes.map((c) => CHANGE_LABELS[c]).join(' · ')}</Text> : null}
                {fb.actualSport ? <Text>Sport pratiqué : <strong>{SPORT_LABELS[fb.actualSport]}</strong></Text> : null}
                {fb.repeatsDone.length && observed ? (
                  <ul className={s.reps}>
                    {observed.intervals.filter((b) => b.type === 'repeat').map((r, i) => {
                      const doneN = fb.repeatsDone[i];
                      if (doneN === undefined || r.type !== 'repeat') return null;
                      return <li key={i}><Cluster gap={2}><Text size="sm">{describeBlock(r, observed.sport)}</Text><Badge tone={doneN < r.times ? 'warning' : 'success'}>{doneN} sur {r.times}</Badge></Cluster></li>;
                    })}
                  </ul>
                ) : null}
              </Stack>
            ) : null}
            {fb.comment ? null : <Text size="sm" muted>Pas de commentaire.</Text>}
            {provenance || activityLines.length ? (
              <PhoneFold summary={fb.measureFile === 'strava' || fb.activities.some((a) => a.format === 'strava') ? 'Source : Strava' : 'Source des chiffres'}>
                <div className={s.source}>
                  {provenance ? <p>{provenance}</p> : null}
                  {activityLines.length ? <ul>{activityLines.map((l, i) => <li key={i}>{l}</li>)}</ul> : null}
                </div>
              </PhoneFold>
            ) : null}
          </Stack>
        </Card>
        {unplanned ? null : <Card as="section" pad={5} aria-labelledby="planned">
          <Stack gap={4}>
            <details className={s.planned}>
              <summary>
                <Heading level={2} size={4} id="planned">Prévu</Heading>
                <Text size="sm" muted>{observed ? [observed.title, view?.minutes ? `${view.minutes} min` : null, view?.km ?? null, view?.keyZone ? `Z${view.keyZone}` : null].filter(Boolean).join(' · ') : 'Version observée indisponible'}{fb.observedRevision > 1 ? ` · version ${fb.observedRevision}` : ''}</Text>
              </summary>
              {observed && view ? (
                <Stack gap={4} className={s.plannedBody}>
                  <Text size="sm" muted>{SPORT_LABELS[observed.sport]}{observed.distanceM ? ` · ${formatDistance(observed.distanceM)}` : ''} · version {fb.observedRevision} vue par {first}</Text>
                  <SessionStats view={view} />
                  <SessionStrip view={view} />
                  <SessionRows view={view} />
                  {observed.instructions ? <Text prose>{observed.instructions}</Text> : null}
                </Stack>
              ) : null}
            </details>
            {current && current.number !== fb.observedRevision ? (
              <Banner tone="warning">Depuis ce retour, la version {current.number} a été publiée. Ce retour porte sur la version {fb.observedRevision}.</Banner>
            ) : null}
          </Stack>
        </Card>}
      </div>

      <Card as="section" pad={5} aria-labelledby="treat">
        <Stack gap={5}>
          <Heading level={2} size={4} id="treat">Traiter</Heading>
          <QuickReply wid={wid} athleteId={item.athleteId} first={first} workoutId={w.id} resultState={fb.state} reasonGiven={fb.difficulties.length > 0 || Boolean(fb.comment)} ai={await aiEnabled(actor.userId, wid)}
            review={done ? undefined : { sid: w.id, expectedRevision: fb.revision, after: afterReply }} />
          {done ? (
            <Text>Traité le {new Intl.DateTimeFormat('fr-BE', { dateStyle: 'long', timeStyle: 'short', timeZone: w.athlete.timeZone }).format(new Date(fb.reviewedAt!))}.</Text>
          ) : (
            <Stack gap={3}>
              {/* D-264 : temps actif pour traiter ce retour (« Mon temps »), sans élève ni contenu. */}
              <GestureClock key={rid} wid={wid} gesture="review" initial="hand" />
              <Text size="sm" muted>Marquer comme traité ferme ce cas dans la file. Aucun message n’est envoyé à {first}.</Text>
              <MarkReviewed wid={wid} aid={item.athleteId} sid={w.id} expectedRevision={fb.revision} after={after} />
              {item.snoozedUntil ? <Text size="sm" muted>Reporté : il reviendra dans la file à la date choisie.</Text>
                : <SnoozeReview wid={wid} rid={rid} choices={snoozeChoices(todayIn(tz), tz)} after={snoozeAfter} />}
            </Stack>
          )}
          <Cluster gap={2}>
            {next ? <LinkButton id="next-review" href={`${base}/review/${next.id}${keep(from ? `from=${from}` : '')}`} iconRight="arrowRight">Retour suivant · {next.athleteName.split(' ')[0]}</LinkButton> : null}
            <LinkButton href={`${base}/athletes/${item.athleteId}/workouts/${w.id}`} variant="ghost">Voir la séance</LinkButton>
            {/* D-272 : le retour vit aussi dans la conversation de l’élève. */}
            <LinkButton href={`${base}/messages/${item.athleteId}`} variant="ghost" icon="chat">Sa conversation</LinkButton>
          </Cluster>
          <ReviewKeys mode="detail" />
        </Stack>
      </Card>
    </Stack>
  );
}
