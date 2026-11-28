import { foldText } from './exercise-picker';
import { LIBRARY_CATEGORY_LABELS, type LibraryCategory, type LibraryWorkout } from './library';
import { SPORT_LABELS, type Sport } from './sports';
import { describeBlock, describeTotals, structureTotals } from './structure';

/**
 * D-201 · Partir d’une séance type sans quitter la semaine de l’élève : la liste légère des séances du coach (titre,
 * sport, catégorie, résumé), sa recherche et les dernières utilisées. Le déroulé complet n’est lu qu’au choix.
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
}

export function templateOption(t: { id: string; category: LibraryCategory; workout: LibraryWorkout; meta?: { tier: number; tiers: number } | null; favorite?: boolean }): TemplateOption {
  const w = t.workout;
  const summary = w.intervals.length ? describeTotals(structureTotals(w.intervals, { sport: w.sport }))
    : w.durationSeconds ? `${Math.round(w.durationSeconds / 60)} min` : 'Durée libre';
  const lines = w.intervals.slice(0, 3).map((b) => describeBlock(b, w.sport));
  const blocks = w.intervals.length ? `${lines.join(' + ')}${w.intervals.length > 3 ? ' + …' : ''}` : (w.instructions ?? '').replace(/\s+/g, ' ').trim();
  return {
    id: t.id, title: w.title, sport: w.sport, category: t.category, summary,
    blocks: blocks.length > 160 ? `${blocks.slice(0, 159)}…` : blocks,
    tier: t.meta ? `palier ${t.meta.tier}/${t.meta.tiers}` : null,
    favorite: Boolean(t.favorite),
  };
}

/** Chaque mot doit se trouver (titre, sport, catégorie, blocs), sans accents ; le titre qui commence par la recherche d’abord. */
export function searchTemplates(options: TemplateOption[], q: string, sport: Sport | null = null): TemplateOption[] {
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const kept = options.filter((o) => {
    if (sport && o.sport !== sport) return false;
    if (!words.length) return true;
    const hay = foldText(`${o.title} ${SPORT_LABELS[o.sport]} ${LIBRARY_CATEGORY_LABELS[o.category]} ${o.blocks}`);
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
