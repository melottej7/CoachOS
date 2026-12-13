'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react';
import {
  announce, announceExercise, describeIntensity, describeMeasure, exerciseKey, followExercises, followGate, followSequence, followStart, formatElapsed,
  followBreather, isLoadable, lastSetLabel, loadChange, PHASE_LABELS, reminderAt, restWarnAt, setLabel,
  machineExercise, machineInstructions, nextOpenPart, swapKey, swappableNames, withSwaps,
  type Block, type Exercise, type FollowExercise, type FollowExtra, type FollowStep, type FollowSwap, type FollowSwaps, type LastDone, type Sport,
} from '@coachos/domain';
import { Button, Cluster, Disclosure, Eyebrow, Heading, Icon, IconButton, LinkButton, Stack, Text, ZoneChip, type ZoneLevel } from '@/design';
import { stepped } from '@/components/step-value';
import { Stepper } from '@/components/stepper';
import { cx } from '@/design/cx';
import { ExerciseMedia, hasSteps, MachineSteps, PositionTips } from './exercise-howto';
import { ChangeSheet } from './follow-change';
import { WodScreen } from './wod-screen';
import {
  elapsedOf, followBreathKey, followClockKey, followDoneKey, followExtraKey, followGateKey, followLogKey, followPosKey, followSkipKey, followSwapKey, keep, NO_CLOCK, readClock, readDoneParts, readExtras,
  readBreath, readFollowLog, readGate, readPos, readRun, readSkipped, readSwaps, writeRun,
  type Breath, type ClockState, type FollowLog, type Gate, type Run,
} from './follow-store';
import s from './follow-session.module.css';
import { FOUNDER_VOICE, preloadVoice, speakVoice, stopVoice } from './voice-player';

// ---------- D-166 · Chronomètre de séance (gardé sur ce téléphone : il survit à un rechargement) ----------

function useSessionClock(sid: string) {
  const [c, setC] = useState<ClockState>(NO_CLOCK);
  // D-172 : un même toucher peut lancer puis mettre en pause (fin d’un exercice) ; chaque geste lit l’état le plus récent.
  const cur = useRef<ClockState>(NO_CLOCK);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const v = readClock(sid); cur.current = v; setC(v); }, [sid]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const save = useCallback((next: ClockState) => {
    cur.current = next;
    setC(next);
    setNow(Date.now());
    keep(followClockKey(sid), next);
  }, [sid]);
  const pausedFor = c.pausedAt !== null && c.endedAt === null ? Math.max(0, now - c.pausedAt) : 0;
  return {
    started: c.startedAt !== null, paused: c.pausedAt !== null, ended: c.endedAt !== null, elapsed: elapsedOf(c, now),
    /** D-172 : depuis quand la séance est en pause, et le total des pauses (non comptées dans la durée). */
    pausedFor, pauses: c.pausedMs + pausedFor, pausedAt: c.endedAt === null ? c.pausedAt : null,
    start: () => { if (cur.current.startedAt === null) save({ ...NO_CLOCK, startedAt: Date.now() }); },
    pause: () => { const v = cur.current; if (v.startedAt !== null && v.pausedAt === null && v.endedAt === null) save({ ...v, pausedAt: Date.now() }); },
    resume: () => { const v = cur.current; if (v.pausedAt !== null) save({ ...v, pausedAt: null, pausedMs: v.pausedMs + Date.now() - v.pausedAt }); },
    end: () => {
      const v = cur.current;
      if (v.startedAt === null || v.endedAt !== null) return;
      const t = Date.now();
      save({ ...v, pausedAt: null, pausedMs: v.pausedMs + (v.pausedAt !== null ? t - v.pausedAt : 0), endedAt: t });
    },
    /** D-167 : terminée par erreur → la séance revient en pause, au temps où elle s’était arrêtée. */
    reopen: () => { const v = cur.current; if (v.endedAt !== null) save({ ...v, pausedAt: v.endedAt, endedAt: null }); },
    reset: () => save(NO_CLOCK),
  };
}

// ---------- D-166 · Sons et voix ----------

interface Prefs { sound: boolean; voice: boolean }
const PREFS_KEY = 'coachos:suivre:reglages';
let audio: AudioContext | null = null;
let voiceReady = false;

/** Le son et la voix ne sont permis qu’après un geste de l’élève (règle des téléphones) : on les prépare à chaque toucher. */
function unlockAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();
    if (audio && audio.state !== 'running') void audio.resume().catch(() => undefined);
    preloadVoice(audio, FOUNDER_VOICE);
  } catch { /* son indisponible */ }
  try {
    if (!voiceReady && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      voiceReady = true;
    }
  } catch { /* voix indisponible */ }
}

function beep(freq: number, ms: number, delay = 0) {
  if (!audio) return;
  try {
    const t = audio.currentTime + delay;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.01);
    g.gain.setValueAtTime(0.35, t + ms / 1000 - 0.03);
    g.gain.linearRampToValueAtTime(0, t + ms / 1000);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + ms / 1000 + 0.02);
  } catch { /* son indisponible */ }
}
/** Trois sons distincts : décompte, départ, fin d’effort. */
const SOUNDS = {
  tick: () => beep(660, 110),
  go: () => { beep(880, 120); beep(1320, 280, 0.15); },
  end: () => { beep(988, 150); beep(988, 150, 0.22); beep(1319, 360, 0.44); },
  // D-210 : 5 s avant la fin d’un repos, deux bips plus graves que le 3-2-1 : « remets-toi en place ».
  warn: () => { beep(587, 160); beep(587, 160, 0.22); },
};
type SoundName = keyof typeof SOUNDS;

// D-223 : voix enregistrée (fondateur par défaut) pour les phrases fixes, synthèse pour le reste.
function say(text: string) {
  void speakVoice(text, audio, FOUNDER_VOICE);
}

interface Cues { sound: (n: SoundName) => void; voice: (t: string) => void }

function usePrefs(): [Prefs, (p: Prefs) => void] {
  const [prefs, setPrefs] = useState<Prefs>({ sound: true, voice: true });
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null; if (v) setPrefs({ sound: v.sound !== false, voice: v.voice !== false }); } catch { /* défauts */ }
  }, []);
  return [prefs, (p) => { setPrefs(p); keep(PREFS_KEY, p); }];
}

/**
 * Garde l’écran allumé pendant la séance quand le navigateur le permet (https) ; redemandé au retour sur la page
 * et à chaque toucher, car certains téléphones ne l’accordent qu’après un geste. Le son reprend au retour.
 */
function useAwake(): () => void {
  const lock = useRef<{ released: boolean; release: () => Promise<void> } | null>(null);
  const ask = useCallback(() => {
    if (lock.current && !lock.current.released) return;
    const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ released: boolean; release: () => Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => { lock.current = l; }).catch(() => undefined);
  }, []);
  useEffect(() => {
    ask();
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      ask();
      if (audio && audio.state !== 'running') void audio.resume().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', again);
    return () => { document.removeEventListener('visibilitychange', again); void lock.current?.release().catch(() => undefined); };
  }, [ask]);
  return ask;
}

// ---------- Écran ----------

const isRest = (f: FollowStep) => f.step.phase === 'rest' || f.step.phase === 'recovery';
const zoneOf = (f: FollowStep): ZoneLevel => (f.step.intensity.kind === 'zone' ? Math.max(1, Math.min(7, f.step.intensity.zone)) as ZoneLevel : 0);
const nameOf = (f: FollowStep) => f.stage?.name ?? f.step.exercise?.name ?? (isRest(f) ? 'Repos' : PHASE_LABELS[f.step.phase]);
/** « Série 2 sur 6 · 20 s », « Palier 2 sur 4 · 7 min · niveau 2 ». */
const detailOf = (f: FollowStep) => [
  f.stage ? `Palier ${f.stage.k} sur ${f.stage.n}` : isRest(f) ? null : setLabel(f.sets),
  f.step.measure.kind === 'open' ? null : describeMeasure(f.step.measure),
  f.stage ? f.stage.settings || null : describeIntensity(f.step.intensity) || null,
].filter(Boolean).join(' · ');

/**
 * D-096 (M3) · Suivre la séance sur téléphone (refonte Chrono, D-133) : une étape par écran, en très grand —
 * l’exercice, sa vidéo, la série en cours, puis le repos chronométré qui démarre seul.
 * D-166 : chronomètre de séance avec pause, bips (3-2-1, départ, fin), voix qui annonce chaque étape, réglages gardés.
 * D-167 : séries et circuits en temps enchaînés comme une minuterie, mise en place de 5 s, minuterie retrouvée après
 * un rechargement, « À suivre » pendant le repos, déroulé pour sauter à une étape, « Quitter » met en pause.
 * D-172 : suivre malgré les péripéties. Entre deux exercices, un écran attend l’élève (pause de séance, à son rythme) ;
 * la pause est toujours sous le pouce et la reprise redonne 5 s de mise en place ; un chrono fini passe à la suite ;
 * dernière série annoncée, mi-chemin encouragé, pauses non comptées dans la durée.
 * La position, les séries notées et le chronomètre restent sur ce téléphone pour reprendre plus tard.
 */
export function FollowSession({ wid, sid, title, blocks, exercises, backHref, feedbackHref, lastDone = {} }: {
  wid: string; sid: string; title: string; sport: Sport; blocks: Block[];
  exercises: Record<string, Exercise>; backHref: string; feedbackHref: string | null;
  /** D-112 : ce que l’élève a fait la dernière fois, par exercice. */
  lastDone?: Record<string, LastDone>;
}) {
  const base = useMemo(() => followSequence(blocks), [blocks]);
  const baseParts = useMemo(() => followExercises(base), [base]);
  // D-182 : exercices remplacés à la salle (machine prise), affichés à la place de ceux du programme.
  const [swaps, setSwaps] = useState<FollowSwaps>({});
  const [extras, setExtras] = useState<FollowExtra[]>([]);
  const [doneParts, setDoneParts] = useState<number[]>([]);
  useEffect(() => { setSwaps(readSwaps(sid)); setExtras(readExtras(sid)); setDoneParts(readDoneParts(sid)); }, [sid]);
  const seq = useMemo(() => withSwaps(base, baseParts, swaps).map((f) => {
    // Un exercice de machine hors de la bibliothèque du coach garde sa fiche (réglages, animation) par sa clé.
    const sw = f.step.exercise && !f.step.exercise.id ? Object.values(swaps).find((x) => x.name === f.step.exercise!.name && x.starterKey) : undefined;
    return sw ? { ...f, step: { ...f.step, exercise: { id: `machine:${sw.starterKey}`, name: sw.name } } } : f;
  }), [base, baseParts, swaps]);
  const parts = useMemo(() => followExercises(seq), [seq]);
  const shownExercises = useMemo(() => {
    const out: Record<string, Exercise> = { ...exercises };
    for (const sw of Object.values(swaps)) {
      const m = sw.starterKey && !sw.exerciseId ? machineExercise(sw.starterKey) : null;
      if (m) out[`machine:${m.key}`] = { id: `machine:${m.key}`, name: m.name, revision: 0, clipId: null, starter: false, archived: false, starterKey: m.key, useBaseVideo: true, instructions: machineInstructions(m), muscle: m.muscle, equipment: ['machine'], videoUrl: null };
    }
    return out;
  }, [exercises, swaps]);
  const partOf = (n: number) => parts.findIndex((p) => n >= p.first && n <= p.last);
  const [i, setI] = useState(0);
  // D-172 : l’écran entre deux exercices, gardé pour être retrouvé après un rechargement ; au tout début, la séance s’y ouvre.
  const [gate, setGate] = useState<Gate | null>(null);
  // D-210 : le repos libre proposé entre deux séries que le coach a enchaînées sans repos, avant l’étape `at`.
  const [breath, setBreath] = useState<Breath | null>(null);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const v = readPos(sid);
    const at = v <= base.length ? v : 0;
    setI(at);
    const g = readGate(sid);
    const fresh = at === 0 && readClock(sid).startedAt === null;
    setGate(g && g.at === at ? g : fresh && base[0] && followGate(null, base[0]) ? { at: 0, after: null } : null);
    const b = readBreath(sid);
    setBreath(b && b.at === at ? b : null);
    setRestored(true);
  }, [sid, base]);
  useEffect(() => { if (restored) keep(followPosKey(sid), String(i)); }, [i, restored, sid]);
  useEffect(() => { if (restored) keep(followGateKey(sid), gate); }, [gate, restored, sid]);
  useEffect(() => { if (restored) keep(followBreathKey(sid), breath); }, [breath, restored, sid]);
  const [skipped, setSkipped] = useState<number[]>([]);
  useEffect(() => { setSkipped(readSkipped(sid)); }, [sid]);
  const markSkipped = (k: number, on: boolean) => setSkipped((list) => {
    const next = on ? [...new Set([...list, k])].sort((a, b) => a - b) : list.filter((x) => x !== k);
    keep(followSkipKey(sid), next.length ? next : null);
    return next;
  });
  const keepAwake = useAwake();
  // D-096 (M4) : ce que l’élève a vraiment fait, série par série, gardé sur ce téléphone jusqu’à son retour.
  const [log, setLog] = useState<FollowLog>({});
  useEffect(() => { setLog(readFollowLog(sid)); }, [sid]);
  const note = (index: number, v: { reps: number | null; kg: number | null }) => setLog((l) => {
    const next = { ...l, [index]: v };
    keep(followLogKey(sid), next);
    return next;
  });

  // D-208 : sans charge prévue, la série reprend les kilos notés à la série précédente du même exercice (on ne retape pas 40 à chaque série).
  const carriedKg = (i: number): number | null => {
    const ex = seq[i]?.step.exercise;
    if (!ex) return null;
    for (let j = i - 1; j >= 0; j--) {
      const o = seq[j]!.step.exercise;
      if (o && exerciseKey(o.id, o.name) === exerciseKey(ex.id, ex.name) && log[j]?.kg != null) return log[j]!.kg;
    }
    return null;
  };

  const clock = useSessionClock(sid);
  // Quitter cet écran de quelque façon que ce soit (flèche, barre du bas, notification) met la séance en pause, comme « Quitter ».
  // Le délai écarte le faux départ du mode strict de React en développement (monté, démonté, remonté aussitôt).
  const alive = useRef(false);
  const pauseRef = useRef(clock.pause);
  pauseRef.current = clock.pause;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; setTimeout(() => { if (!alive.current) pauseRef.current(); }, 0); };
  }, []);
  const [prefs, setPrefs] = usePrefs();
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const cues = useMemo<Cues>(() => ({
    sound: (n) => {
      if (prefsRef.current.sound) SOUNDS[n]();
      try { navigator.vibrate?.(n === 'tick' ? 60 : n === 'go' ? [120, 60, 120] : n === 'warn' ? [90, 70, 90] : [200, 100, 200, 100, 300]); } catch { /* indisponible */ }
    },
    voice: (t) => { if (prefsRef.current.voice) say(t); },
  }), []);

  const done = i >= seq.length;
  // Changer d’étape oublie la minuterie de l’étape quittée ; seul un rechargement la retrouve.
  // « flow » : on avance dans le fil (un effort enchaîné part seul, un nouvel exercice attend l’élève) ;
  // « ready » : l’élève vient de dire qu’il est prêt (5 s de mise en place puis départ) ; « manual » : retour ou saut.
  const [entry, setEntry] = useState<Entry>('manual');
  const go = (n: number, o: { flow?: boolean; after?: string | null; gate?: boolean } = {}) => {
    writeRun(sid, i, null);
    const to = Math.max(0, Math.min(seq.length, n));
    const f = seq[to];
    const gated = Boolean(f && (o.gate ?? (o.flow && followGate(seq[to - 1], f))));
    // Entre deux exercices, la séance est en pause : la durée ne compte que le temps d’exercice.
    if (gated) clock.pause();
    setGate(gated ? { at: to, after: o.after ?? null } : null);
    setBreath(f && !gated && o.flow && followBreather(seq[to - 1], f) ? { at: to, since: Date.now(), until: null, pick: null } : null);
    setEntry(o.flow ? 'flow' : 'manual');
    setI(to);
  };
  // D-182 : la partie suivante est la prochaine non faite ; après un exercice pris en avance, on revient à celle laissée.
  const closedWith = (extra: number[]) => new Set([...doneParts, ...skipped, ...extra]);
  const goToPart = (from: number, closed: Set<number>, after: string | null) => {
    const nk = nextOpenPart(parts.length, closed, from);
    if (nk === null) go(seq.length, { flow: true, after });
    else if (nk === from + 1) go(parts[from]!.last + 1, { flow: true, after });
    else go(parts[nk]!.first, { flow: true, gate: true, after });
  };
  const advance = () => {
    clock.start();
    const k = partOf(i);
    const p = parts[k];
    if (!p || p.last !== i) { go(i + 1, { flow: true, after: null }); return; }
    markSkipped(k, false);
    const next = [...new Set([...doneParts, k])];
    setDoneParts(next);
    keep(followDoneKey(sid), next);
    goToPart(k, closedWith([k]), p.name);
  };
  const startPart = (k: number) => { const p = parts[k]; if (p) go(p.first, { gate: true }); };
  const swap = (k: number, from: string, to: FollowSwap) => setSwaps((m) => { const next = { ...m, [swapKey(k, from)]: to }; keep(followSwapKey(sid), next); return next; });
  const unswap = (k: number, from: string) => setSwaps((m) => { const next = { ...m }; delete next[swapKey(k, from)]; keep(followSwapKey(sid), Object.keys(next).length ? next : null); return next; });
  const addExtra = (x: FollowExtra) => setExtras((list) => { const next = [...list, x].slice(0, 20); keep(followExtraKey(sid), next); return next; });
  const [sheet, setSheet] = useState<null | 'change' | 'extra'>(null);
  const ready = () => { clock.start(); clock.resume(); setGate(null); setEntry('ready'); };
  const skipPart = () => {
    const k = partOf(i);
    markSkipped(k, true);
    const nk = nextOpenPart(parts.length, closedWith([k]), k);
    go(nk === null ? seq.length : parts[nk]!.first, { flow: true, gate: nk !== null });
  };
  const { end: endClock, started } = clock;
  useEffect(() => {
    if (!done || !restored) return;
    if (started) { endClock(); cues.voice('Séance terminée. Bravo !'); cues.sound('end'); }
    // À la fin seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, restored]);
  // Chaque toucher sur un bouton prépare le son et la voix et redemande l’écran allumé ; la séance démarre au premier effort.
  const onTouch = (e: MouseEvent<HTMLElement>) => {
    if (!(e.target as HTMLElement).closest('button')) return;
    unlockAudio();
    keepAwake();
  };
  const outline = useRef<HTMLDialogElement>(null);
  // D-182 : l’avancement compte les exercices faits, dans n’importe quel ordre, plus l’étape en cours.
  const cur = parts[partOf(i)];
  const progress = done ? seq.length : Math.min(seq.length,
    [...new Set([...doneParts, ...skipped])].reduce((n, k) => n + (parts[k] && k !== partOf(i) ? parts[k]!.last - parts[k]!.first + 1 : 0), 0) + (cur ? i - cur.first : i));
  const curK = partOf(i);
  // D-196 : l’échauffement et le retour au calme ne comptent pas comme des exercices (« Exercice 1 sur 2 »).
  const coreCount = parts.filter((p) => !p.phase).length;
  const nth = { k: Math.min(coreCount, new Set([...doneParts, ...skipped].filter((x) => x !== curK && !parts[x]?.phase)).size + 1), n: coreCount };
  // Musculation : « Exercice 2 sur 4 » parle mieux à un débutant que « Étape 7 sur 20 » ; l’endurance garde les étapes.
  const where = done ? 'Terminé' : cur && parts.length > 1 && coreCount > 1 && seq.some((f) => f.step.measure.kind === 'reps')
    ? (cur.phase === 'warmup' ? 'Échauffement' : cur.phase === 'cooldown' ? 'Retour au calme' : `Exercice ${nth.k} sur ${nth.n}`)
    : `Étape ${i + 1} sur ${seq.length}`;
  const openParts = parts.map((p, k) => ({ k, name: p.name, summary: p.summary })).filter((o) => o.k !== curK && !doneParts.includes(o.k) && !skipped.includes(o.k));
  const swapList = Object.values(swaps);
  // D-229 : sur un échauffement, un retour au calme ou un cardio sur machine, « Machine prise ? » veut dire « j’en fais une autre ».
  const curSwappable = cur && !done ? swappableNames(base, baseParts[curK]!) : [];
  const curCardio = cur ? base.slice(cur.first, cur.last + 1).find((f) => f.step.cardio)?.step.cardio?.machine ?? null : null;
  const machineFor = cur && !done && !curSwappable.length && (cur.phase || curCardio) ? { from: cur.name, current: curCardio } : null;
  const machineNote = machineFor ? swaps[swapKey(curK, cur!.name)]?.name ?? null : null;
  if (!seq.length) return <Text muted>Cette séance n’a pas de déroulé à suivre.</Text>;

  return (
    <Stack gap={4} onClickCapture={onTouch} className={s.screen}>
      <Cluster between nowrap>
        {/* Quitter met la séance en pause : le chronomètre ne tourne pas pendant l’absence. */}
        <LinkButton href={backHref} variant="ghost" size="sm" icon="close" onClick={() => clock.pause()}>Quitter</LinkButton>
        <span className={cx(s.elapsed, (!clock.started || (clock.paused && !done)) && s.idle)}
          aria-label={`Temps de séance : ${formatElapsed(clock.elapsed)}${clock.paused && !done ? ', en pause' : ''}`}>
          <Icon name={clock.paused && !done ? 'pause' : 'clock'} size={16} />{formatElapsed(clock.elapsed)}
        </span>
      </Cluster>
      <div className={s.bar} role="progressbar" aria-label="Avancement de la séance" aria-valuemin={0} aria-valuemax={seq.length} aria-valuenow={progress}>
        <span className={s.barFill} style={{ inlineSize: `${(progress / seq.length) * 100}%` }} />
      </div>
      <Cluster between align="center" nowrap>
        <Button size="sm" variant="ghost" icon="list" aria-haspopup="dialog" className={s.where}
          onClick={() => { outline.current?.showModal(); outline.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); }}>
          {where}
        </Button>
        <Cluster gap={1} nowrap>
          <Button size="sm" variant={prefs.sound ? 'secondary' : 'ghost'} icon={prefs.sound ? 'volume' : 'volumeOff'} aria-pressed={prefs.sound}
            onClick={() => setPrefs({ ...prefs, sound: !prefs.sound })}>Bips</Button>
          <Button size="sm" variant={prefs.voice ? 'secondary' : 'ghost'} icon="speech" aria-pressed={prefs.voice}
            onClick={() => { if (prefs.voice) stopVoice(); setPrefs({ ...prefs, voice: !prefs.voice }); }}>Voix</Button>
        </Cluster>
      </Cluster>
      <Outline dialog={outline} seq={seq} current={i} onPick={(n) => go(n)} />
      {sheet ? (
        <ChangeSheet extraOnly={sheet === 'extra' || done} current={cur?.name ?? ''} others={openParts} known={Object.values(exercises)}
          swappable={cur && !done ? curSwappable.map((from) => {
            const st = base.slice(cur.first, cur.last + 1).find((f) => f.step.exercise?.name === from)?.step.exercise;
            return { from, starterKey: st?.id ? exercises[st.id]?.starterKey ?? null : null };
          }) : []}
          machine={machineFor}
          swaps={Object.fromEntries(Object.entries(swaps).filter(([key]) => key.startsWith(`${curK}|`)).map(([key, v]) => [key.slice(key.indexOf('|') + 1), v]))}
          onOrder={startPart} onSwap={(from, to) => swap(curK, from, to)} onUndoSwap={(from) => unswap(curK, from)} onExtra={addExtra} onClose={() => setSheet(null)} />
      ) : null}
      {!restored ? null : done ? (
        <section className={cx(s.card, s.end)} aria-live="polite">
          <span className={s.endMark} aria-hidden="true"><Icon name="check" size={40} /></span>
          <Heading level={2} size={2}>Séance terminée, bravo !</Heading>
          <Text muted>{title}</Text>
          {clock.started ? <p className={s.total}><span>Durée</span>{formatElapsed(clock.elapsed)}</p> : null}
          {clock.started && clock.pauses >= 1000 ? <Text size="sm" muted>Pauses non comptées : {formatElapsed(clock.pauses)}</Text> : null}
          {skipped.length ? (
            <Text size="sm">{skipped.length > 1 ? 'Exercices passés' : 'Exercice passé'} : <strong>{skipped.map((k) => parts[k]?.name).filter(Boolean).join(', ')}</strong>.</Text>
          ) : null}
          {swapList.length ? <Text size="sm">Remplacé : <strong>{swapList.map((x) => `${x.from} → ${x.name}`).join(', ')}</strong>.</Text> : null}
          {extras.length ? <Text size="sm">En plus : <strong>{extras.map((x) => x.name).join(', ')}</strong>.</Text> : null}
          {skipped.length || swapList.length || extras.length ? <Text size="sm" muted>Ton retour le reprend pour ton coach.</Text> : null}
          <Stack gap={2} className={s.actions}>
            {feedbackHref ? <LinkButton href={feedbackHref} variant="coach" size="lg" block>Donner mon retour</LinkButton> : <Text size="sm" muted>Tu pourras donner ton retour à partir du jour de la séance.</Text>}
            <Button variant="ghost" block icon="chevronLeft" onClick={() => { clock.reopen(); go(seq.length - 1); }}>Revenir à la dernière étape</Button>
            <Button variant="ghost" block icon="plus" onClick={() => setSheet('extra')}>Ajouter un exercice fait en plus</Button>
            <Button variant="ghost" block onClick={() => { clock.reset(); setSkipped([]); keep(followSkipKey(sid), null); setDoneParts([]); keep(followDoneKey(sid), null); go(0, { gate: true }); }}>Recommencer</Button>
          </Stack>
        </section>
      ) : gate && gate.at === i && parts[partOf(i)] ? (
        <GateScreen key={`pret-${i}`} wid={wid} f={seq[i]!} part={parts[partOf(i)]!} k={Math.min(parts.length, new Set([...doneParts, ...skipped].filter((x) => x !== curK)).size + 1)} n={parts.length}
          nth={nth} seq={seq} after={gate.after}
          exercises={shownExercises} lastDone={lastDone} started={clock.started} pausedFor={clock.pausedFor} cues={cues} speak={entry === 'flow'}
          onGo={ready} onSkip={skipPart} onPrev={i > 0 ? () => go(i - 1) : null} onChange={() => setSheet('change')} machineNote={machineNote} />
      ) : breath && breath.at === i ? (
        <BreatherScreen key={`souffle-${i}`} breath={breath} next={seq[i]!} prev={seq[i - 1] ?? null} started={clock.started} paused={clock.paused} cues={cues}
          onTimer={(sec) => setBreath({ ...breath, pick: sec, until: sec === null ? null : Date.now() + sec * 1000 })} onGo={() => { clock.resume(); setBreath(null); }} onPrev={() => go(i - 1)} onPause={clock.pause} onResume={clock.resume} />
      ) : seq[i]!.wod ? (
        <WodScreen key={`wod-${i}`} sid={sid} f={seq[i] as FollowStep & { wod: NonNullable<FollowStep['wod']> }} startNow={entry === 'ready'}
          paused={clock.paused} pausedAt={clock.pausedAt} started={clock.started} pausedFor={clock.pausedFor} cues={cues}
          onBegin={() => { clock.start(); clock.resume(); }} onPause={clock.pause} onResume={clock.resume} onNext={advance} onPrev={i > 0 ? () => go(i - 1) : null}
          nextName={seq[i + 1] ? nameOf(seq[i + 1]!) : null} />
      ) : (
        <StepScreen key={i} wid={wid} sid={sid} f={seq[i]!} prev={seq[i - 1] ?? null} next={seq[i + 1] ?? null} exercises={shownExercises} logged={log[i]} lastDone={lastDone}
          carriedKg={carriedKg(i)}
          paused={clock.paused} pausedAt={clock.pausedAt} pausedFor={clock.pausedFor} started={clock.started} elapsed={clock.elapsed} cues={cues} onBegin={clock.start} entry={entry}
          onPause={clock.pause} onResume={clock.resume} onLog={(v) => note(i, v)} onNext={advance} onPrev={i > 0 ? () => go(i - 1) : null} machineNote={machineNote} />
      )}
    </Stack>
  );
}

/** D-167 · Le déroulé de la séance : ce qui est fait, l’étape en cours, ce qui vient ; toucher une étape y va. */
function Outline({ dialog, seq, current, onPick }: { dialog: RefObject<HTMLDialogElement | null>; seq: FollowStep[]; current: number; onPick: (n: number) => void }) {
  const close = () => dialog.current?.close();
  return (
    <dialog ref={dialog} className={s.outline} aria-labelledby="fw-outline" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className={s.outlineHead}>
        <h2 id="fw-outline" className={s.outlineTitle}>Déroulé</h2>
        <IconButton icon="close" label="Fermer le déroulé" onClick={close} />
      </div>
      <ol className={s.outlineList}>
        {seq.map((f, k) => (
          <li key={k}>
            <button type="button" className={cx(s.row, isRest(f) && s.rowRest, k < current && s.rowDone)} aria-current={k === current ? 'step' : undefined}
              onClick={() => { close(); if (k !== current) onPick(k); }}>
              <span className={s.rowMark} aria-hidden="true">{k < current ? <Icon name="check" size={16} /> : k + 1}</span>
              <span className={s.rowText}>
                <span className={s.rowName}>{nameOf(f)}</span>{' '}
                {detailOf(f) ? <span className={s.rowDetail}>{detailOf(f)}</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </dialog>
  );
}

type Entry = 'manual' | 'flow' | 'ready';

function StepScreen({ wid, sid, f, prev, next, exercises, logged, carriedKg = null, onLog, onNext, onPrev, onBegin, onPause, onResume, entry, lastDone, paused, pausedAt, pausedFor, started, elapsed, cues, machineNote = null }: {
  wid: string; sid: string; f: FollowStep; prev: FollowStep | null; next: FollowStep | null; exercises: Record<string, Exercise>; lastDone: Record<string, LastDone>;
  logged?: { reps: number | null; kg: number | null }; carriedKg?: number | null; onLog: (v: { reps: number | null; kg: number | null }) => void;
  onNext: () => void; onPrev: (() => void) | null; onBegin: () => void; onPause: () => void; onResume: () => void; entry: Entry;
  paused: boolean; pausedAt: number | null; pausedFor: number; started: boolean; elapsed: number; cues: Cues;
  /** D-229 : machine choisie à la place de celle prévue (échauffement, retour au calme, cardio). */
  machineNote?: string | null;
}) {
  const st = f.step;
  const ex = st.exercise?.id ? exercises[st.exercise.id] : undefined;
  const rest = isRest(f);
  const timed = st.measure.kind === 'time' ? st.measure.seconds : null;
  const stage = f.stage;
  const name = nameOf(f);
  const zone = zoneOf(f);
  // Une étape chronométrée montre sa durée dans le chrono, pas deux fois ; la zone a sa pastille.
  // D-164 : un palier de cardio montre ses réglages en grand (« niveau 2 · 60 tr/min »).
  const target = stage ? stage.settings : [timed ? null : describeMeasure(st.measure), st.intensity.kind === 'zone' ? null : describeIntensity(st.intensity)].filter(Boolean).join(' · ');
  const sets = [setLabel(f.sets), stage && stage.n > 1 ? `Palier ${stage.k} sur ${stage.n}` : null].filter(Boolean).join(' · ') || null;
  const lastOne = lastSetLabel(f);
  // D-165 · D-167 · D-172 : le repos part toujours seul ; par le fil, un effort enchaîné part seul, un effort après des
  // répétitions ou après « C’est parti » part après 5 s de mise en place ; revenir ou sauter à une étape laisse l’élève lancer.
  const how = rest ? 'auto' : entry === 'ready' ? 'lead' : entry === 'flow' ? followStart(prev, f) : 'idle';
  const start: CountStart = how === 'auto' || how === 'lead' ? how : 'idle';
  // Un chrono fini passe toujours à la suite : l’effort suivant, le repos, l’écran entre deux exercices ou la fin.
  const nextHow = next ? followStart(f, next) : null;
  const toEffort = nextHow === 'auto' && next !== null && !isRest(next);
  const endSound: SoundName | null = !next ? null : toEffort ? 'go' : 'end';
  const endText = !next ? 'Terminé !' : nextHow === 'gate' ? 'Bravo !' : rest ? 'C’est reparti !' : stage && next.stage ? 'Palier suivant'
    : toEffort ? (next.step.exercise?.name === st.exercise?.name ? 'Série suivante' : 'Exercice suivant') : 'Terminé !';
  const last = !rest && st.exercise ? lastDone[exerciseKey(st.exercise.id, st.exercise.name)] : undefined;
  const media = !rest && ex ? ExerciseMedia({ wid, exercise: ex }) : null;
  const phrase = announce(f, next, prev);

  // D-166 : la voix annonce l’étape dès qu’elle s’affiche (une fois la séance lancée) ; sinon au départ du chrono.
  const announced = useRef(false);
  useEffect(() => {
    if (started && !announced.current) { announced.current = true; cues.voice(phrase); }
    // À l’arrivée sur l’étape seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onStart = () => { onBegin(); if (!announced.current) { announced.current = true; cues.voice(phrase); } };

  // D-166 : temps passé sur une étape sans chrono (répétitions, distance, libre).
  const [since, setSince] = useState<number | null>(started ? elapsed : null);
  useEffect(() => { if (since === null && started) setSince(elapsed); }, [since, started, elapsed]);

  return (
    <section className={cx(s.card, rest && s.rest)} data-zone={zone || undefined} aria-labelledby="fw-name">
      <p className="ds-visually-hidden" aria-live="polite">{phrase}</p>
      <Stack gap={2}>
        {sets && !rest ? (
          <Cluster gap={2} align="center">
            <Eyebrow tone="coach">{sets}</Eyebrow>
            {lastOne ? <span className={s.lastOne}>{lastOne} !</span> : null}
          </Cluster>
        ) : rest ? <Eyebrow>Récupère</Eyebrow> : null}
        <Cluster gap={3} align="center" nowrap>
          {zone ? <ZoneChip zone={zone} size="lg" /> : null}
          <h2 id="fw-name" className={s.name}>{name}</h2>
        </Cluster>
        {target ? <p className={s.target}>{target}</p> : null}
        {machineNote ? <Text size="sm">Sur <strong>{machineNote}</strong>, noté pour ton coach.</Text> : null}
        {st.note ? <Text muted>{st.note}</Text> : null}
        {last ? <Text size="sm">La dernière fois : <strong>{last.text}</strong></Text> : null}
      </Stack>
      {timed ? (
        <Countdown sid={sid} index={f.index} seconds={timed} start={start} lead={!rest} paused={paused} pausedAt={pausedAt} cues={cues}
          endSound={endSound} endText={endText} warn={rest} onStart={onStart} onEnd={onNext} />
      ) : since !== null ? (
        <p className={s.since} aria-label={`Depuis ${formatElapsed(elapsed - since)} sur cette étape`}><Icon name="clock" size={16} />{formatElapsed(elapsed - since)}</p>
      ) : null}
      {rest && next ? <UpNext f={next} change={loadChange(prev, next)} /> : null}
      {/* Ce qu’on a fait se note juste sous l’objectif, à portée de pouce, pas sous les consignes. */}
      {!rest && st.exercise && st.measure.kind === 'reps' ? (
        <DoneInputs planned={{ reps: st.measure.reps, kg: st.intensity.kind === 'load' ? st.intensity.min : null }} value={logged} onChange={onLog}
          loadable={isLoadable(ex?.equipment, st.exercise.name)} lastKg={last?.topKg ?? null} carriedKg={carriedKg} />
      ) : null}
      {media || hasSteps(ex) ? (
        <Stack gap={2}>
          {media}
          {/* D-209 : les conseils de position se lisent d’un coup d’œil, sans ouvrir les consignes. */}
          {ex ? <PositionTips exercise={ex} /> : null}
          {/* Le geste a été lu avant l’exercice : pendant les séries, il reste à un toucher. */}
          {ex?.instructions ? (
            <Disclosure summary="Comment faire ?"><MachineSteps exercise={ex} tips={false} /></Disclosure>
          ) : null}
        </Stack>
      ) : null}
      {paused ? (
        // D-172 : la pause se lève au même endroit, sous le pouce ; l’étape reste visible, son chrono figé.
        <Stack gap={2} className={cx(s.actions, s.pausePanel)} aria-live="polite">
          <Cluster between align="center" nowrap>
            <Heading level={3} size={4}>Séance en pause</Heading>
            <span className={s.pausedFor} aria-label={`En pause depuis ${formatElapsed(pausedFor)}`}><Icon name="pause" size={14} />{formatElapsed(pausedFor)}</span>
          </Cluster>
          <Text size="sm" muted>{timed && !rest ? 'Le chrono attend. À la reprise, 5 secondes pour te remettre en place, puis il repart.' : 'Le chronomètre est arrêté. Reprends quand tu es prêt·e.'}</Text>
          <Button variant="coach" size="lg" icon="play" block onClick={onResume}>Reprendre</Button>
        </Stack>
      ) : (
        <Stack gap={2} className={s.actions}>
          <Cluster gap={2} nowrap grow>
            {onPrev ? <Button size="lg" icon="chevronLeft" onClick={onPrev} aria-label="Étape précédente" className={s.square} /> : null}
            {/* D-172 : pause toujours à portée de pouce, une fois la séance lancée. */}
            {started ? <Button size="lg" icon="pause" onClick={onPause} aria-label="Mettre la séance en pause" className={s.square} /> : null}
            {/* Étape chronométrée : le chrono est l’action principale, « Suivant » passe au second plan. */}
            <Button size="lg" variant={timed && !rest ? 'secondary' : 'coach'} icon={rest || timed ? undefined : 'check'} iconRight={rest || timed ? 'chevronRight' : undefined} onClick={onNext}>
              {rest ? 'Passer le repos' : timed ? 'Suivant' : 'Fait, suivant'}
            </Button>
          </Cluster>
          {rest ? null : next ? (
            <Text size="sm" muted>Ensuite : {followBreather(f, next) ? 'repos, puis ' : ''}{next.stage && next.stage.k > 1 ? `palier ${next.stage.k}` : isRest(next) ? 'repos' : nameOf(next)}{next.step.measure.kind !== 'open' ? ` · ${describeMeasure(next.step.measure)}` : ''}{next.stage?.settings ? ` · ${next.stage.settings}` : ''}</Text>
          ) : <Text size="sm" muted>Dernière étape.</Text>}
        </Stack>
      )}
    </section>
  );
}

/**
 * D-172 · Entre deux exercices (et au début de la séance) : bravo pour celui qui finit, ce qui vient en grand, la pause
 * qui court. L’élève prend son temps (boire, aller aux toilettes, changer de machine) et lance quand il est prêt :
 * 5 s de mise en place, puis le chrono part. Le chronomètre de séance est en pause pendant ce temps.
 */
function GateScreen({ wid, f, part, k, n, nth, seq, after, exercises, lastDone, started, pausedFor, cues, speak, onGo, onSkip, onPrev, onChange, machineNote = null }: {
  wid: string; f: FollowStep; part: FollowExercise; k: number; n: number; seq: FollowStep[]; after: string | null;
  /** D-229 : machine choisie à la place de celle prévue (échauffement, retour au calme, cardio). */
  machineNote?: string | null;
  /** D-196 : rang parmi les exercices seuls (sans l’échauffement ni le retour au calme), pour l’affichage et la voix. */
  nth: { k: number; n: number };
  exercises: Record<string, Exercise>; lastDone: Record<string, LastDone>; started: boolean; pausedFor: number; cues: Cues;
  speak: boolean; onGo: () => void; onSkip: () => void; onPrev: (() => void) | null;
  /** D-182 : machine prise : un autre exercice d’abord, un remplacement, un ajout. */
  onChange: () => void;
}) {
  const st = f.step;
  const ex = st.exercise?.id ? exercises[st.exercise.id] : undefined;
  const media = ex ? ExerciseMedia({ wid, exercise: ex }) : null;
  const last = st.exercise ? lastDone[exerciseKey(st.exercise.id, st.exercise.name)] : undefined;
  const zone = zoneOf(f);
  const stages = f.stage ? seq.slice(part.first, part.last + 1).filter((x) => x.stage) : [];
  const phrase = announceExercise(part, nth.k, nth.n, after !== null);
  useEffect(() => {
    // Annoncé en arrivant par le fil de la séance, pas après un rechargement.
    if (speak && started) cues.voice(phrase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className={cx(s.card, s.gate)} data-zone={zone || undefined} aria-labelledby="fw-gate">
      <p className="ds-visually-hidden" aria-live="polite">{phrase}</p>
      {after ? (
        <p className={s.gateDone}><span className={s.gateCheck} aria-hidden="true"><Icon name="check" size={16} /></span>Bravo, {after} : fait !</p>
      ) : null}
      <Stack gap={2}>
        <Eyebrow tone="coach">{part.phase === 'warmup' ? 'Échauffement' : part.phase === 'cooldown' ? 'Retour au calme' : nth.n > 1 ? `Exercice ${nth.k} sur ${nth.n}${nth.k === nth.n ? ' · le dernier' : ''}` : n > 1 ? 'Exercice' : 'Ta séance'}</Eyebrow>
        <Cluster gap={3} align="center" nowrap>
          {zone ? <ZoneChip zone={zone} size="lg" /> : null}
          <h2 id="fw-gate" className={s.name}>{part.name}</h2>
        </Cluster>
        {f.wod ? (
          <ol className={s.stages} aria-label="Mouvements">
            {f.wod.lines.map((l, k) => <li key={k}>{l}</li>)}
          </ol>
        ) : part.summary ? <p className={s.target}>{part.summary}</p> : null}
        {machineNote ? <Text size="sm">Sur <strong>{machineNote}</strong>, noté pour ton coach.</Text> : null}
        {stages.length > 1 ? (
          <ol className={s.stages} aria-label="Paliers à venir">
            {stages.map((x) => (
              <li key={x.index}><span className={s.stageK}>Palier {x.stage!.k}</span> {[describeMeasure(x.step.measure), x.stage!.settings].filter(Boolean).join(' · ')}</li>
            ))}
          </ol>
        ) : null}
        {st.note ? <Text muted>{st.note}</Text> : null}
        {last ? <Text size="sm">La dernière fois : <strong>{last.text}</strong></Text> : null}
      </Stack>
      {media || hasSteps(ex) ? (
        <Stack gap={2}>
          {media}
          {ex ? <PositionTips exercise={ex} /> : null}
          {/* Avant l’exercice, le temps de lire : le geste est déplié quand il n’y a pas d’animation. */}
          {ex?.instructions ? <Disclosure summary="Comment faire ?" open={!media}><MachineSteps exercise={ex} tips={false} /></Disclosure> : null}
        </Stack>
      ) : null}
      <Stack gap={3} className={s.actions}>
        {started ? (
          <Cluster between align="center" nowrap>
            <Text size="sm" muted>Prends ton temps : la séance est en pause.</Text>
            <span className={s.pausedFor} aria-label={`En pause depuis ${formatElapsed(pausedFor)}`}><Icon name="pause" size={14} />{formatElapsed(pausedFor)}</span>
          </Cluster>
        ) : null}
        <Button variant="coach" size="lg" icon="play" block onClick={onGo}>C’est parti</Button>
        <Text size="sm" muted>{f.wod ? 'Appuie quand tu es prêt·e : 10 secondes pour te mettre en place, puis le chrono du WOD part.' : st.measure.kind === 'time' ? 'Appuie quand tu es prêt·e : 5 secondes pour te mettre en place, puis le chrono part.' : 'Appuie quand tu es prêt·e, puis avance à ton rythme.'}</Text>
        <Button size="lg" variant="secondary" icon="repeat" block onClick={onChange}>Machine prise ? Changer</Button>
        {/* Douleur, manque de temps : passer l’exercice reste possible (une séance d’un seul exercice, non). */}
        {onPrev || n > 1 ? (
          <Cluster gap={2} nowrap grow>
            {onPrev ? <Button size="lg" icon="chevronLeft" onClick={onPrev} aria-label="Étape précédente" className={s.square} /> : null}
            {n > 1 ? <Button size="lg" variant="ghost" iconRight="chevronRight" onClick={onSkip}>{k < n ? (part.phase === 'warmup' ? 'Passer l’échauffement' : part.phase === 'cooldown' ? 'Passer le retour au calme' : 'Passer cet exercice') : part.phase === 'cooldown' ? 'Finir sans le retour au calme' : 'Finir sans cet exercice'}</Button> : null}
          </Cluster>
        ) : null}
      </Stack>
    </section>
  );
}

/** D-167 · Pendant le repos, ce qui vient, en assez grand pour se préparer de loin ; D-184 : la charge à changer, en évidence. */
function UpNext({ f, change }: { f: FollowStep; change?: { from: number; to: number } | null }) {
  const kg = (n: number) => n.toLocaleString('fr-BE', { maximumFractionDigits: 1 });
  return (
    <div className={s.upNext}>
      <span className={s.upLabel}>À suivre</span>
      <span className={s.upName}>{nameOf(f)}</span>
      {detailOf(f) ? <span className={s.upDetail}>{detailOf(f)}</span> : null}
      {change ? <span className={s.loadChange}>Prépare {kg(change.to)} kg <span>(au lieu de {kg(change.from)} kg)</span></span> : null}
    </div>
  );
}

const BREATH_TIMERS = [60, 90, 120];
const mmssOf = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * D-210 · Repos libre : le coach a enchaîné les séries sans repos, l’app propose quand même de récupérer. Le temps de
 * repos défile ; l’élève repart quand il veut, ou demande d’être prévenu (1 min, 1 min 30, 2 min) : bip 5 s avant la fin,
 * 3-2-1, puis la série suivante s’affiche.
 */
function BreatherScreen({ breath, next, prev, started, paused, cues, onTimer, onGo, onPrev, onPause, onResume }: {
  breath: Breath; next: FollowStep; prev: FollowStep | null; started: boolean; paused: boolean; cues: Cues;
  onTimer: (seconds: number | null) => void; onGo: () => void; onPrev: () => void; onPause: () => void; onResume: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef({ cues, onGo });
  latest.current = { cues, onGo };
  const lastLeft = useRef<number | null>(null);
  useEffect(() => {
    if (started) cues.voice('Repos. Repars quand tu es prêt.');
    // À l’arrivée seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Une pause de séance arrête le minuteur choisi ; le repos reste libre.
  useEffect(() => { if (paused && breath.until !== null) onTimer(null); }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const { until, pick } = breath;
  useEffect(() => {
    lastLeft.current = null;
    let gone = false;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      if (until === null || gone) return;
      const left = Math.max(0, Math.ceil((until - n) / 1000));
      const before = lastLeft.current;
      if (left === before) return;
      lastLeft.current = left;
      if (before === null) return;
      const c = latest.current.cues;
      if (left > 0) {
        if (restWarnAt(pick ?? 0, left)) { c.sound('warn'); c.voice('Prépare-toi.'); }
        else if (left <= 3) c.sound('tick');
        return;
      }
      gone = true;
      c.sound('go');
      setTimeout(() => latest.current.onGo(), 600);
    };
    tick();
    const t = setInterval(tick, 250);
    return () => { gone = true; clearInterval(t); };
  }, [until, pick]);
  const since = Math.max(0, Math.floor((now - breath.since) / 1000));
  const left = until === null ? null : Math.max(0, Math.ceil((until - now) / 1000));

  return (
    <section className={cx(s.card, s.rest)} aria-labelledby="fw-name">
      <Stack gap={2}>
        <Eyebrow>Récupère</Eyebrow>
        <h2 id="fw-name" className={s.name}>Repos</h2>
        <Text muted>Pas de repos fixé : repars quand tu es prêt·e.</Text>
      </Stack>
      <div className={s.timer}>
        <p className={s.clock} role="timer" aria-label={left === null ? `Repos depuis ${mmssOf(since)}` : `Encore ${mmssOf(left)} de repos`}>
          {left === null ? mmssOf(since) : left === 0 ? 'C’est reparti !' : mmssOf(left)}
        </p>
        {left !== null && pick ? <div className={s.timerBar} aria-hidden="true"><span style={{ inlineSize: `${Math.min(1, left / pick) * 100}%` }} /></div> : null}
        {paused ? null : (
          <div className={s.breathTimers} role="group" aria-label="Me prévenir dans">
            <span className={s.breathLabel}>Me prévenir dans</span>
            {BREATH_TIMERS.map((sec) => {
              const on = until !== null && pick === sec;
              return (
                <Button key={sec} size="sm" variant={on ? 'secondary' : 'ghost'} aria-pressed={on} onClick={() => onTimer(on ? null : sec)}>
                  {sec % 60 ? `${Math.floor(sec / 60)} min ${sec % 60}` : `${sec / 60} min`}
                </Button>
              );
            })}
          </div>
        )}
      </div>
      <UpNext f={next} change={loadChange(prev, next)} />
      {paused ? (
        <Stack gap={2} className={cx(s.actions, s.pausePanel)} aria-live="polite">
          <Heading level={3} size={4}>Séance en pause</Heading>
          <Text size="sm" muted>Le chronomètre est arrêté. Reprends quand tu es prêt·e.</Text>
          <Button variant="coach" size="lg" icon="play" block onClick={onResume}>Reprendre</Button>
        </Stack>
      ) : (
        <Cluster gap={2} nowrap grow className={s.actions}>
          <Button size="lg" icon="chevronLeft" onClick={onPrev} aria-label="Étape précédente" className={s.square} />
          {started ? <Button size="lg" icon="pause" onClick={onPause} aria-label="Mettre la séance en pause" className={s.square} /> : null}
          <Button size="lg" variant="coach" iconRight="chevronRight" onClick={onGo}>C’est reparti</Button>
        </Cluster>
      )}
    </section>
  );
}

/** D-167 · Mise en place avant un effort lancé au doigt : de quoi poser le téléphone et se mettre en position. */
const LEAD = 5;
const IDLE: Run = { endAt: null, frozen: null, extra: 0, goAt: null };
type CountStart = 'auto' | 'lead' | 'idle';

/**
 * Compte à rebours fondé sur l’heure de fin (juste même si le téléphone met la page en veille), gardé sur ce téléphone
 * pour être retrouvé après un rechargement (D-167). Bips sur les 3 dernières secondes, son de départ et de fin,
 * rappels vocaux, pause de la séance respectée (D-166) ; mise en place de 5 s avant un effort lancé au doigt (D-167)
 * et à chaque reprise après une pause (D-172) ; à la fin, la séance passe toujours à la suite (D-172).
 */
function Countdown({ sid, index, seconds, start, lead, paused, pausedAt, cues, endSound, endText, warn = false, onStart, onEnd }: {
  sid: string; index: number; seconds: number; start: CountStart; lead: boolean; paused: boolean; pausedAt: number | null; cues: Cues;
  endSound: SoundName | null; endText: string; onStart: () => void; onEnd: () => void;
  /** D-210 : un repos prévient 5 s avant sa fin. */
  warn?: boolean;
}) {
  const [run, setRun] = useState<Run>(() => {
    const saved = readRun(sid, index);
    if (saved) return saved;
    if (start === 'idle') return IDLE;
    if (paused) return { ...IDLE, frozen: seconds * 1000 };
    const t = Date.now();
    const goAt = start === 'lead' && lead ? t + LEAD * 1000 : null;
    return { endAt: (goAt ?? t) + seconds * 1000, frozen: null, extra: 0, goAt };
  });
  const [now, setNow] = useState(() => Date.now());
  const change = (f: (r: Run) => Run) => { setNow(Date.now()); setRun(f); };
  useEffect(() => { writeRun(sid, index, run); }, [sid, index, run]);
  // Pause de la séance : on fige le temps d’effort restant à l’instant de la pause (même si l’écran se met à jour plus tard,
  // ou si la page est rouverte après l’absence) ; à la reprise, 5 s pour se remettre en place (pas pour un repos).
  useEffect(() => {
    change((r) => {
      const t = Date.now();
      const at = Math.min(t, pausedAt ?? t);
      if (paused && r.endAt !== null) return { ...r, endAt: null, goAt: null, frozen: Math.max(0, r.endAt - Math.max(at, r.goAt ?? at)) };
      if (!paused && r.frozen !== null) {
        const goAt = lead ? t + LEAD * 1000 : null;
        return { ...r, frozen: null, goAt, endAt: (goAt ?? t) + r.frozen };
      }
      return r;
    });
    // À chaque pause ou reprise seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  // Les rappels lisent toujours les dernières valeurs, sans relancer la minuterie à chaque affichage.
  const latest = useRef({ cues, endSound, onEnd, seconds, paused, warn });
  latest.current = { cues, endSound, onEnd, seconds, paused, warn };
  const lastKey = useRef<string | null>(null);
  const ended = useRef(false);
  useEffect(() => {
    if (run.endAt === null || paused) return;
    const endAt = run.endAt;
    const goAt = run.goAt;
    const span = (latest.current.seconds + run.extra) * 1000;
    const tick = () => {
      // En pause depuis le dernier affichage : plus rien ne bouge, même avant que la minuterie soit arrêtée.
      if (latest.current.paused) return;
      const n = Date.now();
      setNow(n);
      const leadLeft = goAt !== null && n < goAt ? Math.ceil((goAt - n) / 1000) : 0;
      const left = Math.ceil(Math.min(Math.max(0, endAt - n), span) / 1000);
      const key = leadLeft ? `L${leadLeft}` : `E${left}`;
      if (key === lastKey.current) return;
      // Premier passage (départ, reprise après rechargement) : pas de son ; une minuterie déjà finie passe sans bruit.
      const before = lastKey.current;
      lastKey.current = key;
      const { cues: c } = latest.current;
      if (leadLeft) { if (before && leadLeft <= 3) c.sound('tick'); return; }
      if (before?.startsWith('L')) c.sound('go');
      if (left > 0) {
        if (before && latest.current.warn && restWarnAt(span / 1000, left)) { c.sound('warn'); c.voice('Prépare-toi.'); return; }
        if (before && left <= 3) c.sound('tick');
        const msg = before ? reminderAt(span / 1000, left) : null;
        if (msg) c.voice(msg);
        return;
      }
      if (ended.current) return;
      ended.current = true;
      if (before && latest.current.endSound) c.sound(latest.current.endSound);
      setTimeout(() => latest.current.onEnd(), 600);
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [run.endAt, run.goAt, run.extra, paused]);

  const span = (seconds + run.extra) * 1000;
  const inLead = run.endAt !== null && run.goAt !== null && now < run.goAt;
  const rem = run.frozen ?? (run.endAt !== null ? Math.max(0, run.endAt - Math.max(now, run.goAt ?? now)) : null);
  const running = rem !== null;
  const shown = !running ? seconds : inLead ? Math.min(LEAD, Math.ceil((run.goAt! - now) / 1000)) : Math.ceil(Math.min(rem, span) / 1000);
  const ratio = running ? Math.min(rem, span) / span : 1;
  const begin = () => {
    onStart();
    const t = Date.now();
    const goAt = lead ? t + LEAD * 1000 : null;
    change(() => ({ endAt: (goAt ?? t) + seconds * 1000, frozen: null, extra: 0, goAt }));
    if (!lead) cues.sound('go');
  };
  return (
    <div className={cx(s.timer, inLead && s.leading)}>
      {inLead ? <p className={s.leadLabel}>Mets-toi en place</p> : null}
      <p className={s.clock} aria-live={shown === 0 && !inLead ? 'assertive' : 'off'} role="timer">
        {inLead ? shown : shown === 0 ? endText : `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, '0')}`}
      </p>
      <div className={s.timerBar} aria-hidden="true"><span style={{ inlineSize: `${ratio * 100}%` }} /></div>
      {paused ? null : !running ? (
        <Button variant="primary" size="lg" icon="play" onClick={begin}>Démarrer le chrono</Button>
      ) : inLead ? (
        <Button size="sm" variant="secondary" onClick={() => change((r) => (r.endAt === null || r.goAt === null ? r : { ...r, endAt: r.endAt - Math.max(0, r.goAt - Date.now()), goAt: null }))}>Partir maintenant</Button>
      ) : shown > 0 ? (
        <Button size="sm" variant="secondary" onClick={() => change((r) => (r.endAt === null ? r : { ...r, endAt: r.endAt + 15_000, extra: r.extra + 15 }))}>+15 s</Button>
      ) : null}
    </div>
  );
}

/** « Fait : 10 rép. · 16 kg », prérempli avec le prévu ; l’élève corrige s’il a fait moins ou plus. */
/**
 * Séries notées (D-096, M4). D-208 : les kilos réels se notent aussi quand le coach n’a pas fixé de charge, sur un exercice
 * qui se charge (machine, haltères, barre) ; sinon « + kg » les ouvre. Les kilos de la dernière fois servent de point de départ.
 */
function DoneInputs({ planned, value, onChange, loadable = false, lastKg = null, carriedKg = null }: {
  planned: { reps: number; kg: number | null }; value?: { reps: number | null; kg: number | null };
  onChange: (v: { reps: number | null; kg: number | null }) => void; loadable?: boolean; lastKg?: number | null; carriedKg?: number | null;
}) {
  // D-208 : sans charge prévue, la série reprend les kilos de la précédente ; ce qui s’affiche est ce qui est noté.
  const carry = !value && planned.kg === null && carriedKg !== null;
  useEffect(() => { if (carry) onChange({ reps: planned.reps, kg: carriedKg }); }, [carry]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = value ?? { reps: planned.reps, kg: planned.kg ?? carriedKg };
  const [openKg, setOpenKg] = useState(false);
  const showKg = planned.kg !== null || v.kg !== null || loadable || openKg;
  const num = (t: string, max: number, step = 1) => (t.trim() === '' ? null : Math.max(0, Math.min(max, Math.round(Number(t.replace(',', '.')) / step) * step)));
  const changed = v.reps !== planned.reps || v.kg !== planned.kg;
  return (
    <div className={s.done}>
      <span className={s.doneLabel}>Fait</span>
      <span className={s.unit}>
        <Stepper className={s.stepper} onStep={(d) => onChange({ ...v, reps: stepped(v.reps ?? 0, d, 1, 0, 500) })}>
          <input className={s.num} type="number" inputMode="numeric" min={0} max={500} value={v.reps ?? ''} aria-label="Répétitions faites"
            onChange={(e) => onChange({ ...v, reps: num(e.target.value, 500) })} />
        </Stepper>
        <span aria-hidden="true">rép.</span>
      </span>
      {showKg ? (
        <span className={s.unit}>
          {/* Sans charge notée, le premier appui part des kilos de la dernière fois. */}
          <Stepper className={s.stepper} onStep={(d) => onChange({ ...v, kg: stepped(v.kg ?? lastKg ?? 0, d, 1, 0, 500) })}>
            <input className={s.num} type="number" inputMode="decimal" min={0} max={500} step={0.5} value={v.kg ?? ''} aria-label="Charge utilisée en kg"
              placeholder={lastKg !== null ? String(lastKg).replace('.', ',') : undefined}
              onChange={(e) => onChange({ ...v, kg: num(e.target.value, 500, 0.5) })} />
          </Stepper>
          <span aria-hidden="true">kg</span>
        </span>
      ) : <Button size="sm" variant="ghost" icon="plus" onClick={() => setOpenKg(true)}>kg</Button>}
      {showKg && v.kg === null && lastKg !== null ? (
        <Button size="sm" variant="ghost" onClick={() => onChange({ ...v, kg: lastKg })}>{String(lastKg).replace('.', ',')} kg, comme la dernière fois</Button>
      ) : null}
      {changed ? <Button size="sm" variant="ghost" onClick={() => onChange({ reps: planned.reps, kg: planned.kg })}>Comme prévu</Button> : null}
    </div>
  );
}
