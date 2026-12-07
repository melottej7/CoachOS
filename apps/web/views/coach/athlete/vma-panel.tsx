'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  addDays, distanceShort, chronoShort, EFFORT_DISTANCES, formatLongDate, formatPace, formatShortDate, parseChrono, parseDistance, vmaFromEffort,
  vmaTestWorkout, VMA_ORIGIN_LABELS, VMA_TESTS, type ReferenceSource, type VmaTestKind, type VmaWay,
} from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, Cluster, Disclosure, Field, Input, LinkButton, Stack, Text, Textarea, ChoiceGroup, ChipChoice } from '@/design';
import type { VmaAdviceView, VmaHelp } from '@/server/commands/vma-help';
import s from './vma-panel.module.css';

const dec = (x: number) => String(x).replace('.', ',');

/**
 * D-270 · « Renseigner la VMA » de quatre façons, demande du fondateur du 7 décembre : prévoir un test (brouillon à
 * publier), l’estimer d’après une course récente (formule, avis de l’IA si besoin), la déduire de ses entraînements
 * (D-266) ou l’écrire à la main. Rien n’est enregistré sans le coach ; la VMA garde son origine, sa date et sa
 * justification. Valider ferme la tâche « Renseigner la VMA ».
 */
export function VmaPanel({ wid, aid, first }: { wid: string; aid: string; first: string }) {
  const [help, setHelp] = useState<VmaHelp | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [way, setWay] = useState<VmaWay | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const router = useRouter();
  const save = useIntent<unknown>();

  useEffect(() => {
    let live = true;
    fetch(`/api/v1/workspaces/${wid}/athletes/${aid}/vma-help`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return (await r.json()) as VmaHelp; })
      .then((h) => { if (live) setHelp(h); })
      .catch(() => { if (live) setLoadError(true); });
    return () => { live = false; };
  }, [wid, aid]);

  async function keep(vmaKmh: number, origin: ReferenceSource, label: string, measuredOn?: string | null, basis?: string | null) {
    const r = await save.run('PUT', `/api/v1/workspaces/${wid}/athletes/${aid}/references`, { vmaKmh, origin, measuredOn: measuredOn ?? null, basis: basis ?? null });
    if (r) {
      setSaved(`VMA de ${first} : ${dec(vmaKmh)} km/h, ${label}. Ses allures et ses distances suivent.`);
      // La tâche se ferme d’elle-même : on laisse le temps de lire.
      window.setTimeout(() => router.refresh(), 1500);
    }
  }

  if (loadError) return <Text size="sm" tone="danger" role="alert">Impossible de charger les données de {first}. Réessaie.</Text>;
  if (!help) return <Text size="sm" muted role="status">Chargement…</Text>;
  if (saved) return <Text tone="success" role="status">{saved}</Text>;
  const first_ = help.first || first;
  const sessionsHint = help.fromRuns ? `${dec(help.fromRuns.vmaKmh)} km/h d’après ses sorties`
    : help.deduction ? `${dec(help.deduction.vmaKmh)} km/h, ${VMA_ORIGIN_LABELS[help.deduction.origin]}` : 'pas encore de sortie mesurée';
  const serverError = save.error?.kind === 'error' ? save.error.fields[0]?.rule ?? save.error.message : save.error ? 'Connexion perdue. Réessaie.' : null;

  return (
    <section className={s.panel} aria-label={`Renseigner la VMA de ${first_}`}>
      <Stack gap={4}>
        {help.vmaKmh !== null ? <Text size="sm">VMA déjà renseignée : {dec(help.vmaKmh)} km/h. Une nouvelle valeur la remplace.</Text> : null}
        <div className={s.ways}>
          <ChoiceGroup<VmaWay> legend={`Comment trouver la VMA de ${first_} ?`} hint="Rien n’est enregistré sans toi." name="vma-way" columns={4} value={way} onChange={setWay}
            options={[
              { value: 'test', label: 'Prévoir un test', icon: 'calendar', hint: help.plannedTest ? `prévu le ${formatShortDate(help.plannedTest.on)}` : '6 minutes ou 5 km' },
              { value: 'performance', label: 'Course récente', icon: 'flag', hint: 'ex. 10 km en 45 min' },
              { value: 'sessions', label: 'Ses entraînements', icon: 'chart', hint: sessionsHint },
              { value: 'manual', label: 'À la main', icon: 'edit', hint: 'tu la connais' },
            ]} />
        </div>
        {way === 'test' ? <TestWay wid={wid} aid={aid} first={first_} help={help} /> : null}
        {way === 'performance' ? <PerformanceWay wid={wid} aid={aid} first={first_} help={help} pending={save.pending} onKeep={keep} /> : null}
        {way === 'sessions' ? <SessionsWay first={first_} help={help} pending={save.pending} onKeep={keep} onTest={() => setWay('test')} /> : null}
        {way === 'manual' ? <ManualWay pending={save.pending} onKeep={keep} /> : null}
        {serverError ? <Text size="sm" tone="danger" role="alert">{serverError}</Text> : null}
      </Stack>
    </section>
  );
}

type Keep = (vmaKmh: number, origin: ReferenceSource, label: string, measuredOn?: string | null, basis?: string | null) => Promise<void>;

/** Prévoir un test : brouillon au jour proposé, puis « Publier » ; la mesure revient dans son retour (D-263). */
function TestWay({ wid, aid, first, help }: { wid: string; aid: string; first: string; help: VmaHelp }) {
  const [kind, setKind] = useState<VmaTestKind>('vma6');
  const [on, setOn] = useState(help.proposedTestOn);
  const [draft, setDraft] = useState<{ id: string; revision: number; title: string; on: string; published: boolean } | null>(help.plannedTest);
  const create = useIntent<{ id: string; workingRevision: number }>();
  const publish = useIntent<unknown>();
  const tomorrow = addDays(help.today, 1);
  const href = (id: string) => `/coach/${wid}/athletes/${aid}/workouts/${id}`;
  const err = (e: typeof create.error) => (e?.kind === 'error' ? e.fields[0]?.rule ?? e.message : e ? 'Connexion perdue. Réessaie.' : null);

  if (draft) {
    return (
      <Stack gap={2}>
        <Text size="sm">« {draft.title} » {draft.published ? 'est publié' : 'est prévu en brouillon'} pour le {formatLongDate(draft.on).toLowerCase()}.
          {draft.published ? ` ${first} le voit dans sa semaine.` : ` ${first} ne le voit qu’une fois publié.`}</Text>
        <Cluster gap={2}>
          {draft.published ? null : (
            <Button size="sm" variant="primary" icon="send" loading={publish.pending}
              onClick={async () => { if (await publish.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: [{ id: draft.id, revision: draft.revision }] })) setDraft({ ...draft, published: true }); }}>
              Publier le test</Button>
          )}
          <LinkButton size="sm" href={href(draft.id)} icon="arrowRight">Ouvrir la séance</LinkButton>
        </Cluster>
        <Text size="sm" muted>Quand {first} aura noté sa mesure dans son retour, tu valideras sa VMA d’un clic dans Retours.</Text>
        {err(publish.error) ? <Text size="sm" tone="danger" role="alert">{err(publish.error)}</Text> : null}
      </Stack>
    );
  }
  return (
    <Stack gap={3}>
      <ChipChoice<VmaTestKind> legend="Test" name="vma-test" clearable={false} value={kind} onChange={(v) => v && setKind(v)}
        options={(['vma6', '5k'] as const).map((k) => ({ value: k, label: VMA_TESTS[k].label }))} />
      <Text size="sm" muted>{VMA_TESTS[kind].hint}. 15 minutes d’échauffement, le test, 10 minutes très faciles.</Text>
      <Field id="vma-test-date" label="Jour" hint="Le premier jour libre est proposé">
        <Input id="vma-test-date" type="date" min={tomorrow} value={on} hasHint onChange={(e) => setOn(e.target.value)} className={s.date} />
      </Field>
      <Cluster gap={2}>
        <Button size="sm" variant="primary" icon="plus" loading={create.pending} disabled={!on}
          onClick={async () => {
            const r = await create.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts`, vmaTestWorkout(kind, on, help.timeZone));
            if (r) setDraft({ id: r.id, revision: r.workingRevision, title: VMA_TESTS[kind].title, on, published: false });
          }}>Créer le brouillon</Button>
      </Cluster>
      {err(create.error) ? <Text size="sm" tone="danger" role="alert">{err(create.error)}</Text> : null}
    </Stack>
  );
}

/** Course récente : distance, temps, date, dénivelé ; la formule tout de suite, l’avis de l’IA si le coach le veut. */
function PerformanceWay({ wid, aid, first, help, pending, onKeep }: { wid: string; aid: string; first: string; help: VmaHelp; pending: boolean; onKeep: Keep }) {
  const [distance, setDistance] = useState('');
  const [time, setTime] = useState('');
  const [on, setOn] = useState(help.today);
  const [climb, setClimb] = useState('');
  const [context, setContext] = useState('');
  const [advice, setAdvice] = useState<VmaAdviceView | null>(null);
  const ask = useIntent<VmaAdviceView>();
  const meters = parseDistance(distance);
  const seconds = parseChrono(time);
  const elevation = climb.trim() === '' ? null : Number(climb);
  const climbBad = elevation !== null && !(Number.isInteger(elevation) && elevation >= 0 && elevation <= 5000);
  const est = meters && seconds && !climbBad ? vmaFromEffort({ meters, seconds, elevationM: elevation, doneOn: on || null }) : null;
  const errs = {
    distance: distance.trim() && !meters ? 'Une distance comme 10 ou 21,1 (km), ou 1500 m' : null,
    time: time.trim() && !seconds ? 'Un temps comme 45:00 ou 1h52' : null,
  };
  const outOfRange = meters && seconds && !climbBad && !est;
  const chip = EFFORT_DISTANCES.find((d) => d.meters === meters)?.meters ?? null;
  const askError = ask.error?.kind === 'error' ? ask.error.fields[0]?.rule ?? ask.error.message : ask.error ? 'Connexion perdue. Réessaie.' : null;

  return (
    <Stack gap={3}>
      <ChipChoice<number> legend="Course" name="vma-perf-distance" clearable={false} value={chip}
        onChange={(v) => { if (v) setDistance(dec(v / 1000)); setAdvice(null); }}
        options={EFFORT_DISTANCES.map((d) => ({ value: d.meters, label: d.label }))} />
      <div className={s.fields}>
        <Field id="vma-perf-km" label="Distance" hint="En km, ou 1500 m" error={errs.distance}>
          <span className={s.unit}><Input id="vma-perf-km" inputMode="decimal" placeholder="10" value={distance} invalid={!!errs.distance} hasHint onChange={(e) => { setDistance(e.target.value); setAdvice(null); }} /> km</span>
        </Field>
        <Field id="vma-perf-time" label="Temps" hint="45:00 ou 1h52" error={errs.time}>
          <Input id="vma-perf-time" inputMode="text" placeholder="45:00" value={time} invalid={!!errs.time} hasHint onChange={(e) => { setTime(e.target.value); setAdvice(null); }} />
        </Field>
        <Field id="vma-perf-date" label="Date" hint="Le jour de la course">
          <Input id="vma-perf-date" type="date" max={help.today} value={on} hasHint onChange={(e) => { setOn(e.target.value); setAdvice(null); }} className={s.date} />
        </Field>
        <Field id="vma-perf-climb" label="Dénivelé positif" hint="Facultatif, en mètres" error={climbBad ? 'Un nombre de mètres, 5 000 au plus' : null}>
          <span className={s.unit}><Input id="vma-perf-climb" inputMode="numeric" placeholder="0" value={climb} invalid={climbBad} hasHint onChange={(e) => { setClimb(e.target.value); setAdvice(null); }} /> m</span>
        </Field>
      </div>
      {outOfRange ? <Text size="sm" tone="danger" role="alert">Cette course ne donne pas de VMA plausible : vérifie la distance et le temps, ou prévois un test.</Text> : null}
      {est ? (
        <div className={s.result} role="group" aria-label="VMA estimée d’après la course">
          <Text><strong>VMA estimée : {dec(est.vmaKmh)} km/h</strong></Text>
          <Text size="sm" muted>{est.formula}</Text>
          <Cluster gap={2}>
            <Button size="sm" variant="primary" icon="check" loading={pending}
              onClick={() => void onKeep(est.vmaKmh, 'performance', 'estimée d’après une course récente', on || null, est.basis)}>Mettre la VMA à {dec(est.vmaKmh)} km/h</Button>
          </Cluster>
          {help.ai ? (
            <Disclosure summary="Demander l’avis de l’IA (chaleur, parcours, forme…)">
              <Stack gap={2}>
                <Field id="vma-perf-context" label="Précisions" hint="Facultatif · ex. « il faisait 30 °C », « parcours en côte », « pas couru à fond »">
                  <Textarea id="vma-perf-context" rows={2} maxLength={500} value={context} hasHint onChange={(e) => setContext(e.target.value)} />
                </Field>
                <Cluster gap={2}>
                  <Button size="sm" icon="speech" loading={ask.pending}
                    onClick={async () => {
                      const r = await ask.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/vma-advice`, { meters, seconds, elevationM: elevation, doneOn: on, ...(context.trim() ? { context: context.trim() } : {}) });
                      if (r) setAdvice(r);
                    }}>Demander à l’IA</Button>
                </Cluster>
                {askError ? <Text size="sm" tone="danger" role="alert">{askError}</Text> : null}
                {advice ? (
                  <div className={s.result} role="group" aria-label="Avis de l’IA">
                    {advice.advice.status === 'ready' && advice.advice.vmaKmh !== null ? <Text><strong>L’IA propose {dec(advice.advice.vmaKmh)} km/h</strong></Text> : <Text><strong>L’IA ne propose pas de valeur</strong></Text>}
                    <Text size="sm">{advice.advice.explication}</Text>
                    {advice.advice.status === 'ready' && advice.advice.vmaKmh !== null ? (
                      <Cluster gap={2}>
                        <Button size="sm" variant="primary" icon="check" loading={pending}
                          onClick={() => void onKeep(advice.advice.vmaKmh!, 'performance', 'estimée d’après une course récente, avec l’IA', on || null, `${est.basis}, avis de l’IA`.slice(0, 160))}>
                          Mettre la VMA à {dec(advice.advice.vmaKmh)} km/h</Button>
                      </Cluster>
                    ) : null}
                    <Text size="sm" muted>{advice.source === 'simulation' ? 'IA en simulation : réponse d’exemple.' : 'Proposition de l’IA, à vérifier.'} Seule la course saisie ici lui est envoyée, sans le nom de {first}.</Text>
                  </div>
                ) : null}
              </Stack>
            </Disclosure>
          ) : null}
        </div>
      ) : null}
    </Stack>
  );
}

/** Ses entraînements : D-266, les sorties retenues et le calcul ; sinon son résultat ou son bilan ; sinon un test. */
function SessionsWay({ first, help, pending, onKeep, onTest }: { first: string; help: VmaHelp; pending: boolean; onKeep: Keep; onTest: () => void }) {
  if (help.fromRuns) {
    const r = help.fromRuns;
    return (
      <div className={s.result} role="group" aria-label="VMA déduite de ses entraînements">
        <Text><strong>VMA déduite : {dec(r.vmaKmh)} km/h</strong></Text>
        <Text size="sm" muted>{r.formula}</Text>
        <ul className={s.runs}>
          {help.runs.map((x) => (
            <li key={`${x.on}-${x.meters}-${x.seconds}`}>
              <Text size="sm" as="span">{formatShortDate(x.on)}{x.title ? ` · ${x.title}` : ''} · {distanceShort(x.meters)} en {chronoShort(x.seconds)} · {formatPace(Math.round(x.seconds / (x.meters / 1000)))}</Text>
            </li>
          ))}
        </ul>
        <Cluster gap={2}>
          <Button size="sm" variant="primary" icon="check" loading={pending}
            onClick={() => void onKeep(r.vmaKmh, 'sessions', 'déduite de ses entraînements', help.today, r.basis)}>Mettre la VMA à {dec(r.vmaKmh)} km/h</Button>
        </Cluster>
      </div>
    );
  }
  if (help.deduction) {
    const x = help.deduction;
    const origin: ReferenceSource = x.origin === 'bilan' ? 'bilan' : x.origin === 'performance' ? 'performance' : 'sessions';
    return (
      <div className={s.result} role="group" aria-label="VMA déduite de ce que l’élève a transmis">
        <Text size="sm">Pas encore de sortie avec distance et durée dans ses retours. Ce que {first} a transmis donne :</Text>
        <Text><strong>{dec(x.vmaKmh)} km/h</strong>, {VMA_ORIGIN_LABELS[x.origin]}{x.from ? ` (${x.from})` : ''}.</Text>
        <Cluster gap={2}>
          <Button size="sm" variant="primary" icon="check" loading={pending}
            onClick={() => void onKeep(x.vmaKmh, origin, VMA_ORIGIN_LABELS[x.origin], help.today, x.from)}>Mettre la VMA à {dec(x.vmaKmh)} km/h</Button>
        </Cluster>
      </div>
    );
  }
  return (
    <Stack gap={2}>
      <Text size="sm">Pas encore de sortie avec distance et durée dans les retours de {first} (il en faut une de 2 km et 10 minutes au moins, depuis 4 mois). Un test donnera une VMA juste.</Text>
      <Cluster gap={2}><Button size="sm" icon="calendar" onClick={onTest}>Prévoir un test</Button></Cluster>
    </Stack>
  );
}

/** À la main : un champ en km/h. */
function ManualWay({ pending, onKeep }: { pending: boolean; onKeep: Keep }) {
  const [text, setText] = useState('');
  const v = text.trim() === '' ? null : Number(text.replace(',', '.'));
  const bad = v !== null && !(Number.isFinite(v) && v >= 6 && v <= 30);
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (v !== null && !bad) void onKeep(Math.round(v * 10) / 10, 'coach', 'fixée par toi'); }}>
      <Stack gap={3}>
        <Field id="vma-manual" label="VMA" hint="En km/h, entre 6 et 30" error={bad ? 'Un nombre entre 6 et 30 km/h' : null}>
          <span className={s.unit}><Input id="vma-manual" inputMode="decimal" placeholder="15,5" value={text} invalid={bad} hasHint onChange={(e) => setText(e.target.value)} /> km/h</span>
        </Field>
        <Cluster gap={2}><Button type="submit" size="sm" variant="primary" icon="check" loading={pending} disabled={v === null || bad}>Enregistrer la VMA</Button></Cluster>
      </Stack>
    </form>
  );
}
