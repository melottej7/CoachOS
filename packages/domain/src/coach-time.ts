import { addDays, localToUtc, monthStart, todayIn, weekStart } from './dates';

/**
 * D-264 · Mon temps (plan D-200, étape 3). Le temps actif du coach est mesuré geste par geste dans son navigateur (onglet
 * visible, pause après deux minutes sans toucher l’écran ni le clavier), puis comparé au temps que le geste lui prenait
 * sans CoachOS, qu’il donne lui-même. Aucun élève n’entre ici : une mesure n’a qu’un geste, une façon, une durée, un instant.
 */

export const COACH_GESTURES = ['session', 'review', 'program'] as const;
export type CoachGesture = (typeof COACH_GESTURES)[number];
export type GestureMethod = 'hand' | 'template' | 'ai' | 'import' | 'method';

/** Façons possibles pour chaque geste ; la première est celle par défaut. */
export const GESTURE_METHODS: Record<CoachGesture, readonly GestureMethod[]> = {
  session: ['hand', 'template', 'ai'],
  review: ['hand', 'ai'],
  program: ['ai', 'import', 'method'],
};

export const GESTURE_LABELS: Record<CoachGesture, string> = {
  session: 'Écrire une séance',
  review: 'Traiter un retour',
  program: 'Créer un programme',
};

export const METHOD_LABELS: Record<GestureMethod, string> = {
  hand: 'À la main',
  template: 'Depuis une séance type',
  ai: 'Avec l’IA',
  import: 'Par import',
  method: 'Selon ta méthode',
};

export const isGestureMethod = (g: CoachGesture, m: string): m is GestureMethod => (GESTURE_METHODS[g] as readonly string[]).includes(m);

/** Sans geste pendant ce temps, le chronomètre s’arrête (le coach est parti, l’onglet est resté ouvert). */
export const IDLE_GRACE_MS = 120_000;
/** En dessous : une fausse manœuvre, rien n’est envoyé. */
export const MIN_SAMPLE_SECONDS = 3;
/** Au-dessus : refusé (3 h de temps actif sur un seul geste n’est pas crédible). */
export const MAX_SAMPLE_SECONDS = 10_800;
export const MAX_REFERENCE_MINUTES = 600;

// ---------- Chronomètre du temps actif ----------

export interface ActiveClock { total: number; last: number; visible: boolean }

export const startClock = (now: number): ActiveClock => ({ total: 0, last: now, visible: true });

const span = (c: ActiveClock, now: number) => (c.visible ? Math.min(Math.max(0, now - c.last), IDLE_GRACE_MS) : 0);

/** Un geste du coach (touche, clic, toucher, défilement) : le temps depuis le précédent compte, deux minutes au plus. */
export const clockTouch = (c: ActiveClock, now: number): ActiveClock => ({ total: c.total + span(c, now), last: now, visible: c.visible });
/** Onglet caché : le temps compte jusque-là, puis plus rien. */
export const clockHide = (c: ActiveClock, now: number): ActiveClock => ({ total: c.total + span(c, now), last: now, visible: false });
/** Onglet revenu : on repart de maintenant. */
export const clockShow = (c: ActiveClock, now: number): ActiveClock => (c.visible ? c : { total: c.total, last: now, visible: true });
/** Secondes actives jusqu’à maintenant, arrondies, bornées à MAX_SAMPLE_SECONDS. */
export const clockSeconds = (c: ActiveClock, now: number): number => Math.min(MAX_SAMPLE_SECONDS, Math.round((c.total + span(c, now)) / 1000));

// ---------- Comptes ----------

export interface TimeSample { gesture: CoachGesture; method: GestureMethod; seconds: number; at: number }
export type TimeReferences = Partial<Record<CoachGesture, number>>;

export interface MethodStat { method: GestureMethod; count: number; medianSeconds: number }
export interface GestureStat {
  gesture: CoachGesture;
  count: number;
  totalSeconds: number;
  medianSeconds: number | null;
  byMethod: MethodStat[];
  /** Minutes sans CoachOS, données par le coach ; null : pas données. */
  referenceMinutes: number | null;
  /** fois × référence − temps mesuré ; négatif si CoachOS est plus lent ; null sans référence ou sans geste. */
  savedSeconds: number | null;
}
export interface TimeSummary { count: number; totalSeconds: number; savedSeconds: number | null; gestures: GestureStat[] }

export const medianOf = (xs: readonly number[]): number | null => {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return Math.round(v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2);
};

export function summarizeTime(samples: readonly TimeSample[], refs: TimeReferences, from: number, to: number | null = null): TimeSummary {
  const inside = samples.filter((x) => x.at >= from && (to === null || x.at < to));
  const gestures = COACH_GESTURES.map((gesture): GestureStat => {
    const mine = inside.filter((x) => x.gesture === gesture);
    const totalSeconds = mine.reduce((a, x) => a + x.seconds, 0);
    const byMethod = GESTURE_METHODS[gesture]
      .map((method) => mine.filter((x) => x.method === method).map((x) => x.seconds))
      .map((xs, i) => ({ method: GESTURE_METHODS[gesture][i]!, count: xs.length, medianSeconds: medianOf(xs) ?? 0 }))
      .filter((m) => m.count > 0);
    const ref = refs[gesture] ?? null;
    return {
      gesture,
      count: mine.length,
      totalSeconds,
      medianSeconds: medianOf(mine.map((x) => x.seconds)),
      byMethod,
      referenceMinutes: ref,
      savedSeconds: ref === null || !mine.length ? null : mine.length * ref * 60 - totalSeconds,
    };
  });
  const saved = gestures.filter((g) => g.savedSeconds !== null);
  return {
    count: inside.length,
    totalSeconds: inside.reduce((a, x) => a + x.seconds, 0),
    savedSeconds: saved.length ? saved.reduce((a, g) => a + g.savedSeconds!, 0) : null,
    gestures,
  };
}

/** Début de la semaine (lundi) et du mois en cours, dans le fuseau de l’espace. */
export function timeWindows(now: Date, timeZone: string): { week: number; month: number; recent: number } {
  const today = todayIn(timeZone, now);
  const at = (date: string) => localToUtc(`${date}T00:00`, timeZone).getTime();
  return { week: at(weekStart(today)), month: at(monthStart(today)), recent: at(addDays(today, -89)) };
}

/** « 45 s », « 4 min », « 1 h 05 ». */
export function formatActive(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const m = min % 60;
  return `${Math.floor(min / 60)} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
}
