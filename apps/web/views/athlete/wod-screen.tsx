'use client';

import { useEffect, useRef, useState } from 'react';
import { formatElapsed, WOD_FORMAT_HINTS, WOD_FORMAT_LABELS, type FollowStep, type WodScore } from '@coachos/domain';
import { Button, Checkbox, Cluster, Eyebrow, Heading, Icon, Stack, Text } from '@/design';
import { Stepper } from '@/components/stepper';
import { stepped } from '@/components/step-value';
import { cx } from '@/design/cx';
import { followWodKey, followWodScoreKey, keep, readWodRun, type WodRun } from './follow-store';
import s from './follow-session.module.css';
import w from './wod-screen.module.css';

type Sound = 'tick' | 'go' | 'end' | 'warn';
interface Cues { sound: (n: Sound) => void; voice: (t: string) => void }

/** 10 secondes pour se mettre en place, comme au départ d’un WOD en box. */
const LEAD = 10;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * Un WOD dans « Suivre » : un seul écran, le bon chrono et les mouvements toujours visibles.
 * AMRAP : compte à rebours et compteur de tours. EMOM : bip au début de chaque minute, temps restant dans la minute.
 * For time : chrono qui monte, « Terminé » l’arrête, la limite l’arrête aussi. À la fin, le score est relevé
 * et proposé dans le retour. Le chrono survit à un rechargement et suit la pause de la séance.
 */
export function WodScreen({ sid, f, startNow, paused, pausedAt, started, pausedFor, cues, onBegin, onPause, onResume, onNext, onPrev, nextName }: {
  sid: string; f: FollowStep & { wod: NonNullable<FollowStep['wod']> };
  /** L’élève vient de dire « C’est parti » : le chrono part après la mise en place. */
  startNow: boolean;
  paused: boolean; pausedAt: number | null; started: boolean; pausedFor: number; cues: Cues;
  onBegin: () => void; onPause: () => void; onResume: () => void; onNext: () => void; onPrev: (() => void) | null;
  nextName: string | null;
}) {
  const wod = f.wod;
  const fmt = wod.format;
  const fresh = (): WodRun => ({ i: f.index, goAt: Date.now() + LEAD * 1000, pausedAt: null, pausedMs: 0, rounds: 0, endedAt: null });
  const [run, setRun] = useState<WodRun | null>(() => readWodRun(sid, f.index) ?? (startNow ? fresh() : null));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { keep(followWodKey(sid), run); }, [sid, run]);

  // La pause de la séance fige le chrono du WOD ; la reprise le relance là où il était.
  useEffect(() => {
    setRun((r) => {
      if (!r || r.endedAt) return r;
      const t = Date.now();
      if (paused && r.pausedAt === null) return { ...r, pausedAt: Math.min(t, pausedAt ?? t) };
      if (!paused && r.pausedAt !== null) return { ...r, pausedMs: r.pausedMs + (t - r.pausedAt), pausedAt: null };
      return r;
    });
  }, [paused, pausedAt]);

  const limit = fmt.kind === 'amrap' ? fmt.minutes * 60 : fmt.kind === 'emom' ? wod.times * fmt.everyMinutes * 60 : fmt.capMinutes ? fmt.capMinutes * 60 : null;
  const interval = fmt.kind === 'emom' ? fmt.everyMinutes * 60 : null;
  const elapsedMs = (r: WodRun, t: number) => (r.endedAt ?? r.pausedAt ?? t) - r.goAt - r.pausedMs;

  // Sons et voix : décompte, départ, chaque nouvelle minute d’un EMOM, dernière minute, fin.
  const latest = useRef({ cues, limit, interval });
  latest.current = { cues, limit, interval };
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    if (!run || run.endedAt || run.pausedAt !== null) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const ms = elapsedMs(run, t);
      const { cues: c, limit: lim, interval: iv } = latest.current;
      const before = lastKey.current;
      if (ms < 0) {
        const left = Math.ceil(-ms / 1000);
        const key = `L${left}`;
        if (key === before) return;
        lastKey.current = key;
        if (before && left <= 3) c.sound('tick');
        return;
      }
      const sec = Math.floor(ms / 1000);
      if (lim !== null && sec >= lim) {
        if (before === 'END') return;
        lastKey.current = 'END';
        c.sound('end');
        c.voice(fmt.kind === 'fortime' ? 'Temps limite !' : 'Temps ! Bravo.');
        setRun((r) => (r && !r.endedAt ? { ...r, endedAt: r.goAt + r.pausedMs + lim * 1000 } : r));
        return;
      }
      const key = `E${sec}`;
      if (key === before) return;
      lastKey.current = key;
      if (!before) return; // reprise après un rechargement : pas de son
      if (before.startsWith('L')) { c.sound('go'); c.voice('C’est parti !'); return; }
      if (iv !== null) {
        const inMin = sec % iv;
        if (inMin === 0) { c.sound('go'); c.voice(fmt.kind === 'emom' && fmt.everyMinutes > 1 ? `Tour ${sec / iv + 1}` : `Minute ${sec / iv + 1}`); return; }
        if (iv - inMin <= 3) c.sound('tick');
        return;
      }
      if (lim !== null) {
        const left = lim - sec;
        if (left === 60 && lim > 120) c.voice('Plus qu’une minute !');
        else if (lim >= 240 && sec === Math.floor(lim / 2)) c.voice('Mi-temps.');
        if (left <= 3) c.sound('tick');
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // Relancé au départ, à la pause, à la reprise et à la fin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.goAt, run?.pausedAt, run?.pausedMs, run?.endedAt]);

  const begin = () => { onBegin(); lastKey.current = null; setRun(fresh()); cues.voice(`${wod.title}.`); };
  const finish = () => { cues.sound('end'); cues.voice('Bravo !'); setRun((r) => (r ? { ...r, endedAt: Date.now() } : r)); };
  const addRound = (d: number) => setRun((r) => (r ? { ...r, rounds: Math.max(0, Math.min(500, r.rounds + d)) } : r));

  const ms = run ? elapsedMs(run, now) : null;
  const inLead = ms !== null && ms < 0 && !run?.endedAt;
  const sec = ms === null ? 0 : Math.max(0, Math.floor(ms / 1000));
  const capped = Boolean(run?.endedAt && fmt.kind === 'fortime' && limit !== null && sec >= limit);
  const minute = interval ? Math.min(wod.times, Math.floor(sec / interval) + 1) : null;
  const shown = inLead ? Math.ceil(-ms! / 1000)
    : interval ? interval - (sec % interval)
      : fmt.kind === 'amrap' && limit !== null ? Math.max(0, limit - sec) : sec;
  const ratio = !run ? (fmt.kind === 'fortime' ? 0 : 1) : interval ? 1 - (sec % interval) / interval : limit ? (fmt.kind === 'fortime' ? sec / limit : 1 - sec / limit) : 0;
  const listHead = fmt.kind === 'emom' ? (fmt.everyMinutes > 1 ? `Toutes les ${fmt.everyMinutes} minutes :` : 'Au début de chaque minute :')
    : fmt.kind === 'amrap' ? 'Un tour :' : wod.times > 1 ? `${wod.times} tours de :` : 'À faire :';

  if (run?.endedAt) {
    return <WodEnd sid={sid} f={f} sec={sec} capped={capped} rounds={run.rounds} onNext={onNext} onRedo={() => { lastKey.current = null; setRun(null); }} nextName={nextName} />;
  }

  return (
    <section className={cx(s.card, w.card)} aria-labelledby="fw-wod" data-wod={fmt.kind}>
      <Stack gap={2}>
        <Cluster gap={2} align="center">
          <Eyebrow tone="coach">{WOD_FORMAT_LABELS[fmt.kind]}</Eyebrow>
          {minute && run && !inLead ? <span className={w.minute}>{fmt.kind === 'emom' && fmt.everyMinutes > 1 ? 'Tour' : 'Minute'} {minute} sur {wod.times}</span> : null}
        </Cluster>
        <h2 id="fw-wod" className={s.name}>{wod.title}</h2>
        <Text muted>{WOD_FORMAT_HINTS[fmt.kind]}.</Text>
      </Stack>

      <div className={w.moves}>
        <p className={w.movesHead}>{listHead}</p>
        <ol className={w.list}>
          {wod.lines.map((l, k) => <li key={k}>{l}</li>)}
        </ol>
        {wod.rest ? <p className={w.rest}>Repos {formatElapsed(wod.rest * 1000)} entre deux tours</p> : null}
      </div>

      <div className={cx(s.timer, inLead && s.leading)}>
        {inLead ? <p className={s.leadLabel}>Mets-toi en place</p> : null}
        <p className={s.clock} role="timer" aria-live="off">{inLead ? shown : clock(run ? shown : fmt.kind === 'fortime' ? 0 : interval ?? limit ?? 0)}</p>
        <div className={s.timerBar} aria-hidden="true"><span style={{ inlineSize: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} /></div>
        {fmt.kind === 'fortime' && limit ? <Text size="sm" muted>Limite : {clock(limit)}</Text> : null}
        {fmt.kind === 'emom' && run && !inLead ? <Text size="sm" muted>Il reste {clock(Math.max(0, (limit ?? 0) - sec))} en tout</Text> : null}
      </div>

      {run && !inLead && (fmt.kind === 'amrap' || (fmt.kind === 'fortime' && wod.times > 1)) ? (
        <div className={w.rounds}>
          <span className={w.roundsLabel}>{fmt.kind === 'amrap' ? 'Tours faits' : `Tours faits sur ${wod.times}`}</span>
          <span className={w.roundsValue} aria-live="polite">{run.rounds}</span>
          <Cluster gap={2} nowrap>
            <Button size="lg" variant="ghost" icon="minus" aria-label="Retirer un tour" onClick={() => addRound(-1)} disabled={run.rounds === 0} className={s.square} />
            <Button size="lg" variant="coach" icon="plus" onClick={() => addRound(1)}>Tour fini</Button>
          </Cluster>
        </div>
      ) : null}

      {paused ? (
        <Stack gap={2} className={cx(s.actions, s.pausePanel)} aria-live="polite">
          <Cluster between align="center" nowrap>
            <Heading level={3} size={4}>Séance en pause</Heading>
            <span className={s.pausedFor} aria-label={`En pause depuis ${formatElapsed(pausedFor)}`}><Icon name="pause" size={14} />{formatElapsed(pausedFor)}</span>
          </Cluster>
          <Text size="sm" muted>Le chrono du WOD est arrêté. Il repart d’où il était.</Text>
          <Button variant="coach" size="lg" icon="play" block onClick={onResume}>Reprendre</Button>
        </Stack>
      ) : (
        <Stack gap={2} className={s.actions}>
          <Cluster gap={2} nowrap grow>
            {onPrev ? <Button size="lg" icon="chevronLeft" onClick={onPrev} aria-label="Étape précédente" className={s.square} /> : null}
            {started && run ? <Button size="lg" icon="pause" onClick={onPause} aria-label="Mettre la séance en pause" className={s.square} /> : null}
            {!run ? <Button size="lg" variant="coach" icon="play" onClick={begin}>Démarrer le chrono</Button>
              : fmt.kind === 'fortime' ? <Button size="lg" variant="coach" icon="check" onClick={finish} disabled={inLead}>Terminé</Button>
                : <Button size="lg" variant="ghost" onClick={finish} disabled={inLead}>Arrêter</Button>}
          </Cluster>
          {!run ? <Text size="sm" muted>10 secondes pour te mettre en place, puis le chrono part.</Text>
            : fmt.kind === 'fortime' ? <Text size="sm" muted>Appuie sur « Terminé » dès la dernière répétition.</Text> : null}
        </Stack>
      )}
    </section>
  );
}

/** Fin du WOD : le score en grand, corrigeable, gardé pour le retour. */
function WodEnd({ sid, f, sec, capped, rounds, onNext, onRedo, nextName }: {
  sid: string; f: FollowStep & { wod: NonNullable<FollowStep['wod']> }; sec: number; capped: boolean; rounds: number;
  onNext: () => void; onRedo: () => void; nextName: string | null;
}) {
  const fmt = f.wod.format;
  const [r, setR] = useState(rounds);
  const [reps, setReps] = useState(0);
  const [scaled, setScaled] = useState(false);
  const score: WodScore | null = fmt.kind === 'amrap' ? { kind: 'rounds', rounds: r, reps, scaled }
    : fmt.kind === 'fortime' ? (capped ? { kind: 'capped', reps, scaled } : { kind: 'time', seconds: Math.max(1, sec), scaled }) : null;
  const save = () => { if (score) keep(followWodScoreKey(sid), score); onNext(); };
  const num = (t: string) => Math.max(0, Math.min(5000, Math.round(Number(t) || 0)));
  return (
    <section className={cx(s.card, w.card)} aria-labelledby="fw-wod-end" data-wod-end>
      <Stack gap={2}>
        <Eyebrow tone="coach">{f.wod.title}</Eyebrow>
        <h2 id="fw-wod-end" className={s.name}>{capped ? 'Temps limite' : 'Bravo !'}</h2>
      </Stack>
      {fmt.kind === 'fortime' && !capped ? (
        <div className={w.score}><span className={w.roundsLabel}>Ton temps</span><span className={w.scoreValue}>{clock(sec)}</span></div>
      ) : null}
      {fmt.kind === 'emom' ? <Text size="md">{f.wod.times} {fmt.everyMinutes > 1 ? 'tours' : 'minutes'} faits. Note dans ton retour ce qui a été dur.</Text> : null}
      {fmt.kind === 'amrap' ? (
        <div className={w.scoreGrid}>
          <label className={w.scoreField}>
            <span className={w.roundsLabel}>Tours complets</span>
            <Stepper className={w.stepper} onStep={(d) => setR(stepped(r, d, 1, 0, 500))}>
              <input className={w.num} type="number" inputMode="numeric" min={0} max={500} value={r} onChange={(e) => setR(Math.min(500, num(e.target.value)))} />
            </Stepper>
          </label>
          <label className={w.scoreField}>
            <span className={w.roundsLabel}>Répétitions en plus</span>
            <Stepper className={w.stepper} onStep={(d) => setReps(stepped(reps, d, 1, 0, 1000))}>
              <input className={w.num} type="number" inputMode="numeric" min={0} max={1000} value={reps} onChange={(e) => setReps(Math.min(1000, num(e.target.value)))} />
            </Stepper>
          </label>
        </div>
      ) : null}
      {capped ? (
        <label className={w.scoreField}>
          <span className={w.roundsLabel}>Répétitions faites au total</span>
          <Stepper className={w.stepper} onStep={(d) => setReps(stepped(reps, d, 1, 0, 5000))}>
            <input className={w.num} type="number" inputMode="numeric" min={0} max={5000} value={reps} onChange={(e) => setReps(num(e.target.value))} />
          </Stepper>
        </label>
      ) : null}
      {score ? <Checkbox id="wod-end-scaled" label="Adapté" hint="Charge plus légère ou mouvement simplifié" checked={scaled} onChange={setScaled} /> : null}
      <Stack gap={2} className={s.actions}>
        <Button size="lg" variant="coach" block iconRight="chevronRight" onClick={save}>{score ? 'Garder ce score' : 'Continuer'}</Button>
        <Text size="sm" muted>{[score ? 'Il sera repris dans ton retour pour ton coach.' : null, nextName ? `Ensuite : ${nextName}.` : null].filter(Boolean).join(' ')}</Text>
        <Button size="sm" variant="ghost" onClick={onRedo}>Refaire le chrono</Button>
      </Stack>
    </section>
  );
}
