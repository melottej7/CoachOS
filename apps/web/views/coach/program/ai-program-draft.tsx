'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AI_PROGRAM_CHUNK_WEEKS, AI_PROGRAM_MAX_WEEKS, AI_PROGRAM_REQUEST_MAX, describeBlock, formatDuration, formatShortDate, formatWeekday, INTENSITY_BAND_LABELS, INTENSITY_BANDS, intensityMix, parseNotation,
  SPORT_LABELS, structureTotals, type IntensityBand, type Sport,
} from '@coachos/domain';
import { appendSaid, DictateButton } from '@/components/dictate-button';
import { useIntent } from '@/components/use-intent';
import { Badge, Banner, Button, Card, Cluster, Disclosure, Field, Input, LinkButton, Stack, Text, Textarea, WeekBars, type ChartSeries } from '@/design';
import s from '@/views/coach/workout/builder.module.css';
import v from './ai-program-draft.module.css';
import { useGestureClock } from '@/components/gesture-clock';

/**
 * IA-3 (D-191) · « Préparer un programme avec l’IA ». Le coach écrit sa demande ; l’IA rend un brouillon semaine par
 * semaine (intention, séances en notation) avec ce qu’elle a lu ; le coach corrige chaque séance, puis « Enregistrer en
 * brouillon » : rien n’est publié, la publication reste la commande habituelle. D-240 : sous le brouillon, le coach
 * ajoute des informations ou demande des changements ; l’IA repart du programme relu, retouches comprises. D-241 : vue
 * d’ensemble d’abord (volume par semaine, une ligne par séance : jour, titre, durée) ; le détail s’ouvre sur la séance.
 * D-250 : jusqu’à 52 semaines ; au-delà de 12, l’IA écrit par tranches de 12, enchaînées sans geste du coach.
 */

type Session = { date: string; day: number; sport: Sport; title: string; notation: string; lines: { text: string; error: string | null }[]; minutes: number; ok: boolean };
interface Answer {
  suggestionId: string; source: 'simulation' | 'claude'; status: 'ready' | 'abstain'; intention: string; note: string;
  version: number; changes: string[];
  weeks: number; written: number;
  program: { weeks: { number: number; monday: string; intention: string; minutes: number; sessions: Session[] }[]; risks: { level: string; text: string }[]; ok: boolean };
  read: { name: string; ok: boolean }[];
  /** D-261 : squelette de la méthode CoachOS (élève en endurance). */
  method?: { notes: string[]; weeks: { number: number; phase: string; minutes: number; long: number; sessions: number; quality: number; test: string | null; race: boolean }[] } | null;
}

/** D-243 : couleurs des zones du produit (Z2, Z3, Z6) ; renforcement en neutre. Toujours avec libellé et pourcentage. */
const BAND_COLORS: Record<IntensityBand, string> = { easy: 'var(--ds-z2)', specific: 'var(--ds-z3)', intense: 'var(--ds-z6)', strength: 'var(--ds-ink-2)' };
const SERIES: ChartSeries[] = INTENSITY_BANDS.map((b) => ({ key: b, label: INTENSITY_BAND_LABELS[b], color: BAND_COLORS[b] }));
const SHORT: Record<IntensityBand, string> = { easy: 'Endurance', specific: 'Spécifique', intense: 'Intense', strength: 'Renforcement' };

const READ_LABELS: Record<string, string> = {
  listerExercices: 'la bibliothèque et les machines', lireGroupe: 'le groupe', lireEleve: 'le profil et les repères', lireChargesRecentes: 'les charges réalisées',
  lireSeancesBibliotheque: 'tes séances de bibliothèque', lireSeancesPrevues: 'les séances déjà prévues',
};

export function AiProgramDraft({ wid, target, targetLabel, defaultMonday, calendarHref, defaultText = '', defaultWeeks = 4 }: {
  wid: string; target: { kind: 'athlete' | 'team'; id: string }; targetLabel: string; defaultMonday: string; calendarHref: string;
  /** D-245 : demande et durée reprises de l’analyse de l’objectif. */
  defaultText?: string; defaultWeeks?: number;
}) {
  // D-264 : temps actif pour créer ce programme avec l’IA (« Mon temps »), de la demande à l’enregistrement.
  const clock = useGestureClock(wid, 'program', 'ai');
  const [text, setText] = useState(defaultText.slice(0, AI_PROGRAM_REQUEST_MAX));
  const [weeks, setWeeks] = useState(Math.max(1, Math.min(AI_PROGRAM_MAX_WEEKS, defaultWeeks)));
  const [monday, setMonday] = useState(defaultMonday);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<number | null>(null);
  const [change, setChange] = useState('');
  const ask = useIntent<Answer>();
  const save = useIntent<{ created: number }>();
  /** D-252 : publier d’un geste ce qui vient d’être enregistré. */
  const pub = useIntent<{ published: number }>();
  const [published, setPublished] = useState<number | null>(null);
  const revise = useIntent<Answer>();
  const more = useIntent<Answer>();
  /** D-250 : tour d’écriture en cours ; une nouvelle demande, une modification ou « Écarter » arrêtent la suite. */
  const round = useRef(0);
  const top = useRef<HTMLDivElement>(null);
  // Nouvelle version : retour en haut du brouillon pour voir ce qui a changé.
  useEffect(() => { if (answer && answer.version > 1) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [answer]);

  const key = (w: number, i: number) => `${w}-${i}`;
  // D-242 : une ligne non lue reste dans la séance (à corriger), jamais retirée en silence : sinon la séance
  // s’enregistrerait sans elle (ex. les blocs à allure marathon d’une sortie longue).
  const notationOf = (w: number, i: number, x: Session) => edits[key(w, i)] ?? (x.lines.some((l) => l.error) ? x.lines.map((l) => l.text).join(' + ') : x.notation);
  /** Durée suivant la notation en cours (retouches comprises) ; celle du serveur si la séance ne se lit pas. */
  const minutesOf = (w: number, i: number, x: Session) => {
    const r = parseNotation(notationOf(w, i, x), x.sport);
    return r.errors.length || !r.blocks.length ? x.minutes : Math.round(structureTotals(r.blocks, { sport: x.sport }).seconds / 60);
  };
  const weekMinutes = (w: Answer['program']['weeks'][number]) => w.sessions.reduce((n, x, i) => n + minutesOf(w.number, i, x), 0);
  /** D-243 : minutes de la semaine par bande d’intensité (séances lisibles seulement), à l’échelle de leur durée. */
  const weekMix = (w: Answer['program']['weeks'][number]) => {
    const out: Record<IntensityBand, number> = { easy: 0, specific: 0, intense: 0, strength: 0 };
    w.sessions.forEach((x, i) => {
      const r = parseNotation(notationOf(w.number, i, x), x.sport);
      if (r.errors.length || !r.blocks.length) return;
      const mix = intensityMix(r.blocks, x.sport);
      const sum = INTENSITY_BANDS.reduce((n, b) => n + mix[b], 0);
      if (sum) for (const b of INTENSITY_BANDS) out[b] += (mix[b] / sum) * minutesOf(w.number, i, x);
    });
    return out;
  };
  const pctText = (mix: Record<IntensityBand, number>) => {
    const sum = INTENSITY_BANDS.reduce((n, b) => n + mix[b], 0);
    return sum ? INTENSITY_BANDS.filter((b) => mix[b] > 0).map((b) => `${SHORT[b]} ${Math.round((mix[b] / sum) * 100)} %`).join(' · ') : '';
  };
  const hm = (min: number) => formatDuration(min * 60) ?? '';
  const all = answer?.program.weeks.flatMap((w) => w.sessions.map((x, i) => ({ w: w.number, i, x, notation: notationOf(w.number, i, x) }))) ?? [];
  const errors = all.filter((a) => { const r = parseNotation(a.notation, a.x.sport); return !a.notation.trim() || r.errors.length > 0 || !r.blocks.length; });
  const blocked = answer?.program.risks.some((r) => r.level === 'block') ?? false;

  /** D-250 : programme long, l’IA écrit la suite tranche après tranche ; s’arrête si une tranche n’avance pas. */
  async function writeRest(first: Answer, id: number) {
    let cur = first;
    while (cur.status === 'ready' && cur.written < cur.weeks && round.current === id) {
      const r = await more.run('POST', `/api/v1/workspaces/${wid}/ai-program/continue`, { suggestionId: cur.suggestionId });
      if (!r || round.current !== id) return;
      setAnswer(r);
      if (r.written <= cur.written) return;
      cur = r;
    }
  }
  async function propose() {
    setSaved(null); setPublished(null);
    const id = ++round.current;
    const r = await ask.run('POST', `/api/v1/workspaces/${wid}/ai-program`, { text, weeks, startMonday: monday, target });
    if (r && round.current === id) { setAnswer(r); setEdits({}); void writeRest(r, id); }
  }
  async function modify() {
    if (!answer) return;
    setSaved(null);
    const changed = answer.program.weeks.flatMap((w) => w.sessions.flatMap((x, i) => {
      const v = edits[key(w.number, i)];
      return v !== undefined && v.trim() !== x.notation.trim() ? [{ semaine: w.number, index: i, notation: v.trim() }] : [];
    }));
    const id = ++round.current;
    const r = await revise.run('POST', `/api/v1/workspaces/${wid}/ai-program/revise`, { suggestionId: answer.suggestionId, text: change, edits: changed });
    if (r && round.current === id) { setAnswer(r); setEdits({}); setChange(''); void writeRest(r, id); }
  }
  async function keep() {
    if (!answer) return;
    const r = await save.run('POST', `/api/v1/workspaces/${wid}/ai-program/save`, {
      suggestionId: answer.suggestionId, sessions: all.map((a) => ({ date: a.x.date, sport: a.x.sport, title: a.x.title, notation: a.notation })),
    });
    // D-252 : le programme reste sous les yeux, avec « Publier » tout de suite.
    if (r) { clock.done(); setSaved(r.created); setPublished(null); }
  }
  async function publishAll() {
    if (!answer) return;
    const r = await pub.run('POST', `/api/v1/workspaces/${wid}/ai-program/publish`, { suggestionId: answer.suggestionId });
    if (r) setPublished(r.published);
  }

  return (
    <Stack gap={5}>
      <Card pad={5}>
        <Stack gap={4}>
          <Field id="aip-text" label={`Ta demande pour ${targetLabel}`} hint="Donne tous les détails utiles : objectif et chrono, volume actuel, jours disponibles, séances clés, contraintes. Écris ou dicte, jusqu’à 10 000 caractères.">
            <Textarea id="aip-text" rows={Math.min(16, Math.max(4, Math.ceil(text.length / 45) + 1))} maxLength={AI_PROGRAM_REQUEST_MAX} value={text} onChange={(e) => setText(e.target.value)} hasHint />
          </Field>
          {text.length > AI_PROGRAM_REQUEST_MAX * 0.8 ? <Text size="sm" muted role="status">{text.length.toLocaleString('fr-FR')} / {AI_PROGRAM_REQUEST_MAX.toLocaleString('fr-FR')} caractères</Text> : null}
          <Cluster gap={4}>
            <Field id="aip-weeks" label="Semaines">
              <Input id="aip-weeks" type="number" inputMode="numeric" min={1} max={AI_PROGRAM_MAX_WEEKS} value={weeks}
                onChange={(e) => setWeeks(Math.max(1, Math.min(AI_PROGRAM_MAX_WEEKS, Math.round(Number(e.target.value) || 1))))} />
            </Field>
            <Field id="aip-monday" label="Premier lundi">
              <Input id="aip-monday" type="date" step={7} value={monday} onChange={(e) => setMonday(e.target.value)} />
            </Field>
          </Cluster>
          <Cluster gap={3}>
            <Button variant="primary" icon="bolt" loading={ask.pending} disabled={text.trim().length < 3 || revise.pending || more.pending} onClick={() => void propose()}>Préparer le programme</Button>
            {/* D-246 : dicter la demande, avec autant de détails qu’on veut. */}
            <DictateButton onSaid={(said) => setText((t) => appendSaid(t, said, AI_PROGRAM_REQUEST_MAX))} />
            {ask.pending ? <Text as="span" size="sm" muted role="status">{weeks > AI_PROGRAM_CHUNK_WEEKS
              ? `L’IA lit les données et rédige les ${AI_PROGRAM_CHUNK_WEEKS} premières semaines ; jusqu’à deux minutes, puis la suite s’écrit toute seule.`
              : 'L’IA lit les données et rédige ; jusqu’à deux minutes.'}</Text> : null}
          </Cluster>
          {ask.error ? <Text size="sm" tone="danger" role="alert">{ask.error.kind === 'error' ? (ask.error.fields?.[0]?.rule ?? ask.error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
        </Stack>
      </Card>


      {answer ? (
        <Stack gap={4} aria-live="polite">
          <div ref={top} style={{ scrollMarginTop: 72 }}>
            <Cluster gap={2}>
              <Text strong>Brouillon de programme</Text>
              <Badge tone={answer.source === 'claude' ? 'coach' : 'neutral'}>{answer.source === 'claude' ? 'CoachOS' : 'IA simulée'}</Badge>
              {answer.version > 1 ? <Badge tone="neutral">Version {answer.version}</Badge> : null}
            </Cluster>
          </div>
          {answer.changes.length ? (
            <details>
              <summary><Text as="span" size="sm" muted>{answer.changes.length} modification{answer.changes.length > 1 ? 's' : ''} demandée{answer.changes.length > 1 ? 's' : ''}</Text></summary>
              <ol>{answer.changes.map((c, k) => <li key={k}><Text as="span" size="sm" muted>{c}</Text></li>)}</ol>
            </details>
          ) : null}
          {answer.intention ? <Text>{answer.intention}</Text> : null}
          {answer.method ? (
            <Disclosure summary="Méthode CoachOS : les repères de ce programme">
              <ul className={v.methodNotes}>{answer.method.notes.map((n, k) => <li key={k}><Text as="span" size="sm">{n}</Text></li>)}</ul>
            </Disclosure>
          ) : null}
          {answer.note ? (answer.note.length > 220 && answer.program.weeks.length
            ? <Disclosure summary="Remarque de l’IA"><Text size="sm" prose>{answer.note}</Text></Disclosure>
            : <Text size="sm">{answer.note}</Text>) : null}
          {answer.status === 'ready' && answer.written < answer.weeks ? (
            <Banner tone={more.pending ? 'info' : 'warning'} title={`Semaines 1 à ${answer.written} prêtes sur ${answer.weeks}`}>
              {more.pending
                ? <Text as="span" size="sm" role="status">L’IA écrit les semaines {answer.written + 1} à {Math.min(answer.written + AI_PROGRAM_CHUNK_WEEKS, answer.weeks)} ; jusqu’à deux minutes. Tu peux déjà relire et retoucher les semaines prêtes.</Text>
                : <Cluster gap={3}>
                  <Text as="span" size="sm">La suite ne s’est pas écrite.</Text>
                  <Button size="sm" icon="bolt" onClick={() => { const id = ++round.current; void writeRest(answer, id); }}>Écrire la suite</Button>
                </Cluster>}
              {more.error ? <Text size="sm" tone="danger" role="alert">{more.error.kind === 'error' ? (more.error.fields?.[0]?.rule ?? more.error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
            </Banner>
          ) : null}
          {answer.program.risks.length ? (
            <ul className={s.qnErrors} aria-label="Points à vérifier">{answer.program.risks.map((r, k) => <li key={k}>{r.text}</li>)}</ul>
          ) : null}
          {answer.program.weeks.length ? (() => {
            const total = answer.program.weeks.reduce((n, w) => n + weekMinutes(w), 0);
            const count = all.length;
            return (
              <Stack gap={2}>
                <Text size="sm" strong>{answer.program.weeks.length} semaine{answer.program.weeks.length > 1 ? 's' : ''} · {count} séance{count > 1 ? 's' : ''} · {hm(total)} au total</Text>
                {answer.program.weeks.length > 2 ? (() => {
                  const mixes = answer.program.weeks.map(weekMix);
                  // Couleurs d’intensité dès qu’il y a de l’endurance ; un programme de musculation seule garde une couleur.
                  const endurance = mixes.some((m) => m.easy + m.specific + m.intense > 0);
                  const used = SERIES.filter((x) => mixes.some((m) => m[x.key as IntensityBand] > 0));
                  return (
                    <WeekBars title="Volume prévu par semaine et part de chaque intensité" legend={{ fill: 'Volume prévu' }} series={endurance ? used : undefined}
                      bars={answer.program.weeks.map((w, k) => {
                        const m = weekMinutes(w);
                        const mix = mixes[k]!;
                        return {
                          key: String(w.number), label: `S${w.number}`, track: 0, fill: endurance ? used.reduce((n, x) => n + mix[x.key as IntensityBand], 0) : m,
                          stack: endurance ? used.map((x) => mix[x.key as IntensityBand]) : undefined,
                          detail: `Semaine ${w.number} : ${hm(m)}, ${w.sessions.length} séance${w.sessions.length > 1 ? 's' : ''}${endurance && pctText(mix) ? ` · ${pctText(mix)}` : ''}`,
                        };
                      })} />
                  );
                })() : null}
              </Stack>
            );
          })() : null}
          {answer.program.weeks.map((w) => (
            <Card key={w.number} pad={4}>
              <Stack gap={2}>
                <Stack gap={1}>
                  <div className={v.weekHead}>
                    <Text strong>Semaine {w.number} · {formatShortDate(w.monday)}</Text>
                    <span className={v.weekMeta}>{hm(weekMinutes(w))} · {w.sessions.length} séance{w.sessions.length > 1 ? 's' : ''}</span>
                  </div>
                  {(() => { const mix = weekMix(w); return mix.easy + mix.specific + mix.intense > 0 ? <Text size="sm" muted>{pctText(mix)}</Text> : null; })()}
                  {(() => {
                    // D-261 : ce que la méthode prévoit pour cette semaine, à comparer au volume proposé.
                    const m = answer.method?.weeks.find((x) => x.number === w.number);
                    return m ? (
                      <Text size="sm" muted>
                        <span className={v.phase}>{m.race ? 'Semaine de l’objectif' : m.phase}</span>
                        {` · visé ${hm(m.minutes)}${m.long ? ` · longue ${hm(m.long)}` : ''}${m.quality ? ` · ${m.quality} qualité${m.quality > 1 ? 's' : ''}` : ''}${m.test ? ` · ${m.test}` : ''}`}
                      </Text>
                    ) : null;
                  })()}
                  {w.intention ? <Text size="sm" muted>{w.intention}</Text> : null}
                </Stack>
                <ul className={v.sessions} aria-label={`Séances de la semaine ${w.number}`}>
                  {w.sessions.map((x, i) => {
                    const value = notationOf(w.number, i, x);
                    const r = parseNotation(value, x.sport);
                    const id = `aip-${w.number}-${i}`;
                    const bad = r.errors.length > 0 || !value.trim();
                    return (
                      <li key={i}>
                        <Disclosure open={!x.ok || undefined} summary={
                          <span className={v.sessionLine}>
                            <span className={v.sessionName}><span className={v.day}>{formatWeekday(x.date)}</span> {x.title}</span>
                            {bad ? <span className={v.fix}>à corriger</span> : <span className={v.duration}>{hm(minutesOf(w.number, i, x))}</span>}
                          </span>
                        }>
                          <Stack gap={1}>
                            <label htmlFor={id} className={s.label}>{formatWeekday(x.date)} {formatShortDate(x.date)} · {SPORT_LABELS[x.sport]}</label>
                            <textarea id={id} className={`${s.control} ${s.qnText}`} rows={Math.min(5, Math.max(2, Math.ceil(value.length / 55)))} spellCheck={false} autoCapitalize="off"
                              value={value} readOnly={saved !== null} onChange={(e) => setEdits((m) => ({ ...m, [key(w.number, i)]: e.target.value }))} aria-invalid={bad ? true : undefined} />
                            {r.errors.length ? <Text size="sm" tone="danger">{r.errors[0]!.message}</Text>
                              : value.trim() ? <Text size="sm" muted>{r.blocks.map((b) => describeBlock(b, x.sport)).join(' · ')}</Text> : <Text size="sm" tone="danger">Séance vide</Text>}
                          </Stack>
                        </Disclosure>
                      </li>
                    );
                  })}
                </ul>
              </Stack>
            </Card>
          ))}
          {answer.read.length ? <Text size="sm" muted>L’IA a lu : {[...new Set(answer.read.filter((r) => r.ok).map((r) => READ_LABELS[r.name] ?? r.name))].join(', ')}.</Text> : null}
          {saved !== null ? (
            <Banner tone="success" title={published !== null
              ? `${saved} séance${saved > 1 ? 's' : ''} publiée${saved > 1 ? 's' : ''} : ${target.kind === 'team' ? 'le groupe les voit' : `${targetLabel} les voit`}`
              : `${saved} séance${saved > 1 ? 's' : ''} enregistrée${saved > 1 ? 's' : ''} en brouillon`}>
              <Cluster gap={3}>
                {published === null ? <>
                  <Text as="span" size="sm">Pas encore publiées : {target.kind === 'team' ? 'le groupe ne les voit' : `${targetLabel} ne les voit`} pas.</Text>
                  <Button size="sm" variant="primary" icon="send" loading={pub.pending} onClick={() => void publishAll()}>Publier les {saved} séance{saved > 1 ? 's' : ''}</Button>
                </> : null}
                <LinkButton href={calendarHref} size="sm" variant="ghost" icon="calendar">Voir le calendrier</LinkButton>
              </Cluster>
              {pub.error ? <Text size="sm" tone="danger" role="alert">{pub.error.kind === 'error' ? (pub.error.fields?.[0]?.rule ?? pub.error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
            </Banner>
          ) : null}
          {answer.status === 'ready' && all.length && saved === null ? (
            <Cluster gap={3}>
              <Button variant="primary" icon="check" loading={save.pending} disabled={errors.length > 0 || blocked || more.pending} onClick={() => void keep()}>Enregistrer en brouillon ({all.length} séance{all.length > 1 ? 's' : ''})</Button>
              <Button variant="ghost" onClick={() => { round.current++; setAnswer(null); }}>Écarter</Button>
              {errors.length ? <Text as="span" size="sm" tone="danger">{errors.length} séance{errors.length > 1 ? 's' : ''} à corriger avant d’enregistrer.</Text> : blocked ? <Text as="span" size="sm" tone="danger">Corrige les points bloquants (demande un autre programme).</Text> : null}
            </Cluster>
          ) : null}
          {save.error ? <Text size="sm" tone="danger" role="alert">{save.error.kind === 'error' ? (save.error.fields?.[0]?.rule ?? save.error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
          {saved === null ? <Card pad={5}>
            <Stack gap={4}>
              <Field id="aip-change" label="Modifier avec l’IA" hint="Ajoute des informations ou demande des changements : « course de 10 km le 20 décembre », « remplace le fractionné du jeudi par du seuil », « moins de volume en semaine 3 ». Tes retouches ci-dessus sont gardées.">
                <Textarea id="aip-change" rows={Math.min(12, Math.max(3, Math.ceil(change.length / 45) + 1))} maxLength={AI_PROGRAM_REQUEST_MAX} value={change} onChange={(e) => setChange(e.target.value)} hasHint />
              </Field>
              <Cluster gap={3}>
                <Button variant="primary" icon="bolt" loading={revise.pending} disabled={change.trim().length < 3 || ask.pending || more.pending} onClick={() => void modify()}>Modifier le programme</Button>
                <DictateButton onSaid={(said) => setChange((t) => appendSaid(t, said, AI_PROGRAM_REQUEST_MAX))} />
                {revise.pending ? <Text as="span" size="sm" muted role="status">L’IA reprend le programme ; jusqu’à deux minutes.</Text> : null}
              </Cluster>
              {revise.error ? <Text size="sm" tone="danger" role="alert">{revise.error.kind === 'error' ? (revise.error.fields?.[0]?.rule ?? revise.error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
            </Stack>
          </Card> : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
