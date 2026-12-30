'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AGE_BANDS, AGE_BAND_LABELS, AMBITIONS, AMBITION_LABELS, asksGoalDone, backgroundAnswered, BACKGROUND_FIELDS, BACKGROUND_SECTION_LABELS, backgroundSection, backgroundSteps,
  bilanSports, BREAK_REASONS, BREAK_REASON_LABELS, COACHINGS, COACHING_LABELS, COACHING_SHORT, COACH_STYLES, COACH_STYLE_LABELS, COACH_STYLE_SHORT, describeCourse, describeGoal,
  describeOtherRace, describePeak, describeRace, DRIVES, DRIVE_LABELS, DRIVE_SHORT, formatChrono, GOAL_DONES, GOAL_DONE_LABELS, hasDeclaredGoal, HILLS, HILLS_LABELS, HILLS_SHORT, mergeBackground, needsClimb, needsKm,
  OBSTACLES, OBSTACLE_LABELS, OBSTACLE_SHORT, PAST_SPORTS, PAST_SPORT_LABELS, PAST_YEARS, PAST_YEARS_LABELS, PEAK_LENGTHS, PEAK_LENGTH_LABELS, PEAK_WHENS, PEAK_WHEN_LABELS, RECENT_HOURS, RECENT_HOURS_LABELS,
  type Background, type BackgroundSection, type BackgroundStep, type BilanAnswers,
} from '@coachos/domain';
import { mutate, newKey, type MutationResult } from '@/components/api-client';
import { AnswerList, Banner, Button, ChipChecks, ChipChoice, Field, Grid, Input, ScaleChoice, Text, Textarea } from '@/design';
import {
  chronoText, emptyPast, isBlankOther, isBlankPast, numberText, otherErrors, OtherRaceFields, otherRows, pastErrors, PastRaceFields, pastRows, readChrono, readNumber, readOther, readPast,
} from './bilan-race-fields';
import { BilanShell, Q_ID, RecapList, type SaveState } from './bilan-shell';
import s from './bilan-flow.module.css';

const COACH_SECTIONS: Record<BackgroundSection, string> = { past: 'Son parcours', goal: 'Son objectif', daily: 'Son quotidien' };
const NONE = 'Pas répondu';
const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

/**
 * « Pour aller plus loin » (décision 2026-12-30-bilan-approfondi) : la suite facultative du bilan, une question par écran.
 * Chaque écran enregistre seulement ce qui a changé ; une coupure réseau garde le reste pour l’écran suivant. L’élève et son
 * coach (en entretien, à la troisième personne) remplissent les mêmes réponses.
 */
export function BilanBackgroundFlow({ wid, mode, aid, firstName, bilan, initial, startAt, today, after, intro }: {
  wid: string; mode: 'athlete' | 'coach'; aid?: string; firstName: string;
  /** L’essentiel déjà rempli : les questions en dépendent (sport, arrêt, objectif). */
  bilan: BilanAnswers; initial: Background; startAt: BackgroundStep; today: string; after: string; intro?: ReactNode;
}) {
  const router = useRouter();
  const coach = mode === 'coach';
  const you = (t: string, c: string) => (coach ? c : t);
  const url = coach ? `/api/v1/workspaces/${wid}/athletes/${aid}/athlete-background` : `/api/v1/workspaces/${wid}/athlete-background`;
  const [b, setB] = useState<Background>(initial);
  const [step, setStep] = useState<BackgroundStep>(startAt);
  const [past, setPast] = useState(() => (initial.races?.length ? pastRows(initial.races) : [emptyPast()]));
  const [others, setOthers] = useState(() => otherRows(initial.otherRaces ?? []));
  const [nums, setNums] = useState({ km: numberText(initial.goalKm), climb: numberText(initial.goalClimbM), best: chronoText(initial.goalBestSeconds), week: numberText(initial.weeklyKm) });
  const [showErrors, setShowErrors] = useState(false);
  const [fromRecap, setFromRecap] = useState(false);
  const [moved, setMoved] = useState(false);
  const [saved, setSaved] = useState<SaveState>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const stored = useRef<Background>(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const first = useRef(true);
  const top = useRef<HTMLDivElement>(null);

  const sport = bilan.sport ?? 'running';
  const sports = bilanSports(bilan);
  const goal = describeGoal(bilan) ?? (bilan.mainGoal?.trim() || null);
  const steps = backgroundSteps(bilan, b);
  const idx = Math.max(0, steps.indexOf(step));

  // Comme pour l’essentiel : à chaque écran, la question remonte en haut et reçoit le focus.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ block: 'start' });
    document.getElementById(Q_ID)?.focus({ preventScroll: true });
  }, [step]);

  /** Un enregistrement après l’autre, dans l’ordre des écrans : seules les réponses changées partent. */
  function save(next: Background, done = false): Promise<MutationResult<unknown> | null> {
    const run = async () => {
      const answers = Object.fromEntries(BACKGROUND_FIELDS.filter((f) => !same(stored.current[f], next[f])).map((f) => [f, next[f] ?? null]));
      if (!done && !Object.keys(answers).length) return null;
      setSaved('saving');
      const r = await mutate('PATCH', url, { answers, done }, newKey());
      if (r.ok) { stored.current = next; setSaved('saved'); setProblem(null); }
      else if (r.kind === 'network') setSaved('offline');
      else { setSaved('idle'); setProblem(r.fields[0]?.rule ?? r.message); }
      return r;
    };
    const p = queue.current.then(run);
    queue.current = p;
    return p;
  }

  /** Les champs écrits (courses, nombres) rejoignent les réponses quand on quitte l’écran. */
  function withFields(x: Background): Background {
    const patch: Background = {};
    if (step === 'races' && x.raced) patch.races = readPast(past);
    if (step === 'otherRaces') patch.otherRaces = readOther(others);
    if (step === 'event') { patch.goalKm = readNumber(nums.km, 0.1, 1000) ?? null; patch.goalClimbM = readNumber(nums.climb, 0, 30_000, true) ?? null; patch.goalBestSeconds = readChrono(nums.best) ?? null; }
    if (step === 'now') patch.weeklyKm = readNumber(nums.week, 0, 1500, true) ?? null;
    const { goalBestSeconds, ...rest } = patch;
    const next = mergeBackground(x, rest);
    return goalBestSeconds === undefined ? next : mergeBackground(next, { goalBestSeconds });
  }
  const badNums = {
    km: readNumber(nums.km, 0.1, 1000) === undefined ? 'Un nombre de kilomètres, par exemple 42' : null,
    climb: readNumber(nums.climb, 0, 30_000, true) === undefined ? 'Un nombre de mètres, par exemple 1800' : null,
    best: readChrono(nums.best) === undefined ? 'Écris par exemple 3h45 ou 52:30' : null,
    week: readNumber(nums.week, 0, 1500, true) === undefined ? 'Un nombre entier, par exemple 25' : null,
  };
  const blocked = (step === 'races' && b.raced === true && past.some((r) => Object.keys(pastErrors(r)).length > 0))
    || (step === 'otherRaces' && others.some((r) => Object.keys(otherErrors(r)).length > 0))
    || (step === 'event' && Boolean(badNums.km || badNums.climb || badNums.best)) || (step === 'now' && Boolean(badNums.week));

  function go(to: BackgroundStep, next: Background) {
    setMoved(true); setShowErrors(false); setB(next); setStep(to);
    void save(next);
  }
  function forward(x: Background = b) {
    if (blocked) { setShowErrors(true); return; }
    const next = withFields(x);
    const list = backgroundSteps(bilan, next);
    if (fromRecap) { setFromRecap(false); return go('recap', next); }
    return go(list[Math.min(list.indexOf(step) + 1, list.length - 1)] ?? 'recap', next);
  }
  const patch = (p: Background) => setB((x) => mergeBackground(x, p));
  /** Une réponse qui fait avancer. */
  const pick = (p: Background) => { const next = mergeBackground(b, p); setB(next); forward(next); };

  async function finish() {
    setSending(true);
    const r = await save(b, true);
    if (r?.ok) { router.push(after); router.refresh(); return; }
    setSending(false);
  }

  const filled = backgroundAnswered(step, withFields(b)) || (step === 'races' && b.raced === true && past.some((r) => !isBlankPast(r))) || (step === 'otherRaces' && others.some((r) => !isBlankOther(r)));
  const next = (
    <div className={s.next}>
      <Button variant={filled ? 'coach' : 'secondary'} size="lg" block iconRight="arrowRight" onClick={() => forward()}>{filled ? 'Suivant' : 'Passer cette question'}</Button>
    </div>
  );
  const noHealth = <Text size="sm" muted>Rien de médical ici : {you('parles-en directement à ton coach', 'cela reste hors du bilan')}.</Text>;
  const area = (id: string, k: 'pastNote' | 'coachingNote' | 'goalWhy' | 'goalVision' | 'fixedSessions' | 'expectations', label: string, hint: string, max: number) => (
    <Field id={id} label={label} hint={hint}>
      <Textarea id={id} hasHint maxLength={max} value={b[k] ?? ''} onChange={(e) => setB((x) => ({ ...x, [k]: e.target.value }))} />
    </Field>
  );
  const chips = <T extends string>(list: readonly T[], labels: Record<T, string>) => list.map((v) => ({ value: v, label: labels[v] }));

  const Q: Record<BackgroundStep, { title: string; hint?: string; body: ReactNode }> = {
    races: {
      title: you('As-tu déjà participé à des courses ?', `${firstName} a-t-il ou elle déjà participé à des courses ?`),
      hint: 'Avec ou sans chrono, cinq au plus.',
      body: (
        <>
          <AnswerList labelledBy={Q_ID} value={b.raced === true ? 'yes' : b.raced === false ? 'no' : null}
            options={[{ value: 'yes', label: 'Oui' }, { value: 'no', label: 'Pas encore' }]}
            onPick={(v) => { if (v === 'no') { setPast([emptyPast()]); pick({ raced: false }); } else patch({ raced: true }); }} />
          {b.raced ? <PastRaceFields rows={past} onChange={setPast} sports={sports} thisYear={Number(today.slice(0, 4))} showErrors={showErrors} /> : null}
          {next}
        </>
      ),
    },
    peak: {
      title: you('Ta plus grosse période d’entraînement, c’était quoi ?', `La plus grosse période d’entraînement de ${firstName} ?`),
      hint: 'Tous sports confondus.',
      body: (
        <>
          <ChipChoice name="peak-hours" idPrefix="peak-hours" legend="Combien par semaine ?" options={chips(RECENT_HOURS, RECENT_HOURS_LABELS)} value={b.peakHours ?? null} onChange={(v) => patch({ peakHours: v })} />
          <ChipChoice name="peak-when" idPrefix="peak-when" legend="C’était quand ?" options={chips(PEAK_WHENS, PEAK_WHEN_LABELS)} value={b.peakWhen ?? null} onChange={(v) => patch({ peakWhen: v })} />
          <ChipChoice name="peak-length" idPrefix="peak-length" legend="Pendant combien de temps ?" options={chips(PEAK_LENGTHS, PEAK_LENGTH_LABELS)} value={b.peakLength ?? null} onChange={(v) => patch({ peakLength: v })} />
          {next}
        </>
      ),
    },
    pastSports: {
      title: you('Quels sports as-tu pratiqués jusqu’ici ?', `Quels sports ${firstName} a-t-il ou elle pratiqués ?`),
      hint: 'Même il y a longtemps.',
      body: (
        <>
          <ChipChecks legend="Sports pratiqués" hideLegend options={chips(PAST_SPORTS, PAST_SPORT_LABELS)} value={b.pastSports ?? []} onChange={(v) => patch({ pastSports: v })} />
          {b.pastSports?.length ? (
            <>
              <ChipChoice name="past-years" idPrefix="past-years" legend="En tout, pendant combien de temps ?" options={chips(PAST_YEARS, PAST_YEARS_LABELS)} value={b.pastYears ?? null} onChange={(v) => patch({ pastYears: v })} />
              {area('past-note', 'pastNote', 'À préciser', 'Facultatif · ex. huit ans de football en club, danse enfant', 200)}
            </>
          ) : null}
          {next}
        </>
      ),
    },
    coaching: {
      title: you('As-tu déjà suivi un programme ?', `${firstName} a-t-il ou elle déjà suivi un programme ?`),
      body: (
        <>
          <AnswerList labelledBy={Q_ID} value={b.coaching ?? null} options={chips(COACHINGS, COACHING_LABELS)}
            onPick={(v) => (v === 'never' ? pick({ coaching: v, coachingNote: null }) : patch({ coaching: v }))} />
          {b.coaching && b.coaching !== 'never' ? area('coaching-note', 'coachingNote', you('Ce qui t’a aidé, ce qui ne t’a pas convenu', 'Ce qui a aidé, ce qui n’a pas convenu'), 'Facultatif · ex. trop de séances, aucun retour, bon groupe', 400) : null}
          {next}
        </>
      ),
    },
    breakWhy: {
      title: you('Pourquoi t’étais-tu arrêté·e ?', 'Pourquoi cet arrêt ?'),
      hint: 'Plusieurs choix possibles.',
      body: (
        <>
          <ChipChecks legend="Raisons de l’arrêt" hideLegend options={chips(BREAK_REASONS, BREAK_REASON_LABELS)} value={b.breakReasons ?? []} onChange={(v) => patch({ breakReasons: v })} />
          {noHealth}
          {next}
        </>
      ),
    },
    why: {
      title: hasDeclaredGoal(bilan) ? you('Pourquoi cet objectif compte pour toi ?', `Pourquoi cet objectif compte pour ${firstName} ?`) : you('Qu’est-ce que tu viens chercher ?', `Que vient chercher ${firstName} ?`),
      hint: goal ?? undefined,
      body: (
        <>
          {area('goal-why', 'goalWhy', you('Avec tes mots', 'Avec ses mots'), 'Facultatif · ex. le faire avec ma sœur, me prouver que j’en suis capable', 500)}
          {area('goal-vision', 'goalVision', you('Et dans un an, où aimerais-tu en être ?', 'Et dans un an ?'), 'Facultatif · ex. courir trois fois par semaine sans me forcer', 400)}
          {noHealth}
          {next}
        </>
      ),
    },
    ambition: {
      title: you('Le jour de ta course, qu’est-ce qui compte le plus ?', 'Le jour de la course, qu’est-ce qui compte le plus ?'),
      hint: goal ?? undefined,
      body: <><AnswerList labelledBy={Q_ID} value={b.ambition ?? null} options={chips(AMBITIONS, AMBITION_LABELS)} onPick={(v) => pick({ ambition: v })} />{next}</>,
    },
    event: {
      title: you('Ta course, plus précisément', 'La course, plus précisément'), hint: goal ?? undefined,
      body: (
        <>
          {needsKm(bilan.goalDistance) ? (
            <Grid min={140} gap={4}>
              <Field id="goal-km" label="Distance (km)" hint={badNums.km ? undefined : 'Facultatif'} error={badNums.km}>
                <Input id="goal-km" hasHint={!badNums.km} inputMode="decimal" maxLength={7} value={nums.km} invalid={!!badNums.km} onChange={(e) => setNums({ ...nums, km: e.target.value })} />
              </Field>
              {needsClimb(bilan.goalDistance, sport) ? (
                <Field id="goal-climb" label="Dénivelé (m D+)" hint={badNums.climb ? undefined : 'Facultatif'} error={badNums.climb}>
                  <Input id="goal-climb" hasHint={!badNums.climb} inputMode="numeric" maxLength={6} value={nums.climb} invalid={!!badNums.climb} onChange={(e) => setNums({ ...nums, climb: e.target.value })} />
                </Field>
              ) : null}
            </Grid>
          ) : null}
          {asksGoalDone(bilan, b) ? (
            <ChipChoice name="goal-done" idPrefix="goal-done" legend={you('As-tu déjà fait cette épreuve ?', 'Déjà fait cette épreuve ?')} options={chips(GOAL_DONES, GOAL_DONE_LABELS)} value={b.goalDone ?? null} onChange={(v) => patch({ goalDone: v })} />
          ) : null}
          {asksGoalDone(bilan, b) && (b.goalDone === 'once' || b.goalDone === 'several') && bilan.goalDistance !== 'trail' && bilan.goalDistance !== 'cyclo' ? (
            <Field id="goal-best" label={you('Ton meilleur chrono', 'Meilleur chrono')} hint={badNums.best ? undefined : 'Facultatif · ex. 3h45 ou 52:30'} error={badNums.best}>
              <Input id="goal-best" hasHint={!badNums.best} autoComplete="off" maxLength={12} value={nums.best} invalid={!!badNums.best} onChange={(e) => setNums({ ...nums, best: e.target.value })} />
            </Field>
          ) : null}
          {next}
        </>
      ),
    },
    confidence: {
      title: you('Aujourd’hui, à quel point y crois-tu ?', `À quel point ${firstName} y croit ?`),
      hint: goal ?? undefined,
      body: (
        <>
          <ScaleChoice name="confidence" idPrefix="confidence" legend={<span className="ds-visually-hidden">Confiance de 1 à 5</span>} min={1} max={5} lowLabel="Pas vraiment" highLabel="À fond" value={b.confidence ?? null} onChange={(v) => patch({ confidence: v })} />
          {next}
        </>
      ),
    },
    otherRaces: {
      title: you('D’autres courses en vue ?', 'D’autres courses en vue ?'),
      hint: you('En plus de ton objectif.', 'En plus de l’objectif.'),
      body: <><OtherRaceFields rows={others} onChange={setOthers} sports={sports} today={today} showErrors={showErrors} />{next}</>,
    },
    now: {
      title: you('Toi, au quotidien', `${firstName} au quotidien`),
      body: (
        <>
          <ChipChoice name="age-band" idPrefix="age-band" legend={you('Ton âge', 'Âge')} options={chips(AGE_BANDS, AGE_BAND_LABELS)} value={b.ageBand ?? null} onChange={(v) => patch({ ageBand: v })} />
          <ChipChoice name="sessions-wanted" idPrefix="sessions-wanted" legend={you('Combien de séances par semaine aimerais-tu faire ?', 'Séances souhaitées par semaine')}
            options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: n === 7 ? '7 ou plus' : String(n) }))} value={b.sessionsWanted ?? null} onChange={(v) => patch({ sessionsWanted: v })} />
          {sport === 'running' || sport === 'trail' || sport === 'cycling' ? (
            <Field id="weekly-km" label={you('Combien de kilomètres fais-tu par semaine en ce moment ?', 'Kilomètres par semaine en ce moment')} hint={badNums.week ? undefined : 'En moyenne sur 4 semaines'} error={badNums.week}>
              <Input id="weekly-km" hasHint={!badNums.week} inputMode="numeric" maxLength={4} value={nums.week} invalid={!!badNums.week} onChange={(e) => setNums({ ...nums, week: e.target.value })} />
            </Field>
          ) : null}
          {['running', 'trail', 'cycling', 'triathlon', 'duathlon'].includes(sport) ? (
            <ChipChoice name="hills" idPrefix="hills" legend={you('As-tu des côtes pour t’entraîner ?', 'Des côtes pour s’entraîner ?')} options={chips(HILLS, HILLS_LABELS)} value={b.hills ?? null} onChange={(v) => patch({ hills: v })} />
          ) : null}
          {area('fixed-sessions', 'fixedSessions', you('Tes séances déjà fixées', 'Séances déjà fixées'), 'Facultatif · ex. club le mardi soir, natation le jeudi midi', 200)}
          {next}
        </>
      ),
    },
    habits: {
      title: you('Ce qui te fait avancer', `Ce qui fait avancer ${firstName}`), hint: 'Plusieurs choix possibles.',
      body: (
        <>
          <ChipChecks legend={you('Qu’est-ce qui te fait tenir ?', 'Ce qui fait tenir')} options={chips(DRIVES, DRIVE_LABELS)} value={b.drives ?? []} onChange={(v) => patch({ drives: v })} />
          <ChipChecks legend={you('Et qu’est-ce qui te fait décrocher ?', 'Ce qui fait décrocher')} options={chips(OBSTACLES, OBSTACLE_LABELS)} value={b.obstacles ?? []} onChange={(v) => patch({ obstacles: v })} />
          <ChipChoice name="coach-style" idPrefix="coach-style" legend={you('Comment aimes-tu être suivi·e ?', 'Suivi préféré')} options={chips(COACH_STYLES, COACH_STYLE_LABELS)} value={b.coachStyle ?? null} onChange={(v) => patch({ coachStyle: v })} />
          {area('expectations', 'expectations', you('Ce que tu attends de ton coach', 'Ce qui est attendu de toi'), 'Facultatif · en une ou deux phrases', 400)}
          {noHealth}
          {next}
        </>
      ),
    },
    recap: {
      title: you('Tes réponses, avant de finir', `Réponses · ${firstName}`),
      hint: 'Touche une ligne pour la modifier.',
      body: (
        <>
          <RecapList rows={backgroundSteps(bilan, b).filter((x) => x !== 'recap').map((x) => ({ key: x, label: ROW_LABELS[x], value: rowValue(x, b, coach) ?? NONE }))}
            onEdit={(k) => { setFromRecap(true); go(k as BackgroundStep, b); }} />
          <Button variant="coach" size="lg" block icon={coach ? 'check' : 'send'} loading={sending} onClick={() => void finish()}>{coach ? 'Terminer' : 'Envoyer à mon coach'}</Button>
        </>
      ),
    },
  };
  const q = Q[step];
  const section = backgroundSection(step);
  return (
    <BilanShell topRef={top} intro={moved ? null : intro} idx={idx} total={steps.length} saved={saved} title={q.title} hint={q.hint}
      onBack={() => { if (idx > 0) { setFromRecap(false); go(steps[idx - 1]!, withFields(b)); } }}
      section={section ? (coach ? COACH_SECTIONS : BACKGROUND_SECTION_LABELS)[section] : null}
      footer={step === 'recap' || fromRecap ? null : (
        <Button variant="ghost" size="sm" onClick={() => { if (blocked) { setShowErrors(true); return; } go('recap', withFields(b)); }}>M’arrêter là et relire</Button>
      )}>
      {problem ? <Banner tone="danger" title="Enregistrement impossible">{problem}</Banner> : null}
      {q.body}
    </BilanShell>
  );
}

const ROW_LABELS: Record<BackgroundStep, string> = {
  races: 'Courses déjà faites', peak: 'Plus grosse période', pastSports: 'Sports pratiqués', coaching: 'Programme déjà suivi', breakWhy: 'Raison de l’arrêt', why: 'Pourquoi, et dans un an',
  ambition: 'Le jour de la course', event: 'La course', confidence: 'Confiance', otherRaces: 'Autres courses en vue', now: 'Au quotidien', habits: 'Ce qui fait avancer', recap: '',
};
const cut = (t: string | null | undefined) => (t?.trim() ? `« ${t.trim().length > 90 ? `${t.trim().slice(0, 88)}…` : t.trim()} »` : null);
function rowValue(x: BackgroundStep, b: Background, coach: boolean): string | null {
  const join = (list: (string | number | null | undefined | false)[]) => list.filter(Boolean).join(' · ') || null;
  switch (x) {
    case 'races': return b.races?.length ? b.races.map(describeRace).join(' ; ') : b.raced === false ? 'Pas encore' : b.raced ? 'Oui' : null;
    case 'peak': return describePeak(b);
    case 'pastSports': return join([b.pastSports?.map((v) => PAST_SPORT_LABELS[v]).join(', '), b.pastYears && PAST_YEARS_LABELS[b.pastYears].toLowerCase(), cut(b.pastNote)]);
    case 'coaching': return join([b.coaching && COACHING_SHORT[b.coaching], cut(b.coachingNote)]);
    case 'breakWhy': return join([b.breakReasons?.map((v) => BREAK_REASON_LABELS[v]).join(', ')]);
    case 'why': return join([cut(b.goalWhy), cut(b.goalVision)]);
    case 'ambition': return b.ambition ? AMBITION_LABELS[b.ambition] : null;
    case 'event': return join([describeCourse(b.goalKm, b.goalClimbM), b.goalDone && `Déjà fait : ${GOAL_DONE_LABELS[b.goalDone].toLowerCase()}`, b.goalBestSeconds && `meilleur chrono ${formatChrono(b.goalBestSeconds)}`]);
    case 'confidence': return b.confidence ? `${b.confidence} sur 5` : null;
    case 'otherRaces': return b.otherRaces?.length ? b.otherRaces.map(describeOtherRace).join(' ; ') : null;
    case 'now': return join([b.ageBand && AGE_BAND_LABELS[b.ageBand], b.sessionsWanted && `${b.sessionsWanted} séance${b.sessionsWanted > 1 ? 's' : ''} souhaitée${b.sessionsWanted > 1 ? 's' : ''}`,
      b.weeklyKm != null && `${b.weeklyKm} km par semaine`, b.hills && `côtes : ${HILLS_SHORT[b.hills].toLowerCase()}`, cut(b.fixedSessions)]);
    case 'habits': return join([b.drives?.length && `Tient grâce à : ${b.drives.map((v) => (coach ? DRIVE_SHORT[v] : DRIVE_LABELS[v].toLowerCase())).join(', ')}`, b.obstacles?.length && `décroche avec : ${b.obstacles.map((v) => (coach ? OBSTACLE_SHORT[v] : OBSTACLE_LABELS[v].toLowerCase())).join(', ')}`,
      b.coachStyle && `suivi : ${COACH_STYLE_SHORT[b.coachStyle].toLowerCase()}`, cut(b.expectations)]);
    default: return null;
  }
}
