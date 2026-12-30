import {
  RECENT_HOURS_MIN, WEEKEND_MINUTES_CAP,
  type BreakLength, type Commitment, type Experience, type GoalDistance, type IntervalsTaste, type Level, type LongestRecent, type PracticeStatus,
  type RecentHours, type ResumedSince, type WeekendMinutes, type WeeklyHours, type WeeklySessions,
} from './athlete-profile';
import { isFiftyPlus, type AgeBand } from './bilan-background';
import type { CheckedProgram } from './ai-program';
import { addDays, formatShortDate, type LocalDate } from './dates';
import { currentEndurance, eventMinutes, longNeeded } from './feasibility';
import type { ProgramRisk } from './program';
import { intensityMix } from './session-profile';
import type { Sport } from './sports';
import { formatClock } from './structure';
import { isStrength } from './sports';

/**
 * D-261 · Méthode CoachOS pour l’IA de programme. Elle reprend la méthodologie écrite de Foulée (dossier de transmission,
 * annexe H, validée par le fondateur) et ses vrais programmes (METHODE_FONDATEUR.md, D-085 à D-107), étendue aux autres
 * sports d’endurance de CoachOS. Le code calcule un squelette (phases, volume, séance longue, séances de qualité, test),
 * l’IA écrit les séances dans ce cadre, le serveur contrôle le résultat. La demande du coach et « Ma méthode » passent
 * avant : un écart devient un point à vérifier, jamais une correction silencieuse.
 * Entrées : bilan de l’élève, repères, objectif, et minutes prévues des séances faites dans CoachOS (aucune donnée Strava).
 */

export const METHOD_VERSION = 'methode-coachos-v1';

/** Sports d’endurance qui reçoivent un squelette ; la musculation garde les règles générales. */
export const METHOD_SPORTS: readonly Sport[] = ['running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon'];
export const usesMethod = (sport: Sport | null | undefined): sport is Sport => Boolean(sport && METHOD_SPORTS.includes(sport));

// ---------- Hausse du volume selon le passé de l’élève (choix du fondateur du 6 décembre) ----------

export type RampKind = 'prudent' | 'regulier' | 'passif';
export interface Ramp {
  kind: RampKind;
  /** Hausse par semaine : le plus grand de pct % et minMin minutes. */
  pct: number; minMin: number;
  /** Passif solide : remontée plus rapide tant que le volume reste sous 80 % du volume visé. */
  fastPct: number; fastMinMin: number;
  label: string;
}
export const RAMPS: Record<RampKind, Ramp> = {
  prudent: { kind: 'prudent', pct: 10, minMin: 10, fastPct: 10, fastMinMin: 10, label: 'Profil prudent (débutant ou longue coupure) : +10 % par semaine au plus' },
  regulier: { kind: 'regulier', pct: 15, minMin: 20, fastPct: 15, fastMinMin: 20, label: '+15 % par semaine au plus, ou +20 min sur les petits volumes' },
  passif: { kind: 'passif', pct: 15, minMin: 20, fastPct: 25, fastMinMin: 30, label: 'Passif solide : remontée rapide, jusqu’à +25 % (ou +30 min) par semaine sous 80 % du volume visé, puis +15 %' },
};
export interface RampInput {
  level: Level | null; practiceStatus: PracticeStatus | null; experience: Experience | null; breakLength: BreakLength | null;
  /** Décision 2026-12-30-bilan-approfondi : tranche d’âge, si l’élève l’a donnée. */
  ageBand?: AgeBand | null;
}
const LONG_BREAK: ReadonlySet<BreakLength> = new Set(['6to12m', '1to3y', 'gt3y']);
const SOLID: ReadonlySet<Experience> = new Set(['3to5', 'gt5']);

/**
 * Le passé décide de la vitesse de reprise : +10 % pour un débutant ou une longue coupure sans passé solide, +15 % pour
 * un pratiquant, beaucoup plus vite pour un ancien pratiquant (3 ans et plus, ou 1 à 3 ans à bon niveau) qui revient.
 */
export function rampOf(p: RampInput): Ramp {
  const solid = Boolean(p.experience && (SOLID.has(p.experience) || (p.experience === '1to3' && (p.level === 'advanced' || p.level === 'competitive'))));
  // 50 ans et plus : +10 % par semaine (méthodologie de Foulée, annexe H) ; un ancien pratiquant garde une reprise un peu plus vive.
  if (isFiftyPlus(p.ageBand)) {
    return solid
      ? { kind: 'passif', pct: 10, minMin: 10, fastPct: 15, fastMinMin: 20, label: 'Passif solide, 50 ans et plus : jusqu’à +15 % (ou +20 min) par semaine sous 80 % du volume visé, puis +10 %' }
      : { ...RAMPS.prudent, label: 'Profil prudent (50 ans et plus) : +10 % par semaine au plus' };
  }
  if (solid) return RAMPS.passif;
  if (p.practiceStatus === 'beginner' || p.experience === 'lt1' || p.level === 'beginner') return RAMPS.prudent;
  if (p.practiceStatus === 'stopped' && p.breakLength && LONG_BREAK.has(p.breakLength)) return RAMPS.prudent;
  return RAMPS.regulier;
}

/** Volume le plus haut permis la semaine suivante (min). */
export function maxNext(prevMin: number, ramp: Ramp, targetMin: number | null): number {
  const fast = ramp.kind === 'passif' && targetMin !== null && prevMin < 0.8 * targetMin;
  return prevMin + Math.max((prevMin * (fast ? ramp.fastPct : ramp.pct)) / 100, fast ? ramp.fastMinMin : ramp.minMin);
}

// ---------- Squelette ----------

export type MethodPhase = 'tremplin' | 'developpement' | 'specifique' | 'recuperation' | 'affutage' | 'apres';
export const METHOD_PHASE_LABELS: Record<MethodPhase, string> = {
  tremplin: 'Tremplin', developpement: 'Développement', specifique: 'Spécifique', recuperation: 'Semaine allégée', affutage: 'Affûtage', apres: 'Après l’objectif',
};

/** Distance de l’épreuve (km, toutes disciplines) ; D-262 : épreuves du vélo, de la natation, du triathlon et du duathlon. */
export const GOAL_DISTANCE_KM: Record<GoalDistance, number | null> = {
  '5k': 5, '10k': 10, half: 21.1, marathon: 42.195, trail: null, cyclo: 120, tt: 20, swim_short: 1.5, swim_open: 3,
  tri_s: 25.75, tri_m: 51.5, tri_l: 113, tri_xl: 226, du_s: 27.5, du_m: 55,
  hyrox_open: null, hyrox_pro: null, hyrox_doubles: null, hyrox_relay: null, cf_open: null, cf_local: null, other: null,
};

export interface MethodInput {
  sport: Sport; weeks: number; startMonday: LocalDate;
  level: Level | null; practiceStatus: PracticeStatus | null; experience: Experience | null; breakLength: BreakLength | null; resumedSince: ResumedSince | null;
  longestRecent: LongestRecent | null; weeklySessions: WeeklySessions | null; weeklyHours: WeeklyHours | null;
  /** Jours disponibles du bilan : le nombre de séances visé. */
  availableDays: number[];
  /** Minutes prévues des séances faites ces 4 dernières semaines, par semaine (prescriptions CoachOS, jamais Strava). */
  recentWeeklyMin: number | null;
  goal: { distanceKm: number | null; eventDate: LocalDate | null; targetSeconds: number | null; label?: string | null } | null;
  /** Repère d’intensité connu pour ce sport (VMA, FTP, CSS), résultat récent ou repère du bilan de moins d’un an. */
  referenceKnown: boolean;
  /** D-262 : temps des 4 dernières semaines, investissement, temps du week-end, goût pour le fractionné (bilan). */
  recentHours?: RecentHours | null; commitment?: Commitment | null; weekendMinutes?: WeekendMinutes | null; intervalsTaste?: IntervalsTaste | null;
  /** Décision 2026-12-30-bilan-approfondi : tranche d’âge et séances souhaitées, si l’élève les a données. */
  ageBand?: AgeBand | null; sessionsWanted?: number | null;
}

/** Une semaine du squelette, en français : c’est aussi ce que lit l’IA. */
export interface MethodWeek {
  numero: number; phase: MethodPhase;
  /** Volume visé (min), séance longue (min), séances, dont séances de qualité (test compris). */
  minutes: number; longue: number; seances: number; qualite: number;
  test: string | null; course: boolean;
  /** Qualités dominantes de la phase pour ce sport et cette distance. */
  accent: string;
}
export interface MethodSkeleton { version: string; ramp: Ramp; depart: number; vise: number; semaines: MethodWeek[]; notes: string[] }

const SESSIONS_NOW: Record<WeeklySessions, number> = { '0to1': 1, '2to3': 2, '4to5': 4, '6plus': 6 };
const HOURS_NOW: Record<WeeklyHours, number> = { lt2: 90, '2to4': 180, '4to6': 300, '6to10': 480, gt10: 660 };
const r5 = (min: number) => Math.max(0, Math.round(min / 5) * 5);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const weeksBetween = (a: LocalDate, b: LocalDate) => Math.floor((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / (7 * 86_400_000));
export const hmText = (min: number) => (min < 60 ? `${Math.round(min)} min` : formatClock(Math.round(min / 5) * 5 * 60));

const TESTS: Partial<Record<Sport, string>> = {
  running: 'Test 6 minutes (VMA) ou test 5 km', trail: 'Test 6 minutes (VMA) ou test 5 km', triathlon: 'Test 6 minutes (VMA) ou test 5 km', duathlon: 'Test 6 minutes (VMA) ou test 5 km',
  cycling: 'Test 20 minutes (FTP)', swimming: 'Test 400 m puis 200 m (CSS)',
};

type DistanceBand = 'court' | 'semi' | 'long';
/** D-262 : bande d’épreuve selon sa durée (10 km ≈ 1 h, semi ≈ 2 h, marathon ≈ 4 h), valable pour tous les sports. */
const bandOf = (sport: Sport, km: number | null, level: Level | null): DistanceBand => {
  if (km === null) return 'court';
  const min = eventMinutes({ sport, distanceKm: km, targetSeconds: null, level: level ?? 'intermediate' });
  // Triathlon et duathlon : S court, M moyen, long à partir du 70.3 (durées typiques plus longues qu’en course).
  const multi = sport === 'triathlon' || sport === 'duathlon';
  return min <= (multi ? 110 : 75) ? 'court' : min <= (multi ? 240 : 165) ? 'semi' : 'long';
};

/** Qualités dominantes par phase (méthodologie Foulée §3, programmes du fondateur), puis les autres sports. */
function accentOf(sport: Sport, phase: MethodPhase, b: DistanceBand): string {
  if (phase === 'recuperation') return 'Moins de volume pour assimiler : une seule séance de qualité, raccourcie.';
  if (phase === 'apres') return 'Récupération : séances courtes et faciles, pas d’intensité la première semaine.';
  if (sport === 'cycling') return ({
    tremplin: 'Endurance (Z2), vélocité et technique.', developpement: 'Seuil (sweet spot), PMA courte, force à basse cadence.',
    specifique: 'Efforts à l’intensité de l’épreuve, sortie longue.', affutage: 'Rappels courts à l’intensité de course.',
  } as Record<MethodPhase, string>)[phase]!;
  if (sport === 'swimming') return ({
    tremplin: 'Technique et endurance aérobie.', developpement: 'Séries au seuil (CSS), vitesse courte.',
    specifique: 'Allure de course en séries.', affutage: 'Rappels courts, plus de récupération.',
  } as Record<MethodPhase, string>)[phase]!;
  if (sport === 'triathlon' || sport === 'duathlon') return ({
    tremplin: 'Endurance dans chaque sport, technique.', developpement: 'Seuil dans chaque sport, enchaînements vélo-course courts.',
    specifique: 'Enchaînements à l’allure de course, sortie longue à vélo.', affutage: 'Rappels courts, un enchaînement court.',
  } as Record<MethodPhase, string>)[phase]!;
  if (sport === 'trail') return ({
    tremplin: 'Endurance facile, côtes en marchant puis en courant.', developpement: 'Côtes, seuil en montée, sortie longue avec dénivelé.',
    specifique: 'Sorties longues sur un terrain proche de la course, descentes.', affutage: 'Rappels courts, sortie longue réduite.',
  } as Record<MethodPhase, string>)[phase]!;
  return ({
    tremplin: 'Endurance facile, lignes droites en fin de footing ; course/marche tant que l’élève ne tient pas 20 min d’une traite.',
    developpement: b === 'court' ? 'Fractionné du court au long : 200 m, côtes courtes, 400 m, 1 km ; seuil.' : b === 'semi' ? 'Seuil, VMA longue (800 m à 1 km), côtes.' : 'Seuil long, VMA longue, sortie longue progressive.',
    specifique: b === 'court' ? 'Allure course en fractionné, rappels VMA.' : b === 'semi' ? 'Allure semi en blocs, seuil.' : 'Allure marathon dans la sortie longue, seuil.',
    affutage: 'Rappels courts à l’allure course (4×3′ ou 4×500 m), le dernier au plus tard 3 jours avant ; la veille, repos ou 15′ faciles et lignes droites.',
  } as Record<MethodPhase, string>)[phase]!;
}

/** Squelette du programme selon la méthode ; null hors endurance. */
export function methodSkeleton(i: MethodInput): MethodSkeleton | null {
  if (!usesMethod(i.sport) || i.weeks < 1) return null;
  const W = i.weeks;
  const km = i.goal?.distanceKm ?? null;
  const evBand = bandOf(i.sport, km, i.level);
  const notes: string[] = [];
  const ramp = rampOf(i);
  const fifty = isFiftyPlus(i.ageBand);
  const prudentReprise = ramp.kind === 'prudent' && (i.practiceStatus === 'stopped' || i.practiceStatus === 'resumed' || i.practiceStatus === 'beginner');

  // Objectif daté dans la fenêtre : affûtage avant, récupération après.
  const raceIdx = i.goal?.eventDate && i.goal.eventDate >= i.startMonday ? weeksBetween(i.startMonday, i.goal.eventDate) : null;
  const race = raceIdx !== null && raceIdx < W ? raceIdx : null;
  if (i.goal?.eventDate && race === null && raceIdx !== null) notes.push(`L’objectif tombe après ces ${W} semaines : pas d’affûtage dans ce programme.`);
  const H = race !== null ? race + 1 : W;

  // Séances : une de plus qu’aujourd’hui au départ (3 au plus pour qui reprend de zéro), +1 toutes les 2 semaines.
  // Le nombre de séances souhaité par l’élève passe avant ses jours disponibles, sans les dépasser.
  const dayCount = i.availableDays.length;
  const wanted = clamp(i.sessionsWanted ? Math.min(i.sessionsWanted, dayCount || 6) : dayCount || (i.weeklySessions ? Math.max(3, SESSIONS_NOW[i.weeklySessions]) : 3), 2, 6);
  const now = i.weeklySessions ? SESSIONS_NOW[i.weeklySessions] : 2;
  const fromZero = i.practiceStatus === 'beginner' || i.practiceStatus === 'stopped';
  const startSessions = Math.min(wanted, fromZero ? 3 : Math.max(2, now + 1));

  // Volume de départ : ce que l’élève fait aujourd’hui, jamais son ancien niveau.
  const endurance = currentEndurance({ practiceStatus: i.practiceStatus, longestRecent: i.longestRecent });
  // D-262 : le temps déclaré des 4 dernières semaines vaut mieux que séances × plus longue sortie.
  const recent = !fromZero && i.recentHours ? RECENT_HOURS_MIN[i.recentHours] : null;
  const declared = fromZero
    ? startSessions * Math.min(endurance, 25)
    : Math.min(i.weeklyHours ? HOURS_NOW[i.weeklyHours] : Infinity, recent ?? Math.max(endurance, Math.max(1, now) * endurance * 0.8));
  const done = Boolean(i.recentWeeklyMin && i.recentWeeklyMin >= 20);
  const start = r5(Math.max(40, done ? i.recentWeeklyMin! : declared));
  notes.push(`Départ : ${hmText(start)} par semaine (${done ? 'séances faites ces 4 dernières semaines' : recent ? 'temps déclaré au bilan pour les 4 dernières semaines' : 'd’après le bilan'}).`);

  // Volume visé : séance longue nécessaire + qualité + séances faciles ; objectif général : +30 % au plus.
  let target: number;
  let longCap: number;
  if (km) {
    const longNeed = longNeeded({ sport: i.sport, distanceKm: km, targetSeconds: i.goal?.targetSeconds ?? null, level: i.level ?? 'intermediate' });
    const easy = clamp(Math.round(longNeed * 0.45), 30, 70);
    const q = wanted >= 4 ? 2 : 1;
    target = longNeed + q * (easy + 10) + Math.max(0, wanted - 1 - q) * easy;
    longCap = longNeed;
  } else {
    target = Math.max(wanted * 35, Math.min(start * 1.3, start + 90));
    longCap = i.sport === 'cycling' ? 240 : i.sport === 'swimming' ? 75 : 120;
  }
  // D-262 : investissement tranquille (−15 %) ou à fond (+10 %) ; séance longue plafonnée par le temps du week-end.
  const factor = i.commitment === 'relaxed' ? 0.85 : i.commitment === 'all_in' ? 1.1 : 1;
  target = r5(Math.max(start, target * factor));
  const weekendCap = i.weekendMinutes ? WEEKEND_MINUTES_CAP[i.weekendMinutes] : null;
  if (weekendCap !== null && longCap > weekendCap) {
    if (km) notes.push(`Séance longue limitée à ${hmText(weekendCap)} par le temps du week-end (l’objectif en demanderait ${hmText(longCap)}).`);
    longCap = weekendCap;
  }
  const running = i.sport === 'running' || i.sport === 'trail';
  const goalText = km ? (running || !i.goal?.label ? ` pour ${String(km).replace('.', ',')} km` : ` pour l’objectif ${i.goal.label}`) : '';
  notes.push(`Visé : ${hmText(target)} par semaine${goalText}. ${ramp.label}.`);
  if (factor !== 1) notes.push(i.commitment === 'relaxed' ? 'Investissement tranquille : volume visé réduit, une séance de qualité par semaine au plus.' : 'Investissement à fond : volume visé un peu plus haut, dans la hausse permise.');
  const easyQuality = i.intervalsTaste === 'dislike' && !i.goal?.targetSeconds;
  if (easyQuality) notes.push('N’aime pas le fractionné : une séance de qualité par semaine au plus, plutôt en continu (seuil, tempo, côtes).');
  if (i.sessionsWanted) notes.push(`Séances : ${wanted} par semaine au plus, d’après ce que l’élève souhaite${dayCount ? ' et ses jours disponibles' : ''}.`);
  if (fifty && W > 5) notes.push('50 ans et plus : une semaine allégée sur trois.');
  const qMax = i.commitment === 'relaxed' || easyQuality ? 1 : 2;

  // Phases : tremplin (3 semaines + décharge, D-107), développement en cycles 3 + 1 (2 + 1 prudent en reprise),
  // spécifique avant l’affûtage, affûtage selon la distance (méthodologie Foulée §3, R20).
  // Affûtage de 3 semaines seulement pour une longue épreuve en course ou en triathlon ; 2 au plus en vélo et en natation.
  const T = race === null ? 0 : H <= 2 ? 0 : H <= 5 ? 1 : evBand === 'long' && H >= 16 && i.sport !== 'cycling' && i.sport !== 'swimming' ? 3 : evBand !== 'court' ? 2 : 1;
  const S = race === null || km === null ? 0 : Math.min(evBand === 'court' ? 3 : evBand === 'semi' ? 4 : 6, Math.max(0, H - T - 4));
  const buildEnd = H - T; // première semaine d’affûtage
  const tremplin = Math.min(3, buildEnd);
  const deload = buildEnd > 4 ? 3 : -1;
  const cycle = prudentReprise || fifty ? 2 : 3;
  const phases: MethodPhase[] = [];
  let k = 0;
  for (let w = 0; w < W; w++) {
    if (race !== null && w > race) { phases.push('apres'); continue; }
    if (w >= buildEnd) { phases.push('affutage'); continue; }
    if (w < tremplin) { phases.push('tremplin'); continue; }
    if (w === deload) { phases.push('recuperation'); continue; }
    k++;
    // Pas de semaine allégée juste avant l’affûtage ni en dernière semaine d’un programme sans objectif daté.
    const light = k % (cycle + 1) === 0 && w !== buildEnd - 1;
    phases.push(light ? 'recuperation' : w >= buildEnd - S ? 'specifique' : 'developpement');
  }

  // Volume : croissance régulière vers le visé, plafonnée par la hausse permise ; décharge et affûtage relatifs au pic.
  // Passif solide : remontée rapide jusqu’à 80 % du visé, puis la croissance régulière reprend (Foulée, rampBonus).
  const build = phases.map((p, w) => (p === 'tremplin' || p === 'developpement' || p === 'specifique') && w < buildEnd);
  const nBuild = build.filter(Boolean).length;
  const minutes: number[] = [];
  let last = start, peak = start, seen = 0, deloads = 0;
  for (let w = 0; w < W; w++) {
    const p = phases[w]!;
    if (build[w]) {
      const steps = nBuild - seen; // semaines de construction restantes, celle-ci comprise
      let desired = seen === 0 ? start : last * Math.pow(target / last, 1 / Math.max(1, steps));
      if (seen > 0 && ramp.kind === 'passif' && last < 0.8 * target) desired = Math.max(desired, Math.min(0.8 * target, maxNext(last, ramp, target)));
      const want = seen === 0 ? start : Math.min(target, desired, maxNext(last, ramp, target));
      last = Math.max(last, want);
      peak = Math.max(peak, last);
      seen++;
      minutes.push(last);
    } else if (p === 'recuperation') {
      minutes.push(last * (deloads++ === 0 ? 0.8 : 0.75));
    } else if (p === 'affutage') {
      const t = w - buildEnd;
      const f = T === 1 ? [0.6] : T === 2 ? [0.75, 0.5] : [0.8, 0.65, 0.45];
      minutes.push(peak * (f[t] ?? 0.5));
    } else {
      minutes.push(peak * (w === (race ?? 0) + 1 ? 0.5 : 0.7));
    }
  }
  if (km && nBuild > 1 && peak < target * 0.95) notes.push(`Avec la hausse permise, le volume atteint ${hmText(peak)} sur les ${hmText(target)} visées : objectif ambitieux pour le délai.`);

  // Test : repère inconnu → test au départ (pratiquant qui tient 30 min) ou à la fin du tremplin ; test de fin pour comparer.
  const testName = TESTS[i.sport] ?? null;
  const testAt = new Set<number>();
  // Débutant en course/marche : pas de test avant de tenir 20 minutes d’une traite (6e semaine au plus tôt).
  const beginnerish = ramp.kind === 'prudent' && endurance < 20;
  if (testName && !i.referenceKnown) {
    const at = i.practiceStatus === 'regular' && endurance >= 30 ? 0 : beginnerish ? (W >= 6 ? 5 : -1) : Math.min(2, W - 1);
    if (at >= 0) testAt.add(at);
  }
  if (testName && race === null && W >= 8) testAt.add(W - 1);
  if (testAt.size) notes.push(i.referenceKnown ? 'Test en dernière semaine pour mesurer les progrès.' : `Repère inconnu : test en semaine ${[...testAt].sort((a, b) => a - b)[0]! + 1} pour caler les zones${beginnerish ? ' (au ressenti jusque-là)' : ''}.`);
  else if (testName && !i.referenceKnown) notes.push('Repère inconnu : séances au ressenti, test à placer dès que l’élève tient 20 minutes d’une traite.');
  if (race !== null) notes.push(`Objectif en semaine ${race + 1}, le ${formatShortDate(i.goal!.eventDate!)}.`);

  let sessions = startSessions;
  const semaines: MethodWeek[] = phases.map((phase, w) => {
    if (w > 0 && w % 2 === 0) sessions = Math.min(wanted, sessions + 1);
    const min = r5(minutes[w]!);
    const n = clamp(Math.min(sessions, Math.floor(min / 20)), 1, 6);
    const share = n <= 3 ? 0.5 : n === 4 ? 0.42 : 0.38;
    const isRace = race === w;
    const longue = isRace || phase === 'apres' ? 0 : r5(Math.min(longCap, min * share, phase === 'affutage' ? longCap * 0.6 : Infinity));
    let q = phase === 'tremplin' ? (w >= 2 && !beginnerish ? 1 : 0)
      : phase === 'developpement' || phase === 'specifique' ? (n >= 4 && i.level !== 'beginner' ? 2 : 1)
        : phase === 'recuperation' ? (w === deload ? 0 : 1)
          : phase === 'affutage' ? 1 : 0;
    const test = testAt.has(w) ? testName : null;
    if (test) q = Math.max(1, Math.min(q, 1));
    return { numero: w + 1, phase, minutes: min, longue, seances: n, qualite: Math.min(q, qMax, Math.max(0, n - 1)), test, course: isRace, accent: accentOf(i.sport, phase, evBand) };
  });
  return { version: METHOD_VERSION, ramp, depart: start, vise: target, semaines, notes };
}

// ---------- Contrôle du programme proposé ----------

const DAY = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const list = (ns: number[]) => (ns.length === 1 ? `semaine ${ns[0]}` : `semaines ${ns.slice(0, -1).join(', ')} et ${ns.at(-1)}`);

/**
 * Écarts du programme proposé à la méthode, regroupés par règle pour rester lisibles. Rien n’est bloqué : le coach lit
 * et décide (sa demande peut justifier l’écart).
 */
export function checkMethod(c: CheckedProgram, sk: MethodSkeleton, km: number | null = null): ProgramRisk[] {
  const byWeek = new Map(sk.semaines.map((w) => [w.numero, w]));
  const over: number[] = [], lowEndurance: string[] = [], notLighter: number[] = [], taperHigh: number[] = [], tooMany: number[] = [], noTest: number[] = [];
  const jumps: string[] = [];
  const backToBack: string[] = [];
  let ref: number | null = null; // dernière semaine de construction relue
  const ordered = [...c.weeks].sort((a, b) => a.number - b.number);
  let prevHard: { date: LocalDate; week: number; day: number } | null = null;
  for (const w of ordered) {
    const s = byWeek.get(w.number);
    if (!s) continue;
    if (w.minutes > s.minutes * 1.2 + 10) over.push(w.number);
    const building = s.phase === 'tremplin' || s.phase === 'developpement' || s.phase === 'specifique';
    if (building && ref !== null && ref > 0) {
      const cap = maxNext(ref, sk.ramp, sk.vise) + 5;
      if (w.minutes > cap) jumps.push(`semaine ${w.number} (+${Math.round((w.minutes / ref - 1) * 100)} %)`);
    }
    if (s.phase === 'recuperation' && ref !== null && w.minutes > ref * 0.95) notLighter.push(w.number);
    if (s.phase === 'affutage' && w.minutes > s.minutes * 1.25 + 10) taperHigh.push(w.number);
    if (building) ref = w.minutes;
    else if (ref === null) ref = w.minutes;

    let easy = 0, hard = 0, quality = 0, hasTest = false;
    for (const x of [...w.sessions].sort((a, b) => a.date.localeCompare(b.date))) {
      if (/^\s*test\b/i.test(x.title)) hasTest = true;
      if (!x.ok || isStrength(x.sport)) continue;
      const mix = intensityMix(x.blocks, x.sport);
      easy += mix.easy; hard += mix.specific + mix.intense;
      const isQuality = mix.specific + mix.intense >= 600;
      if (isQuality) quality++;
      const exigeante = isQuality || (s.longue > 0 && x.minutes >= Math.max(60, s.longue * 0.8));
      if (exigeante && prevHard && addDays(prevHard.date, 1) === x.date) backToBack.push(`semaine ${w.number} (${DAY[prevHard.day]} et ${DAY[x.day]})`);
      prevHard = exigeante ? { date: x.date, week: w.number, day: x.day } : null;
    }
    const min = s.phase === 'specifique' && km !== null && km > 15 ? 0.65 : s.phase === 'affutage' ? 0.7 : 0.75;
    if (easy + hard > 0 && easy / (easy + hard) < min) lowEndurance.push(`semaine ${w.number} (${Math.round((easy / (easy + hard)) * 100)} %)`);
    if (quality > s.qualite + (s.test ? 1 : 0)) tooMany.push(w.number);
    if (s.test && !hasTest) noTest.push(w.number);
  }
  const risks: ProgramRisk[] = [];
  if (jumps.length) risks.push({ level: 'risk', text: `Méthode · hausse de volume trop forte : ${jumps.join(', ')}. ${sk.ramp.label}.` });
  if (taperHigh.length) risks.push({ level: 'risk', text: `Méthode · affûtage trop chargé : ${list(taperHigh)} (−40 à −60 % de volume attendus).` });
  if (over.length) risks.push({ level: 'watch', text: `Méthode · plus de volume que prévu : ${list(over)}.` });
  if (notLighter.length) risks.push({ level: 'watch', text: `Méthode · semaine allégée qui ne l’est pas : ${list(notLighter)}.` });
  if (lowEndurance.length) risks.push({ level: 'watch', text: `Méthode · moins de 75 % du temps en endurance (Z1–Z2) : ${lowEndurance.join(', ')}.` });
  if (tooMany.length) risks.push({ level: 'watch', text: `Méthode · plus de séances de qualité que prévu : ${list(tooMany)}.` });
  if (backToBack.length) risks.push({ level: 'watch', text: `Méthode · deux séances exigeantes de suite : ${backToBack.join(', ')}.` });
  if (noTest.length) risks.push({ level: 'watch', text: `Méthode · test prévu sans séance « Test » : ${list(noTest)}.` });
  return risks;
}

// ---------- Consignes pour l’IA ----------

/** Méthode CoachOS en consignes, ajoutées aux consignes du programme (D-261). */
export const METHOD_PROMPT = [
  'Méthode CoachOS (endurance), tirée de Foulée et des programmes du fondateur. La demande du coach et sa méthode (« Ma méthode ») passent avant.',
  'Quand <squelette> est fourni, CoachOS l’a calculé pour cet élève : pour chaque semaine, suis sa phase, son volume en minutes (à 10 % près), sa séance longue, son nombre de séances, de séances de qualité, et le test prévu. Si la demande du coach le contredit, suis le coach et dis-le dans remarque. Le squelette vaut pour l’endurance : pour une demande de musculation seule, ignore-le. Écris l’intention de chaque semaine à partir de sa phase et de son accent.',
  'Pars de ce que l’élève tient aujourd’hui, jamais de son ancien niveau ni de ce que l’objectif exige. Une seule dimension progresse à la fois (durée, fréquence ou intensité).',
  'Au moins 75 % du temps de chaque semaine en endurance facile (Z1–Z2) ; en phase spécifique semi et marathon, des blocs à l’allure de course (Z3–Z4) sont admis jusqu’à 35 %.',
  'Séances de qualité : une même famille par bloc de 3 semaines, un palier de plus chaque semaine (8×200m, puis 10×200m, puis 12×200m), puis on change de famille. Du court au long : lignes droites, 200m, côtes courtes, 400m, 1km, puis l’allure de course. Pas de VMA longue sans 2 semaines de VMA courte.',
  'Jamais deux séances exigeantes de suite (qualité ou séance longue), pas de qualité la veille ni le lendemain de la séance longue. Débutant qui ne tient pas 20 minutes d’une traite : course/marche, 8×(1\' + R1\'30 marche), puis des fractions plus longues chaque semaine.',
  'Semaine allégée : 20 à 25 % de volume en moins, une qualité raccourcie. Affûtage : 40 à 60 % de volume en moins en gardant des rappels courts à l’allure de course, le dernier au plus tard 3 jours avant ; la veille, repos ou 15\' faciles et quelques lignes droites.',
  'Un footing par semaine se termine par un renforcement court (15 à 20 minutes : mollets, hanches, gainage), jamais la veille d’une séance clé.',
  'Test : le titre commence par « Test » (Test 6 minutes, Test 5 km, Test 20 minutes, Test 400 m) ; 15\' d’échauffement facile, l’effort, retour au calme ; la semaine du test, pas d’autre séance de qualité.',
  'Consignes dans le style du coach, entre guillemets : facile = tu peux parler ; au fractionné, la première répétition n’est jamais plus rapide que les suivantes ; une douleur qui augmente : arrête et préviens ton coach.',
  'Vélo, natation, trail, triathlon : mêmes principes (volume, 75 % en endurance, semaines allégées, affûtage), avec l’accent du squelette.',
].join('\n');
