import { EXERCISE_EQUIPMENT_LABELS, MUSCLE_LABELS, MUSCLE_SHORT, MUSCLES, type ExerciseEquipment, type Muscle } from './exercises';
import { GYM_MACHINES, MACHINE_EXERCISES, type GymChain, type GymMachine, type MachineExercise } from './gym-machines';
import { CATALOG_EXERCISES, EXERCISE_LEVEL_LABELS, type CatalogExercise } from './exercise-catalog';

/**
 * D-199 · Un seul sélecteur d’exercices dans l’éditeur de séance : les exercices du coach et les machines de salle dans
 * une même liste, cherchés d’un même geste. Tout est pur ici : la liste, la recherche, les récents.
 */

/** Sans accents ni majuscules. */
export const foldText = (v: string): string => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Un exercice de la bibliothèque du coach, tel que le sélecteur le lit. */
export interface PickerExercise {
  id: string;
  name: string;
  muscle?: Muscle;
  equipment?: ExerciseEquipment[];
  /** Clé de l’exercice de départ ou de machine d’origine : évite de proposer deux fois la même machine. */
  starterKey?: string | null;
  /** D-203 : favori du coach. */
  favorite?: boolean;
}

export type PickerFilter = 'all' | Muscle | 'machines';
export type PickerGym = GymChain | 'all';

export interface PickerItem {
  /** `m:<id>` pour un exercice du coach, `k:<clé>` pour un exercice du catalogue (machine ou non) pas encore dans sa bibliothèque. */
  key: string;
  source: 'mine' | 'catalog' | 'machine';
  id: string | null;
  name: string;
  muscle: Muscle;
  /** Ligne secondaire : groupe et matériel, ou muscles et machine. */
  meta: string;
  machine: MachineExercise | null;
  /** D-209 : exercice du catalogue CoachOS hors machines (départ, gainage et poids du corps). */
  catalog: CatalogExercise | null;
  /** D-203 : favori du coach (jamais pour une machine pas encore dans sa bibliothèque). */
  favorite: boolean;
  /** Texte de recherche, déjà sans accents. */
  hay: string;
}

/** Machines d’une salle : sûres ou très probables (« selon le club » reste dans « Toutes les machines »). */
export function machineInGym(chains: GymMachine['chains'], gym: PickerGym): boolean {
  return gym === 'all' || chains[gym] === 'sure' || chains[gym] === 'likely';
}

const MACHINE_BY_KEY: ReadonlyMap<string, GymMachine> = new Map(GYM_MACHINES.map((m) => [m.key, m]));

/** Les exercices du coach d’abord (ordre alphabétique), puis ceux du catalogue CoachOS et des machines de la salle qu’il n’a pas encore. */
export function pickerItems(mine: PickerExercise[], gym: PickerGym = 'all'): PickerItem[] {
  const own: PickerItem[] = [...mine].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((e) => {
    const muscle = e.muscle ?? 'other';
    const gear = (e.equipment ?? []).map((x) => EXERCISE_EQUIPMENT_LABELS[x]).join(', ');
    return {
      key: `m:${e.id}`, source: 'mine', id: e.id, name: e.name, muscle, machine: null, catalog: null, favorite: Boolean(e.favorite),
      meta: gear ? `${MUSCLE_SHORT[muscle]} · ${gear}` : MUSCLE_SHORT[muscle],
      hay: foldText(`${e.name} ${MUSCLE_LABELS[muscle]} ${MUSCLE_SHORT[muscle]} ${gear}`),
    };
  });
  const keys = new Set(mine.map((e) => e.starterKey).filter(Boolean));
  const names = new Set(mine.map((e) => foldText(e.name)));
  const machines: PickerItem[] = MACHINE_EXERCISES.flatMap((e) => {
    const m = MACHINE_BY_KEY.get(e.machine);
    if (!m || !machineInGym(m.chains, gym) || keys.has(e.key) || names.has(foldText(e.name))) return [];
    return [{
      key: `k:${e.key}`, source: 'machine' as const, id: null, name: e.name, muscle: e.muscle, machine: e, catalog: null, favorite: false,
      meta: `${e.muscles} · ${m.name}`,
      hay: foldText(`${e.name} ${e.muscles} ${m.name} ${m.en} ${MUSCLE_LABELS[e.muscle]} machine`),
    }];
  });
  // D-209 : le catalogue hors machines (départ, gainage et poids du corps) se trouve d’un même geste ; il entre à l’ajout.
  const catalog: PickerItem[] = CATALOG_EXERCISES.flatMap((e) => {
    if (keys.has(e.key) || names.has(foldText(e.name))) return [];
    const gear = e.equipment.map((x) => EXERCISE_EQUIPMENT_LABELS[x]).join(', ');
    return [{
      key: `k:${e.key}`, source: 'catalog' as const, id: null, name: e.name, muscle: e.muscle, machine: null, catalog: e, favorite: false,
      meta: `${e.muscles || MUSCLE_SHORT[e.muscle]} · ${EXERCISE_LEVEL_LABELS[e.level]}`,
      hay: foldText(`${e.name} ${e.muscles} ${MUSCLE_LABELS[e.muscle]} ${MUSCLE_SHORT[e.muscle]} ${gear} ${e.also ?? ''}`),
    }];
  });
  return [...own, ...catalog, ...machines];
}

/** Chaque mot doit se trouver, dans n’importe quel ordre ; le filtre garde un groupe (« machines » est une vue à part). */
export function searchPicker(items: PickerItem[], q: string, filter: PickerFilter = 'all'): PickerItem[] {
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const kept = items.filter((i) => (filter === 'all' || filter === 'machines' || i.muscle === filter) && words.every((w) => i.hay.includes(w)));
  if (!words.length) return kept;
  // Le nom qui commence par la recherche d’abord : « squ » montre « Squat » avant « Bulgarian split squat ».
  const first = words[0]!;
  const rank = (i: PickerItem) => (foldText(i.name).startsWith(first) ? 0 : foldText(i.name).includes(first) ? 1 : 2);
  return kept.map((i, k) => ({ i, k, r: rank(i) })).sort((a, b) => a.r - b.r || a.k - b.k).map((x) => x.i);
}

/** Un exercice porte-t-il exactement ce nom (aux accents et majuscules près) ? */
export function exactPickerItem(items: PickerItem[], name: string): PickerItem | null {
  const n = foldText(name);
  return n ? items.find((i) => foldText(i.name) === n) ?? null : null;
}

/** Groupes à proposer en pastilles : ceux qui ont au moins un exercice, dans l’ordre habituel. */
export function pickerMuscles(items: PickerItem[]): Muscle[] {
  return MUSCLES.filter((m) => items.some((i) => i.muscle === m));
}

/** D-203 : les favoris d’abord, sans changer l’ordre du reste. */
export function favoritesFirst<T extends { favorite: boolean }>(items: T[]): T[] {
  return [...items.filter((i) => i.favorite), ...items.filter((i) => !i.favorite)];
}

/** Les derniers exercices utilisés qui existent encore, du plus récent au plus ancien. */
export function recentPickerItems(items: PickerItem[], recents: string[], max = 6): PickerItem[] {
  const byName = new Map(items.map((i) => [foldText(i.name), i]));
  const out: PickerItem[] = [];
  for (const r of recents) {
    const hit = byName.get(foldText(r));
    if (hit && !out.includes(hit)) out.push(hit);
    if (out.length >= max) break;
  }
  return out;
}

/** Ajoute des noms en tête des récents, sans doublon, bornés. */
export function pushRecentExercises(prev: string[], names: string[], max = 12): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  // Le dernier touché finit en tête.
  for (const n of [...names].reverse().concat(prev)) {
    const k = foldText(n);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(n.trim().slice(0, 80));
    if (out.length >= max) break;
  }
  return out;
}
