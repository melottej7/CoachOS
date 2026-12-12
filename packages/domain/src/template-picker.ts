import { COACHOS_METHOD_LABELS, coachosMethodCategory, coachosSessionsFor, type CoachosMethod, type CoachosSession } from './coachos-sessions';
import { foldText } from './exercise-picker';
import type { FouleeLevel } from './foulee-library';
import { LIBRARY_CATEGORY_LABELS, TEMPLATE_LEVEL_LABELS, type LibraryCategory, type LibraryWorkout, type TemplateLevel } from './library';
import { SPORT_LABELS, type Modules, type Sport } from './sports';
import { describeBlock, describeTotals, structureTotals } from './structure';

/**
 * D-201 · Partir d’une séance type sans quitter la semaine de l’élève : la liste légère des séances du coach (titre,
 * sport, catégorie, résumé), sa recherche et les dernières utilisées. Le déroulé complet n’est lu qu’au choix.
 * D-214 : niveau de chaque séance et séances CoachOS (origine « coachos »), distinctes de celles du coach.
 */
export interface TemplateOption {
  id: string;
  title: string;
  sport: Sport;
  category: LibraryCategory;
  /** « 52 min · 8,4 km », « 45 min » ou « Durée libre ». */
  summary: string;
  /** Les premiers blocs, en clair, sur une ligne. */
  blocks: string;
  /** Repère Foulée (« palier 2/4 »), pour le coach seul. */
  tier: string | null;
  /** D-203 : favori du coach. */
  favorite: boolean;
  /** D-214 : niveaux de la séance ; vide = tous niveaux. */
  levels: TemplateLevel[];
  /** D-214 : séance du coach, ou séance CoachOS en lecture seule. */
  origin: 'mine' | 'coachos';
  /** D-214 : méthode d’une séance CoachOS. */
  method: CoachosMethod | null;
}

const FOULEE_TO_TEMPLATE: Record<FouleeLevel, TemplateLevel> = { D: 'beginner', I: 'intermediate', C: 'advanced' };

/** Niveaux d’une séance du coach : le sien, sinon ceux de la bibliothèque Foulée, sinon tous niveaux. */
export function templateLevels(t: { level?: TemplateLevel | null; meta?: { source?: string; levels?: FouleeLevel[] } | null }): TemplateLevel[] {
  if (t.level) return [t.level];
  const f = t.meta?.levels;
  return f && f.length < 3 ? [...new Set(f.map((l) => FOULEE_TO_TEMPLATE[l]))] : [];
}

const TEMPLATE_TO_FOULEE: Record<TemplateLevel, FouleeLevel> = { beginner: 'D', intermediate: 'I', advanced: 'C' };
/** Les mêmes niveaux, dans l’échelle que lit le générateur de programme ; absent = proposée à tous. */
export function programLevels(t: Parameters<typeof templateLevels>[0]): FouleeLevel[] | undefined {
  const l = templateLevels(t);
  return l.length ? l.map((x) => TEMPLATE_TO_FOULEE[x]) : undefined;
}

function summarize(w: LibraryWorkout): { summary: string; blocks: string } {
  const summary = w.intervals.length ? describeTotals(structureTotals(w.intervals, { sport: w.sport }))
    : w.durationSeconds ? `${Math.round(w.durationSeconds / 60)} min` : 'Durée libre';
  const lines = w.intervals.slice(0, 3).map((b) => describeBlock(b, w.sport));
  const blocks = w.intervals.length ? `${lines.join(' + ')}${w.intervals.length > 3 ? ' + …' : ''}` : (w.instructions ?? '').replace(/\s+/g, ' ').trim();
  return { summary, blocks: blocks.length > 160 ? `${blocks.slice(0, 159)}…` : blocks };
}

export function templateOption(t: {
  id: string; category: LibraryCategory; workout: LibraryWorkout; favorite?: boolean; level?: TemplateLevel | null;
  meta?: { source?: string; tier?: number; tiers?: number; levels?: FouleeLevel[] } | null;
}): TemplateOption {
  const w = t.workout;
  return {
    id: t.id, title: w.title, sport: w.sport, category: t.category, ...summarize(w),
    tier: t.meta?.tier && t.meta.tiers ? `palier ${t.meta.tier}/${t.meta.tiers}` : null,
    favorite: Boolean(t.favorite), levels: templateLevels(t), origin: 'mine', method: null,
  };
}

/** D-214 : une séance CoachOS dans la même liste légère. */
export function coachosOption(s: CoachosSession): TemplateOption {
  return {
    id: s.id, title: s.workout.title, sport: s.sport, category: coachosMethodCategory(s.method), ...summarize(s.workout),
    tier: null, favorite: false, levels: [s.level], origin: 'coachos', method: s.method,
  };
}
/** Bibliothèque, tranche 2 : selon les modules de l’espace (musculation, endurance). */
export const coachosOptions = (m: Modules = { endurance: true, strength: true }): TemplateOption[] => coachosSessionsFor(m).map(coachosOption);

/** Une séance « tous niveaux » convient à chacun ; sinon, le niveau demandé doit y être. */
export const fitsLevel = (o: { levels: TemplateLevel[] }, level: TemplateLevel | null): boolean => !level || !o.levels.length || o.levels.includes(level);

/**
 * Chaque mot doit se trouver (titre, sport, catégorie, niveau, méthode, blocs), sans accents ; le titre qui commence par la
 * recherche d’abord. Le niveau filtre comme le sport.
 */
export function searchTemplates(options: TemplateOption[], q: string, sport: Sport | null = null, level: TemplateLevel | null = null): TemplateOption[] {
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const kept = options.filter((o) => {
    if (sport && o.sport !== sport) return false;
    if (!fitsLevel(o, level)) return false;
    if (!words.length) return true;
    const hay = foldText(`${o.title} ${SPORT_LABELS[o.sport]} ${LIBRARY_CATEGORY_LABELS[o.category]} ${o.levels.map((l) => TEMPLATE_LEVEL_LABELS[l]).join(' ')} ${o.method ? COACHOS_METHOD_LABELS[o.method] : ''} ${o.blocks}`);
    return words.every((w) => hay.includes(w));
  });
  if (!words.length) return kept;
  const first = words[0]!;
  const rank = (o: TemplateOption) => (foldText(o.title).startsWith(first) ? 0 : foldText(o.title).includes(first) ? 1 : 2);
  return kept.map((o, k) => ({ o, k, r: rank(o) })).sort((a, b) => a.r - b.r || a.k - b.k).map((x) => x.o);
}

/** Sports présents dans la bibliothèque, celui de la séance en cours d’abord. */
export function templateSports(options: TemplateOption[], current: Sport | null = null): Sport[] {
  const seen = [...new Set(options.map((o) => o.sport))];
  return current && seen.includes(current) ? [current, ...seen.filter((s) => s !== current)] : seen;
}

/** Les dernières séances types utilisées qui existent encore, de la plus récente à la plus ancienne. */
export function recentTemplates(options: TemplateOption[], ids: string[], max = 4): TemplateOption[] {
  const byId = new Map(options.map((o) => [o.id, o]));
  return [...new Set(ids)].map((id) => byId.get(id)).filter((o): o is TemplateOption => Boolean(o)).slice(0, max);
}

export function pushRecentTemplate(prev: string[], id: string, max = 8): string[] {
  return [id, ...prev.filter((x) => x !== id)].slice(0, max);
}
