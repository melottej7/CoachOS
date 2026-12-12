import type { Sport } from './sports';
import { sessionProfile } from './session-profile';
import {
  cardioName, describeBlock, describeIntensity, describeMeasure, describeSets, describeStage, describeStageSettings, formatClock, formatKm, PHASE_LABELS,
  personalTarget, roundEstimate, stageProfile, structureTotals, wodLines, wodTitle, ZONE_GUIDE, type Block, type References, type Step, type Zone,
} from './structure';
import { isStrength } from './sports';

/**
 * D-129 · Lecture d’une séance « d’un coup d’œil » (refonte, direction Chrono) : chiffres clés, bande des zones,
 * une ligne par bloc avec la cible traduite pour l’élève. Calcul pur, partagé par l’élève et le coach.
 */
export interface SessionRow {
  /** Zone dominante du bloc (la plus haute), 0 si l’intensité n’est pas une zone. */
  zone: number;
  title: string;
  detail: string | null;
  /** Cible personnelle : « 6:09 à 5:33 /km », « 180 à 225 W ». */
  target: string | null;
  /**
   * D-215 (choix du fondateur) : sans cible chiffrée (ni VMA ni FTP), la sensation de la zone (D-087) :
   * « tu parles par bouts de phrase ». Jamais en natation, où le repère de la parole ne vaut pas.
   */
  feel: string | null;
  repeat: boolean;
  /** Pastille quand il n’y a pas de zone : « 4× » pour des séries. */
  badge: string | null;
  /** Exercices du bloc (bibliothèque), pour montrer leur vidéo. */
  exerciseIds: string[];
  /** D-164 : paliers d’un cardio sur machine, un texte par palier (« 7 min · niveau 2 »). */
  stages: string[];
  /** D-164 : profil des paliers (largeur selon la durée, hauteur selon le réglage), vide s’il n’y a rien à dessiner. */
  stageBars: { seconds: number; height: number }[];
}

export interface SessionView {
  /** Musculation (exercices) ou endurance (zones). */
  kind: 'endurance' | 'strength';
  exercises: number;
  sets: number;
  minutes: number | null;
  minutesApprox: boolean;
  /** D-266 : une partie de la séance n’a pas de durée connue (distance sans allure) : « au moins ». */
  minutesAtLeast: boolean;
  km: string | null;
  kmApprox: boolean;
  /** D-266 : une partie de la séance n’a pas de distance connue (minutes sans VMA) : « au moins », jamais « environ ». */
  kmAtLeast: boolean;
  /** Bande : une entrée par étape dépliée, zone 0 si inconnue. */
  segments: { zone: number; seconds: number }[];
  rows: SessionRow[];
  /** Zone la plus haute de la séance (0 si aucune). */
  keyZone: number;
}

const zoneOf = (s: Step): number => (s.intensity.kind === 'zone' ? s.intensity.zone : 0);

/** D-215 : sensation d’une zone quand aucune cible chiffrée ne la traduit. */
export function zoneFeel(zone: number, target: string | null, sport: Sport): string | null {
  if (!zone || target || sport === 'swimming') return null;
  return ZONE_GUIDE[zone as Zone]?.feel ?? null;
}

function maxZone(b: Block): number {
  return b.type === 'step' ? zoneOf(b) : Math.max(0, ...b.steps.map(maxZone));
}

function firstZoned(b: Block): Step | null {
  if (b.type === 'step') return zoneOf(b) ? b : null;
  const all = b.steps.map(firstZoned).filter((x): x is Step => x !== null);
  return all.sort((a, c) => zoneOf(c) - zoneOf(a))[0] ?? null;
}

function stepRow(s: Step, sport: Sport, refs?: References): SessionRow {
  const intensity = s.intensity.kind === 'zone' ? null : describeIntensity(s.intensity);
  if (s.cardio) {
    const c = s.cardio;
    const total = formatClock(c.stages.reduce((n, x) => n + x.seconds, 0));
    const one = c.stages.length === 1 ? describeStageSettings(c.stages[0]!, c.machine) : null;
    return {
      zone: 0, title: cardioName(s),
      // D-196 : le cardio d’échauffement ou de retour au calme dit son rôle.
      detail: [s.phase === 'warmup' ? 'Échauffement' : s.phase === 'cooldown' ? 'Retour au calme' : null, total, c.stages.length > 1 ? `${c.stages.length} paliers` : one, s.note].filter(Boolean).join(' · '),
      target: null, feel: null, repeat: false, badge: null, exerciseIds: s.exercise?.id ? [s.exercise.id] : [],
      stages: c.stages.length > 1 ? c.stages.map((x) => describeStage(x, c.machine)) : [],
      stageBars: stageProfile(c),
    };
  }
  if (s.exercise) {
    return { zone: 0, title: s.exercise.name, detail: [describeMeasure(s.measure), intensity, s.note].filter(Boolean).join(' · '), target: null, feel: null, repeat: false, badge: '1×', exerciseIds: s.exercise.id ? [s.exercise.id] : [], stages: [], stageBars: [] };
  }
  const target = personalTarget(s, sport, refs);
  return {
    zone: zoneOf(s),
    title: `${describeMeasure(s.measure)} · ${PHASE_LABELS[s.phase].toLocaleLowerCase('fr')}`,
    detail: [intensity, s.note].filter(Boolean).join(' · ') || null,
    target,
    feel: zoneFeel(zoneOf(s), target, s.sport ?? sport),
    repeat: false,
    badge: null,
    exerciseIds: [],
    stages: [], stageBars: [],
  };
}

const flat = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'step' ? [b] : flat(b.steps)));
const hasExercise = (b: Block) => flat([b]).some((x) => x.exercise || x.cardio);

/** Pastille d’un WOD : la durée pour AMRAP et EMOM, les tours pour un For time. */
function wodBadge(b: Extract<Block, { type: 'repeat' }>): string | null {
  const f = b.format!;
  if (f.kind === 'amrap') return `${f.minutes}′`;
  if (f.kind === 'emom') return `${b.times * f.everyMinutes}′`;
  return b.times > 1 ? `${b.times}×` : null;
}

/** Bloc AMRAP, EMOM ou For time : « AMRAP 12 min », « 10 Wall ball · 9 kg / 15 Burpees ». */
function wodRow(b: Extract<Block, { type: 'repeat' }>): SessionRow {
  const steps = flat(b.steps);
  const rest = steps.find((x) => !x.exercise && !x.cardio && x.phase === 'rest');
  return {
    zone: 0,
    title: wodTitle(b)!,
    detail: [wodLines(b).join(' / '), rest ? `repos ${describeMeasure(rest.measure)}` : null].filter(Boolean).join(' · '),
    target: null,
    feel: null,
    repeat: true,
    badge: wodBadge(b),
    exerciseIds: [...new Set(steps.map((x) => x.exercise?.id).filter((x): x is string => Boolean(x)))],
    stages: [], stageBars: [],
  };
}

/** Séries de musculation : « Squat goblet », « 4 séries · 10 répétitions · 16 kg · repos 1 min 30 s ». */
function strengthRow(b: Extract<Block, { type: 'repeat' }>): SessionRow {
  if (b.format) return wodRow(b);
  const steps = flat(b.steps);
  const work = steps.filter((x) => x.exercise || x.cardio);
  const rest = steps.find((x) => !x.exercise && !x.cardio && x.phase === 'rest');
  const names = [...new Set(work.map((x) => cardioName(x) || x.exercise!.name))];
  // D-184 : séries différentes, « 12 × 10 kg, 10 × 12 kg, 8 × 14 kg ».
  const what = work.map((x) => (x.cardio ? describeStep1(x) : describeSets(x) ?? [describeMeasure(x.measure), x.intensity.kind === 'load' ? describeIntensity(x.intensity) : null].filter(Boolean).join(' · ')));
  return {
    zone: 0,
    title: names.join(' + '),
    detail: [`${b.times} ${names.length > 1 ? 'tours' : 'séries'}`, [...new Set(what)].join(' / '), rest ? `repos ${describeMeasure(rest.measure)}` : null].filter(Boolean).join(' · '),
    target: null,
    feel: null,
    repeat: true,
    badge: `${b.times}×`,
    exerciseIds: [...new Set(work.map((x) => x.exercise?.id).filter((x): x is string => Boolean(x)))],
    stages: [], stageBars: [],
  };
}

/** Cardio dans une série : « 2 min · 1:55 /500 m » ou « 6 min en 3 paliers ». */
const describeStep1 = (x: Step) => (x.cardio!.stages.length === 1 ? describeStage(x.cardio!.stages[0]!, x.cardio!.machine) : `${formatClock(x.cardio!.stages.reduce((n, y) => n + y.seconds, 0))} en ${x.cardio!.stages.length} paliers`);

/**
 * `estimate` (D-266) : repères pour estimer durée et distance, VMA déduite comprise ; les allures cibles affichées
 * restent celles de `refs` (VMA fixée par le coach).
 */
export function sessionView(blocks: Block[], sport: Sport, refs?: References, declaredSeconds?: number | null, estimate?: References): SessionView {
  const est = estimate ?? refs;
  const totals = structureTotals(blocks, { sport, refs: est });
  const seconds = totals.seconds || declaredSeconds || 0;
  const bars = blocks.length ? sessionProfile(blocks, sport, est) : [];
  const rows = blocks.map((b): SessionRow => {
    if (b.type === 'step') return stepRow(b, sport, refs);
    if (hasExercise(b) || b.format) return strengthRow(b);
    const key = firstZoned(b);
    // Effort puis récupération : « 3 × 8 min », « récupération 3 min en Z1 ».
    const [work, rec] = b.steps;
    if (b.steps.length === 2 && work?.type === 'step' && rec?.type === 'step' && (rec.phase === 'recovery' || rec.phase === 'rest')) {
      const recZone = zoneOf(rec);
      const target = key ? personalTarget(key, sport, refs) : null;
      return {
        zone: maxZone(b), title: `${b.times} × ${describeMeasure(work.measure)}`,
        // D-233 : l’élève lit aussi l’effort sur 10 et les consignes (« récupération 1 min · marche »).
        detail: [work.intensity.kind === 'rpe' ? describeIntensity(work.intensity) : null, work.note,
          `récupération ${describeMeasure(rec.measure)}${recZone ? ` en Z${recZone}` : ''}`, rec.note].filter(Boolean).join(' · '),
        target, feel: zoneFeel(maxZone(b), target, key?.sport ?? sport), repeat: true, badge: null, exerciseIds: [], stages: [], stageBars: [],
      };
    }
    const target = key ? personalTarget(key, sport, refs) : null;
    return { zone: maxZone(b), title: describeBlock(b, sport).replace(/ · Z\d \([^)]*\)/g, (m) => m.replace(/ \([^)]*\)/, '')), detail: null, target, feel: zoneFeel(maxZone(b), target, key?.sport ?? sport), repeat: true, badge: null, exerciseIds: [], stages: [], stageBars: [] };
  });
  const strengthSession = isStrength(sport) || blocks.some(hasExercise);
  // D-196 : l’échauffement et le retour au calme ne comptent pas parmi les exercices.
  const exerciseNames = new Set(flat(blocks).filter((x) => (x.exercise || x.cardio) && !(x.cardio && (x.phase === 'warmup' || x.phase === 'cooldown'))).map((x) => cardioName(x) || x.exercise!.name));
  const sets = blocks.reduce((n, b) => n + (b.type === 'repeat' && hasExercise(b) ? b.times : b.type === 'step' && b.exercise ? 1 : 0), 0);
  return {
    kind: strengthSession ? 'strength' : 'endurance',
    exercises: exerciseNames.size,
    sets,
    minutes: seconds ? Math.round(roundEstimate({ ...totals, seconds }) / 60) : null,
    minutesApprox: totals.estimated || totals.unknownTime,
    minutesAtLeast: totals.unknownTime && totals.seconds > 0,
    km: totals.totalMeters ? formatKm(totals.totalMeters) : null,
    kmApprox: totals.distanceEstimated || totals.unknownDistance,
    kmAtLeast: totals.unknownDistance,
    segments: bars.map((x) => ({ zone: x.levelKnown ? x.level : 0, seconds: x.seconds })),
    rows,
    keyZone: Math.max(0, ...blocks.map(maxZone)),
  };
}
