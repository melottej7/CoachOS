'use client';

import { useKeptText } from '@/components/use-kept-text';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  activityTotals, adjustForChanges, applyFollowLog, asDone, describeFollowChanges, followExercises, followSequence, strengthPlan, type StrengthEntry, CHANGES, formatDuration2, parseDuration, zoneTestOf, CHANGE_LABELS, describeBlock, DIFFICULTIES, DIFFICULTY_LABELS, FEELING_LABELS, READINESS, READINESS_LABELS, READINESS_QUESTION, type Readiness, RESULT_STATES, RESULT_STATE_LABELS, SPORTS, SPORT_LABELS,
  type ActivityFormat, type Block, type Change, type Difficulty, type FeedbackActivity, type ResultState, type Sport, QUICK_EFFORTS, isStrength, scoredWod, type WodScore
} from '@coachos/domain';
import { fieldError, useIntent } from '@/components/use-intent';
import { forgetFollow, readFollowChanges, readFollowElapsed, readFollowLog, readWodScore } from './follow-store';
import { draftOf, toScore, WodScoreField } from './wod-score-field';
import {
  Banner, Button, ChipChecks, ChipChoice, ChoiceGroup, Disclosure, Divider, Field, Grid, Heading, Input, LinkButton, Select, Stack, Text, Textarea,
  type IconName,
} from '@/design';
import { ErrorSummary } from '@/views/error-summary';
import { ActivityImport, type StravaLink } from './activity-import';
import { StrengthLogEditor } from './strength-log-editor';

interface Props {
  wid: string;
  aid: string;
  sid: string;
  publishedRevision: number;
  plannedMinutes: number | null;
  workspaceName: string;
  /** Déroulé prévu : sert à demander les répétitions faites par série. */
  intervals: Block[];
  /** Titre de la séance : « Test 5 km » demande le chrono (D-090) ; 6 minutes, 20 minutes à vélo, 400 m puis 200 m (D-263). */
  title?: string;
  sport: Sport;
  /** Date prévue et fuseau de l’élève : vérifier qu’une activité importée est la bonne (D-048). */
  plannedDate: string;
  timeZone: string;
  existing: {
    revision: number; state: ResultState; durationSeconds: number | null; distanceM: number | null; rpe: number | null; comment: string | null;
    overallFeeling: number | null; readiness?: Readiness | null; difficulties: Difficulty[]; changes: Change[]; actualSport: Sport | null; repeatsDone: number[];
    measureFile: ActivityFormat | null;
    activities: FeedbackActivity[];
    testSeconds?: number | null;
    testMeters?: number | null; testWatts?: number | null; testSeconds200?: number | null;
    strengthLog?: StrengthEntry[];
    wodScore?: WodScore | null;
  } | null;
  /** D-260 : Strava relié ou non (absent : Strava n’est pas réglé sur ce serveur). */
  strava?: StravaLink;
  /** D-276 : arrivé par « Depuis Strava » : « Faite » est déjà choisi et la liste Strava s’ouvre. */
  fromStrava?: boolean;
}

const STATE_ICONS: Record<ResultState, IconName> = { completed: 'check', partial: 'half', postponed: 'calendar', missed: 'close' };

/**
 * X43 · Retour détaillé (refonte Chrono, D-132) : en quelques gestes, à une main. Seul l’état est requis.
 * La saisie reste en mémoire si le réseau coupe ; « Réessayer » rejoue avec la même clé.
 */
export function FeedbackForm({ wid, aid, sid, publishedRevision, plannedMinutes, workspaceName, intervals, title, sport, plannedDate, timeZone, existing, strava, fromStrava = false }: Props) {
  const router = useRouter();
  const [state, setState] = useState<ResultState | ''>(existing?.state ?? (fromStrava && strava?.connected ? 'completed' : ''));
  const [minutes, setMinutes] = useState(existing?.durationSeconds ? String(Math.round(existing.durationSeconds / 60)) : '');
  const [rpe, setRpe] = useState(existing?.rpe === null || existing?.rpe === undefined ? '' : String(existing.rpe));
  const [comment, setComment, forgetComment] = useKeptText(existing ? null : `commentaire:${wid}:${sid}`, existing?.comment ?? '');
  const [feeling, setFeeling] = useState<number | null>(existing?.overallFeeling ?? null);
  const [readiness, setReadiness] = useState<Readiness | null>(existing?.readiness ?? null);
  // D-090, D-263 : mesure d’un test, selon le test (« Test 5 km », 6 minutes, 20 minutes à vélo, 400 m puis 200 m).
  const zt = title ? zoneTestOf(title, sport, intervals) : null;
  const testMeters = zt?.kind === 'distance' ? zt.meters : null;
  const [testText, setTestText] = useState(existing?.testSeconds ? formatDuration2(existing.testSeconds) : '');
  const testSeconds = testText.trim() ? parseDuration(testText) : null;
  const [t200Text, setT200Text] = useState(existing?.testSeconds200 ? formatDuration2(existing.testSeconds200) : '');
  const t200 = t200Text.trim() ? parseDuration(t200Text) : null;
  const [sixText, setSixText] = useState(existing?.testMeters ? String(existing.testMeters) : '');
  const sixMeters = sixText.trim() ? Number(sixText.replace(/\s/g, '')) : null;
  const [wattsText, setWattsText] = useState(existing?.testWatts ? String(existing.testWatts) : '');
  const watts = wattsText.trim() ? Number(wattsText.replace(/\s/g, '')) : null;
  const whole = (n: number | null) => n !== null && Number.isInteger(n) ? n : null;
  const [difficulties, setDifficulties] = useState<Difficulty[]>(existing?.difficulties ?? []);
  const [km, setKm] = useState(existing?.distanceM ? String(existing.distanceM / 1000).replace('.', ',') : '');
  const [changes, setChanges] = useState<Change[]>(existing?.changes ?? []);
  const [actualSport, setActualSport] = useState<Sport | ''>(existing?.actualSport ?? '');
  const repeats = intervals.filter((b): b is Extract<Block, { type: 'repeat' }> => b.type === 'repeat');
  const [repsText, setRepsText] = useState<string[]>(() => repeats.map((_, i) => (existing?.repeatsDone[i] === undefined ? '' : String(existing.repeatsDone[i]))));
  const [missingState, setMissingState] = useState(false);
  // D-096 (M4) : séries et charges d’une séance qui nomme des exercices ; reprend ce qui a été noté pendant « Suivre ».
  const plan = useMemo(() => strengthPlan(intervals), [intervals]);
  const [strength, setStrength] = useState<StrengthEntry[]>(() => (existing?.strengthLog?.length ? existing.strengthLog : asDone(plan)));
  useEffect(() => {
    if (existing?.strengthLog?.length || !plan.length) return;
    const noted = readFollowLog(sid);
    // D-182 : machines prises pendant « Suivre » (exercice remplacé, passé, ajouté) reportées dans le journal et le commentaire.
    const changes = readFollowChanges(sid);
    const base = Object.keys(noted).length ? applyFollowLog(plan, noted) : asDone(plan);
    setStrength(adjustForChanges(intervals, plan, base, changes));
    const said = describeFollowChanges(followExercises(followSequence(intervals)), changes);
    if (said) setComment((c) => (c.trim() ? c : said));
  }, [existing?.strengthLog?.length, plan, sid, intervals]);
  // Score d’un AMRAP ou d’un For time ; repris du chrono de « Suivre » si l’élève l’a utilisé.
  const wod = useMemo(() => scoredWod(intervals), [intervals]);
  const [wodDraft, setWodDraft] = useState(() => draftOf(existing?.wodScore ?? null));
  useEffect(() => {
    if (existing?.wodScore || !wod) return;
    const s = readWodScore(sid);
    if (s) setWodDraft(draftOf(s));
  }, [existing?.wodScore, wod, sid]);
  // D-166 : durée mesurée par le chronomètre de « Suivre la séance », proposée si l’élève n’a rien saisi.
  const [timed, setTimed] = useState(false);
  useEffect(() => {
    if (existing?.durationSeconds) return;
    const ms = readFollowElapsed(sid);
    if (ms && ms >= 60_000) { setMinutes((m) => m || String(Math.round(ms / 60_000))); setTimed(true); }
  }, [existing?.durationSeconds, sid]);
  // Provenance (D-048) : mesures lues dans un fichier, tant que l’élève ne les modifie pas.
  const kmText = (m: number | null) => (m ? String(Math.round(m / 10) / 100).replace('.', ',') : '');
  const [imported, setImported] = useState<{ file: ActivityFormat; minutes: string; km: string } | null>(
    existing?.measureFile ? { file: existing.measureFile, minutes: existing.durationSeconds ? String(Math.round(existing.durationSeconds / 60)) : '', km: existing.distanceM ? String(existing.distanceM / 1000).replace('.', ',') : '' } : null,
  );
  // CE-X-03 (D-064) : activités rattachées ; durée et distance additionnées, tant que l’élève ne les modifie pas.
  const [activities, setActivities] = useState<FeedbackActivity[]>(existing?.activities ?? []);
  function changeActivities(next: FeedbackActivity[]) {
    const t = activityTotals(next);
    const mm = t.seconds ? String(Math.round(t.seconds / 60)) : '';
    const kk = kmText(t.distanceM);
    // Premier import : il remplit (geste explicite). Ensuite, les valeurs suivent les activités tant qu’elles ne sont pas corrigées à la main.
    const followed = activities.length === 0 || (!minutes && !km) || (imported !== null && imported.minutes === minutes && imported.km === km);
    setActivities(next);
    if (!next.length) { if (followed) { setMinutes(''); setKm(''); } setImported(null); return; }
    if (followed) { setMinutes(mm); setKm(kk); setImported({ file: next[0]!.format, minutes: mm, km: kk }); }
  }
  const { run, pending, error } = useIntent<{ item: { id: string; revision: number } }>();

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!state) {
      setMissingState(true);
      document.getElementById('state-completed')?.focus();
      return;
    }
    const m = minutes.trim() === '' ? null : Number(minutes);
    const done = state === 'completed' || state === 'partial';
    const dist = km.trim() === '' ? null : Number(km.replace(',', '.'));
    // Répétitions : si une série est renseignée, les autres valent le prévu.
    const repeatsDone = done && repsText.some((t) => t.trim() !== '')
      ? repeats.map((r, i) => (repsText[i]!.trim() === '' ? r.times : Math.max(0, Math.min(50, Math.round(Number(repsText[i]) || 0)))))
      : [];
    const body = {
      publishedRevision,
      expectedRevision: existing?.revision ?? null,
      state,
      durationSeconds: state === 'missed' || state === 'postponed' || m === null || Number.isNaN(m) ? null : Math.round(m * 60),
      distanceM: done && dist !== null && !Number.isNaN(dist) && dist > 0 ? Math.round(dist * 1000) : null,
      rpe: rpe === '' ? null : Number(rpe),
      comment,
      overallFeeling: feeling,
      readiness,
      testSeconds: done && (testMeters || zt?.kind === 'css') && testSeconds ? testSeconds : null,
      testMeters: done && zt?.kind === 'vma6' ? whole(sixMeters) : null,
      testWatts: done && zt?.kind === 'ftp20' ? whole(watts) : null,
      testSeconds200: done && zt?.kind === 'css' && t200 ? t200 : null,
      difficulties,
      changes: done ? changes : [],
      actualSport: done && changes.includes('other_sport') && actualSport ? actualSport : null,
      repeatsDone,
      strengthLog: done && plan.length ? strength : [],
      wodScore: done && wod ? toScore(wod, wodDraft) : null,
      measureFile: done && imported && imported.minutes === minutes && imported.km === km && (minutes || km) ? imported.file : null,
      activities: done ? activities : [],
    };
    const sent = await run('PUT', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${sid}/feedback`, body);
    if (sent) {
      // D-096 (M4) : ce qui a été noté pendant « Suivre » est maintenant chez le coach.
      forgetFollow(sid);
      forgetComment();
      router.push(`/athlete/${wid}/workouts/${sid}?notice=sent`);
      router.refresh();
    }
  }

  const conflict = error?.kind === 'error' && error.code === 'CONFLICT_OR_QUOTA';
  const err = (p: string) => fieldError(error, p);

  const done = state === 'completed' || state === 'partial';
  const rpeValue = rpe === '' ? null : Number(rpe);

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap={6}>
        <ErrorSummary error={error} onRetry={() => void submit()} retryLabel="Renvoyer mon retour" />
        {conflict ? (
          <Banner tone="warning" title="Ta séance a changé" action={<LinkButton href={`/athlete/${wid}/workouts/${sid}`} size="sm">Relire la séance</LinkButton>}>
            {error.kind === 'error' ? error.message : ''} Ta saisie est conservée ici.
          </Banner>
        ) : null}

        <Stack gap={2}>
          <ChoiceGroup legend="As-tu fait cette séance ?" name="state" idPrefix="state" columns={4} value={state || null} onChange={(v) => { setState(v); setMissingState(false); }}
            describedBy={missingState && !state ? 'state-error' : undefined}
            options={RESULT_STATES.map((v) => ({ value: v, label: RESULT_STATE_LABELS[v], icon: STATE_ICONS[v] }))} />
          {missingState && !state ? <Text id="state-error" size="sm" role="alert" tone="danger">Choisis une réponse pour envoyer ton retour.</Text> : null}
        </Stack>

        {done ? (
          <Stack as="section" gap={5} aria-labelledby="fb-done">
            <Divider />
            <Heading level={2} size={4} id="fb-done">Ce que tu as fait</Heading>
            {zt?.kind === 'vma6' ? (
              <Field id="test-meters" label="Ta distance en 6 minutes (m)" hint="La distance du test seul, sans échauffement (ex. 1450)" error={err('testMeters') ?? null}>
                <Input id="test-meters" type="number" inputMode="numeric" min={800} max={2600} placeholder="1450" value={sixText} onChange={(e) => setSixText(e.target.value)}
                  hasHint invalid={Boolean(err('testMeters'))} />
              </Field>
            ) : null}
            {zt?.kind === 'ftp20' ? (
              <Field id="test-watts" label="Ta puissance moyenne sur 20 minutes (W)" hint="Lue sur ton capteur de puissance ou ton home-trainer (ex. 230)" error={err('testWatts') ?? null}>
                <Input id="test-watts" type="number" inputMode="numeric" min={50} max={700} placeholder="230" value={wattsText} onChange={(e) => setWattsText(e.target.value)}
                  hasHint invalid={Boolean(err('testWatts'))} />
              </Field>
            ) : null}
            {zt?.kind === 'css' ? (
              <Grid cols={2} gap={3}>
                <Field id="test-time" label="Ton temps sur le 400 m" hint="ex. 7:30"
                  error={testText.trim() && !testSeconds ? 'Écris le temps ainsi : 7:30' : err('testSeconds') ?? null}>
                  <Input id="test-time" inputMode="text" placeholder="7:30" value={testText} onChange={(e) => setTestText(e.target.value)}
                    hasHint invalid={Boolean((testText.trim() && !testSeconds) || err('testSeconds'))} />
                </Field>
                <Field id="test-200" label="Ton temps sur le 200 m" hint="Après la récupération (ex. 3:35)"
                  error={t200Text.trim() && !t200 ? 'Écris le temps ainsi : 3:35' : err('testSeconds200') ?? null}>
                  <Input id="test-200" inputMode="text" placeholder="3:35" value={t200Text} onChange={(e) => setT200Text(e.target.value)}
                    hasHint invalid={Boolean((t200Text.trim() && !t200) || err('testSeconds200'))} />
                </Field>
              </Grid>
            ) : null}
            {wod ? <WodScoreField block={wod} value={wodDraft} onChange={setWodDraft} error={err('wodScore')} /> : null}
            {testMeters ? (
              <Field id="test-time" label={`Ton chrono sur le ${testMeters >= 1000 ? `${String(testMeters / 1000).replace('.', ',')} km` : `${testMeters} m`}`}
                hint="Le temps du test seul, sans échauffement (ex. 27:45)"
                error={testText.trim() && !testSeconds ? 'Écris le temps ainsi : 27:45 ou 1:02:30' : err('testSeconds') ?? null}>
                <Input id="test-time" inputMode="text" placeholder="27:45" value={testText} onChange={(e) => setTestText(e.target.value)}
                  hasHint invalid={Boolean((testText.trim() && !testSeconds) || err('testSeconds'))} />
              </Field>
            ) : null}
            <ActivityImport wid={wid} plannedDate={plannedDate} plannedSport={sport} plannedSeconds={plannedMinutes ? plannedMinutes * 60 : null} timeZone={timeZone}
              items={activities} onChange={changeActivities} strava={strava && fromStrava ? { ...strava, autoOpen: true } : strava} />
            {err('activities') ? <Text size="sm" role="alert" tone="danger">{err('activities')}</Text> : null}
            {/* La distance n’a pas de sens pour une séance de renforcement. */}
            <Grid cols={isStrength(sport) ? 1 : 2} gap={3}>
              <Field id="duration" label="Durée (min)" hint={[timed ? 'D’après ton chronomètre de séance' : null, plannedMinutes ? `prévu ${plannedMinutes} min` : null].filter(Boolean).join(' · ').replace(/^p/, 'P') || 'Facultatif'} error={err('durationSeconds') ?? null}>
                <Input id="duration" type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} hasHint invalid={!!err('durationSeconds')} />
              </Field>
              {isStrength(sport) ? null : (
                <Field id="distance" label="Distance (km)" hint="Facultatif" error={err('distanceM') ?? null}>
                  <Input id="distance" inputMode="decimal" placeholder="8,5" value={km} onChange={(e) => setKm(e.target.value)} hasHint invalid={!!err('distanceM')} />
                </Field>
              )}
            </Grid>

            {plan.length ? (
              <>
                <StrengthLogEditor plan={plan} value={strength} onChange={setStrength} onReset={() => setStrength(asDone(plan))} />
                {err('strengthLog') ? <Text size="sm" role="alert" tone="danger">{err('strengthLog')}</Text> : null}
              </>
            ) : null}

            <Disclosure summary={state === 'partial' ? 'Qu’est-ce qui a changé ?' : 'Ma séance était différente du prévu'}
              open={state === 'partial' || changes.length > 0 || repsText.some((t) => t !== '')}>
              <Stack gap={4}>
                <ChipChecks legend="Ce qui a changé" hint="Facultatif · aide ton coach à ajuster" value={changes} onChange={setChanges}
                  options={CHANGES.map((c) => ({ value: c, label: CHANGE_LABELS[c] }))} />
                {changes.includes('other_sport') ? (
                  <Field id="actual-sport" label="Sport pratiqué à la place">
                    <Select id="actual-sport" value={actualSport} onChange={(e) => setActualSport(e.target.value as Sport | '')}>
                      <option value="">Choisir…</option>
                      {SPORTS.filter((x) => x !== sport).map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}
                    </Select>
                  </Field>
                ) : null}
                {repeats.length && !plan.length ? (
                  <Stack gap={3}>
                    <Text strong>Répétitions faites <Text as="span" size="sm" muted>· laisse vide si tout a été fait</Text></Text>
                    {repeats.map((r, i) => (
                      <Field key={i} id={`reps-${i}`} label={describeBlock(r, sport)} hint={`sur ${r.times}`}>
                        <Input id={`reps-${i}`} type="number" inputMode="numeric" min={0} max={r.times} placeholder={String(r.times)} value={repsText[i]} hasHint
                          onChange={(e) => setRepsText((cur) => cur.map((t, j) => (j === i ? e.target.value : t)))} />
                      </Field>
                    ))}
                  </Stack>
                ) : null}
              </Stack>
            </Disclosure>
          </Stack>
        ) : null}

        <Stack as="section" gap={5} aria-labelledby="fb-feel">
          <Divider />
          <Heading level={2} size={4} id="fb-feel">Ton ressenti <Text as="span" size="sm" muted>· facultatif</Text></Heading>
          {/* Audit d’usage : les mêmes cinq mots qu’en un toucher (enregistrés sur l’échelle 1 à 10) ; un effort noté autrement se range au mot le plus proche. */}
          <ChipChoice row legend="Effort ressenti" name="rpe" idPrefix="rpe"
            value={rpeValue === null ? null : Math.min(10, Math.max(2, Math.round(rpeValue / 2) * 2))} onChange={(v) => setRpe(v === null ? '' : String(v))}
            options={QUICK_EFFORTS.map((e) => ({ value: e.rpe as number, label: e.label }))} />
          <ChipChoice row legend="Ressenti général" name="feeling" value={feeling} onChange={setFeeling}
            options={([1, 2, 3, 4, 5] as const).map((v) => ({ value: v, label: FEELING_LABELS[v] }))} />
          {/* D-088 : question du fondateur, sans parler du corps ; le coach en parle ensuite avec l’élève. */}
          <ChipChoice row legend={READINESS_QUESTION} name="readiness" value={readiness} onChange={setReadiness}
            options={READINESS.map((v) => ({ value: v, label: READINESS_LABELS[v] }))}>
            {readiness === 'not_quite' || readiness === 'no' ? (
              <Text size="sm" muted role="status">Merci, ton coach est prévenu et en parlera avec toi. Pas besoin d’expliquer pourquoi ici.</Text>
            ) : null}
          </ChipChoice>
          <ChipChecks legend="Une difficulté particulière ?" value={difficulties} onChange={setDifficulties}
            options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABELS[d] }))} />
          <Field id="comment" label="Commentaire" hint={`Lu par ton coach (${workspaceName})`}>
            <Textarea id="comment" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} hasHint />
          </Field>
        </Stack>

        <Stack gap={2}>
          <Button type="submit" variant="coach" size="lg" block loading={pending}>{pending ? 'Envoi…' : existing ? 'Enregistrer la correction' : 'Envoyer le retour'}</Button>
          <LinkButton href={`/athlete/${wid}/workouts/${sid}`} variant="ghost" block>Retour à la séance</LinkButton>
        </Stack>
      </Stack>
    </form>
  );
}
