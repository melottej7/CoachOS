/** Sports du catalogue (table public.sports). */
export const SPORTS = ['running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon', 'strength', 'fitness', 'hyrox', 'crossfit'] as const;
export type Sport = (typeof SPORTS)[number];

export const SPORT_LABELS: Record<Sport, string> = {
  running: 'Course à pied',
  trail: 'Trail',
  cycling: 'Cyclisme',
  swimming: 'Natation',
  triathlon: 'Triathlon',
  duathlon: 'Duathlon',
  strength: 'Musculation',
  fitness: 'Remise en forme',
  hyrox: 'Hyrox',
  crossfit: 'CrossFit',
};

/** D-096 : sports d’endurance et musculation, activables séparément dans l’espace du coach. */
export const ENDURANCE_SPORTS: readonly Sport[] = ['running', 'trail', 'cycling', 'swimming', 'triathlon', 'duathlon'];
/**
 * Décision 2026-12-08-specialites-fitness · Remise en forme, Hyrox et CrossFit : séances par exercices, comme la
 * musculation (la course d’un Hyrox s’écrit comme un exercice cardio). Toute la logique « séance par exercices »
 * passe par `isStrength`.
 */
export const HYBRID_SPORTS: readonly Sport[] = ['fitness', 'hyrox', 'crossfit'];
export const STRENGTH_SPORTS: readonly Sport[] = ['strength', ...HYBRID_SPORTS];
export const isStrength = (s: Sport | null | undefined) => !!s && STRENGTH_SPORTS.includes(s);
export const isHybrid = (s: Sport | null | undefined) => !!s && HYBRID_SPORTS.includes(s);

/**
 * D-102 (M5) · Modules de l’espace, d’après les sports encadrés cochés par le coach (profil de l’espace) :
 * endurance, séances par exercices (musculation et sports hybrides), ou les deux. Rien de coché = tout (aucune restriction).
 * `hybrid` (remise en forme, Hyrox, CrossFit) et `lifting` (musculation cochée) choisissent les packs métier ;
 * absents, ils ne restreignent rien.
 */
export interface Modules { endurance: boolean; strength: boolean; hybrid?: boolean; lifting?: boolean }
export function modulesOf(sports: readonly Sport[] | null | undefined): Modules {
  if (!sports?.length) return { endurance: true, strength: true };
  return {
    endurance: sports.some((s) => !isStrength(s)), strength: sports.some(isStrength),
    hybrid: sports.some(isHybrid), lifting: sports.includes('strength'),
  };
}
/** Sports proposés à la création d’une séance : ceux du module actif ; la valeur en cours reste toujours proposée. */
export function sportsFor(m: Modules, current?: Sport | null): Sport[] {
  const list = SPORTS.filter((s) => (isHybrid(s) ? m.strength && (m.hybrid ?? true) : isStrength(s) ? m.strength : m.endurance));
  return current && !list.includes(current) ? [...list, current] : list;
}

/** D-121 · Exemple de titre proposé à la création d’une séance, selon le sport. */
export const SPORT_TITLE_EXAMPLES: Record<Sport, string> = {
  running: 'Footing facile',
  trail: 'Sortie trail en côtes',
  cycling: 'Sortie vélo souple',
  swimming: 'Séries de 100 m',
  triathlon: 'Enchaînement vélo puis course',
  duathlon: 'Enchaînement course puis vélo',
  strength: 'Renforcement jambes et gainage',
  fitness: 'Circuit remise en forme',
  hyrox: 'Simulation Hyrox',
  crossfit: 'WOD du jour',
};
