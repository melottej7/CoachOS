import { machineHowTo, type Exercise, type ExerciseEquipment, type Muscle } from '@coachos/domain';

/**
 * D-096, D-199 · Un exercice de la bibliothèque du coach, tel que l’éditeur de séance le propose : de quoi le chercher
 * (groupe, matériel), éviter un doublon de machine (clé d’origine) et en montrer l’aperçu (consignes, vidéo).
 */
export interface ExerciseOption {
  id: string;
  name: string;
  equipment?: ExerciseEquipment[];
  muscle?: Muscle;
  starterKey?: string | null;
  instructions?: string | null;
  videoUrl?: string | null;
  clipId?: string | null;
  useBaseVideo?: boolean;
  /** D-203 : favori du coach. */
  favorite?: boolean;
  /** D-209 : conseils de position du coach (null : ceux de CoachOS, vide : effacés). */
  tips?: string | null;
}

/**
 * Pour l’aperçu sans alourdir la page : les consignes d’origine d’une machine ne voyagent pas (la fiche les connaît déjà),
 * les autres sont coupées à 600 caractères.
 */
export function toExerciseOption(x: Exercise): ExerciseOption {
  const standard = machineHowTo({ starterKey: x.starterKey, instructions: x.instructions })?.structured ?? false;
  return {
    id: x.id, name: x.name, equipment: x.equipment, muscle: x.muscle, starterKey: x.starterKey,
    instructions: standard || !x.instructions ? null : x.instructions.slice(0, 600), videoUrl: x.videoUrl, clipId: x.clipId, useBaseVideo: x.useBaseVideo, favorite: Boolean(x.favorite), tips: x.tips ?? null,
  };
}
