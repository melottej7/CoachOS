import type { Level } from './athlete-profile';
import { cssFrom400 } from './bilan-references';
import { testDistanceOf, vmaFromRace } from './performances';
import type { Sport } from './sports';
import { ZONE_GUIDE, ZONE_NAMES, ZONE_WORDS, zonePace, zonePower, zoneSwimPace, type Zone } from './structure';

/**
 * D-263 · « Mes zones » et tests qui les précisent (méthodologie Foulée §6.5, choix du fondateur) : 5 zones pour un
 * débutant ou un intermédiaire, 7 pour un confirmé ; tests de 6 minutes ou de 5 km (VMA), de 20 minutes à vélo (FTP),
 * 400 m puis 200 m en natation (CSS). Le résultat d’un test devient un repère quand le coach le valide, d’un geste.
 */

// ---------- Zones regroupées ----------

export interface ZoneGroup {
  /** Zones CoachOS couvertes (les séances parlent toujours en Z1 à Z7). */
  zones: Zone[];
  name: string;
  /** « Z1-Z2 », « Z4 ». */
  code: string;
  use: string; feel: string;
}

const groupOf = (zones: Zone[], name: string, feel: string, use: string): ZoneGroup => ({
  zones, name, feel, use, code: zones.length > 1 ? `Z${zones[0]}-Z${zones.at(-1)}` : `Z${zones[0]}`,
});

/** Confirmé (avancé, compétiteur) : les 7 zones ; sinon 5, en regroupant récupération et endurance, puis allure 5 km et VMA. */
export function zoneGroups(level: Level | null | undefined): ZoneGroup[] {
  if (level === 'advanced' || level === 'competitive') {
    return ([1, 2, 3, 4, 5, 6, 7] as Zone[]).map((z) => groupOf([z], ZONE_NAMES[z].replace(/^./, (c) => c.toUpperCase()), ZONE_GUIDE[z].feel, ZONE_GUIDE[z].use));
  }
  return [
    groupOf([1, 2], 'Facile', 'tu parles en phrases complètes', 'footing, sortie longue, récupération'),
    groupOf([3], 'Modéré', 'tu parles par bouts de phrase', 'sortie longue avec allures, allure marathon'),
    groupOf([4], 'Soutenu', 'quelques mots seulement', 'tempo, allure semi à 10 km'),
    groupOf([5, 6], 'Dur', 'intense, jamais un sprint', 'fractionné de 200 m à 1 km'),
    groupOf([7], 'Vite', 'vite mais relâché', 'lignes droites, côtes courtes'),
  ];
}
/** Les mots des séances au ressenti (D-233) couverts par un groupe : « très facile ou facile ». */
export const groupWords = (g: ZoneGroup) => g.zones.map((z) => ZONE_WORDS[z]).join(' ou ');

// ---------- Repères et cibles ----------

export type ZoneRef = 'vma' | 'ftp' | 'css';
export const ZONE_REFS: readonly ZoneRef[] = ['vma', 'ftp', 'css'];
export const ZONE_REF_LABELS: Record<ZoneRef, { name: string; sport: string; test: 'run' | 'bike' | 'swim' }> = {
  vma: { name: 'VMA', sport: 'Course à pied', test: 'run' },
  ftp: { name: 'FTP', sport: 'Vélo', test: 'bike' },
  css: { name: 'CSS', sport: 'Natation', test: 'swim' },
};
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
/** « 15,2 km/h », « 228 W », « 1:45 /100 m ». */
export function formatRef(ref: ZoneRef, value: number): string {
  if (ref === 'vma') return `${String(value).replace('.', ',')} km/h`;
  if (ref === 'ftp') return `${value} W`;
  return `${mmss(value)} /100 m`;
}
/** Repères utiles à un sport : course (VMA), vélo (FTP), natation (CSS), les trois en triathlon. */
export function zoneRefsFor(sport: Sport | null | undefined): ZoneRef[] {
  if (sport === 'cycling') return ['ftp'];
  if (sport === 'swimming') return ['css'];
  if (sport === 'triathlon') return ['vma', 'ftp', 'css'];
  if (sport === 'duathlon') return ['vma', 'ftp'];
  return ['vma'];
}
/** Cible d’un groupe de zones pour un repère : « 6:09 à 5:15 /km », « 125 à 170 W », « 2:30 à 1:59 /100 m ». */
export function groupTarget(g: ZoneGroup, ref: ZoneRef, value: number): string {
  const first = g.zones[0]!;
  const last = g.zones.at(-1)!;
  if (ref === 'vma') return `${mmss(zonePace(first, value)[0])} à ${mmss(zonePace(last, value)[1])} /km`;
  if (ref === 'ftp') return `${zonePower(first, value)[0]} à ${zonePower(last, value)[1]} W`;
  return `${mmss(zoneSwimPace(first, value)[0])} à ${mmss(zoneSwimPace(last, value)[1])} /100 m`;
}

// ---------- Tests ----------

export type ZoneTestKind = 'vma6' | 'distance' | 'ftp20' | 'css';
export type ZoneTest = { kind: 'vma6' } | { kind: 'distance'; meters: number } | { kind: 'ftp20' } | { kind: 'css' };

const RUN_SPORTS: ReadonlySet<Sport> = new Set(['running', 'trail', 'triathlon', 'duathlon']);

/**
 * Test reconnu d’après le titre de la séance (« Test … ») et son sport : 6 minutes, distance (D-090, « Test 5 km »),
 * 20 minutes à vélo, 400 m puis 200 m en natation. null sinon.
 */
export function zoneTestOf(title: string, sport: Sport, blocks: readonly unknown[]): ZoneTest | null {
  const t = title.trim();
  if (!/^test\b/i.test(t)) return null;
  if (sport === 'cycling' && /\b20\s*(?:min|minutes|')|ftp/i.test(t)) return { kind: 'ftp20' };
  if (sport === 'swimming' && (/400/.test(t) || /css/i.test(t))) return { kind: 'css' };
  if (RUN_SPORTS.has(sport) && /\b6\s*(?:min|minutes|')|vma/i.test(t) && !/\bkm\b/i.test(t.replace(/ou test 5 km/i, ''))) return { kind: 'vma6' };
  const meters = testDistanceOf(t, blocks);
  return meters ? { kind: 'distance', meters } : null;
}

/** VMA d’un test de 6 minutes : vitesse moyenne tenue (Foulée §6.5), km/h à une décimale. */
export function vmaFrom6(meters: number): number | null {
  const v = Math.round((meters / 360) * 3.6 * 10) / 10;
  return v >= 6 && v <= 30 ? v : null;
}
/** FTP d’un test de 20 minutes : 95 % de la puissance moyenne, arrondie au watt. */
export function ftpFrom20(watts: number): number | null {
  const f = Math.round(watts * 0.95);
  return f >= 50 && f <= 600 ? f : null;
}
/** CSS d’un 400 m puis d’un 200 m : (T400 − T200) / 2, en secondes pour 100 m. */
export function cssFromTest(t400: number, t200: number): number | null {
  if (t200 >= t400) return null;
  const c = Math.round((t400 - t200) / 2);
  return c >= 50 && c <= 300 ? c : null;
}

/** Repère proposé par un résultat de test (null si le résultat manque ou sort des bornes). */
export type TestProposal = { ref: 'vma'; value: number } | { ref: 'ftp'; value: number } | { ref: 'css'; value: number };
export function testProposal(test: ZoneTest, sport: Sport, r: { seconds?: number | null; meters?: number | null; watts?: number | null; seconds200?: number | null }): TestProposal | null {
  if (test.kind === 'vma6') { const v = r.meters ? vmaFrom6(r.meters) : null; return v ? { ref: 'vma', value: v } : null; }
  if (test.kind === 'distance') {
    const v = r.seconds && (sport === 'running' || sport === 'trail' || sport === 'triathlon' || sport === 'duathlon') ? vmaFromRace(test.meters, r.seconds) : null;
    return v ? { ref: 'vma', value: v } : null;
  }
  if (test.kind === 'ftp20') { const v = r.watts ? ftpFrom20(r.watts) : null; return v ? { ref: 'ftp', value: v } : null; }
  // Sans le 200 m, le 400 m seul donne une estimation (allure du 400 m + 6 %, comme au bilan).
  const v = r.seconds && r.seconds200 ? cssFromTest(r.seconds, r.seconds200) : r.seconds ? cssFrom400(r.seconds) : null;
  return v ? { ref: 'css', value: v } : null;
}

/** Comment faire chaque test, pour l’élève (page « Mes zones »). */
export const ZONE_TEST_GUIDES: Record<'run' | 'bike' | 'swim', { title: string; steps: string[] }> = {
  run: {
    title: 'Test de 6 minutes (VMA)',
    steps: [
      '15 minutes de footing facile, puis 3 ou 4 accélérations progressives.',
      '6 minutes le plus vite possible, à allure régulière : pars un peu en dedans.',
      'Note la distance parcourue (montre ou piste), puis 10 minutes très faciles.',
      'Sans piste ni montre : un 5 km chronométré convient aussi.',
    ],
  },
  bike: {
    title: 'Test de 20 minutes (FTP)',
    steps: [
      '20 minutes faciles, puis 5 minutes soutenues et 10 minutes faciles.',
      '20 minutes à la plus haute puissance que tu peux tenir, régulière.',
      'Note la puissance moyenne des 20 minutes (capteur de puissance ou home-trainer).',
    ],
  },
  swim: {
    title: 'Test 400 m puis 200 m (CSS)',
    steps: [
      '10 minutes faciles et quelques longueurs progressives.',
      '400 m nage libre le plus vite possible, à allure régulière ; note le temps.',
      '5 minutes de récupération, puis 200 m le plus vite possible ; note le temps.',
    ],
  },
};
