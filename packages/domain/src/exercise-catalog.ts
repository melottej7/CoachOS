import { splitTips, starterKey, STARTER_EXERCISES, type ExerciseEquipment, type Muscle } from './exercises';
import { MACHINE_EXERCISES, MACHINE_LEVEL_LABELS, type MachineLevel } from './gym-machines';

/**
 * D-209 · Catalogue CoachOS hors machines et conseils de position.
 *
 * 1. Gainage et poids du corps : les exercices qui manquaient aux exercices de départ (D-096), chacun avec ses muscles,
 *    son niveau et ses consignes. Catalogue à part pour ne pas toucher aux exercices de départ (dessins D-207).
 * 2. Conseils de position : deux ou trois repères courts et concrets par exercice du catalogue (départ, poids du corps,
 *    machines), qui complètent les consignes sans les répéter. L’élève les lit sur sa fiche et pendant « Suivre ».
 *    En base, `exercises.tips` vaut null tant que le coach n’y a pas touché : on montre alors ceux de CoachOS, qui
 *    peuvent s’améliorer sans réécrire une ligne. Le texte du coach prime ; une chaîne vide veut dire « effacés ».
 *    Les consignes (`instructions`) du coach ne sont jamais réécrites.
 * Consignes générales, sans avis médical.
 */

export type ExerciseLevel = MachineLevel;
export const EXERCISE_LEVEL_LABELS = MACHINE_LEVEL_LABELS;

/** Un exercice du catalogue CoachOS qui n’est pas sur machine (départ ou poids du corps). */
export interface CatalogExercise {
  key: string;
  name: string;
  muscle: Muscle;
  equipment: ExerciseEquipment[];
  instructions: string;
  level: ExerciseLevel;
  /** Muscles travaillés, en clair. */
  muscles: string;
  /** Recherche en plus du nom (synonymes, nom anglais), sans accents. */
  also?: string;
}

type Entry = [name: string, muscle: Muscle, equipment: ExerciseEquipment[], level: ExerciseLevel, muscles: string, instructions: string, also?: string];

const BW: ExerciseEquipment[] = ['bodyweight'];
const MAT: ExerciseEquipment[] = ['mat', 'bodyweight'];

/** Gainage et poids du corps (D-209) : sans matériel ou presque, à la maison comme à la salle. */
const BODYWEIGHT: Entry[] = [
  // ---------- Planches ----------
  ['Planche bras tendus', 'core', MAT, 1, 'Abdominaux, épaules', 'En haut de la pompe : mains au sol, bras tendus, corps aligné de la tête aux talons. Tiens en respirant calmement.', 'gainage planche haute high plank'],
  ['Planche genoux au sol', 'core', MAT, 1, 'Abdominaux, épaules', 'Sur les avant-bras et les genoux, corps aligné des épaules aux genoux. La version pour débuter la planche.', 'gainage facile'],
  ['Planche avec touches d’épaules', 'core', MAT, 2, 'Abdominaux, obliques, épaules', 'En planche bras tendus, touche l’épaule opposée avec une main, puis l’autre, sans laisser le bassin tourner.', 'gainage shoulder taps'],
  ['Planche haute-basse', 'core', MAT, 2, 'Abdominaux, épaules, triceps', 'Passe de la planche sur les avant-bras à la planche bras tendus, une main après l’autre, puis redescends. Alterne le bras qui commence.', 'gainage dynamique up down commando'],
  ['Planche avec levée de jambe', 'core', MAT, 2, 'Abdominaux, fessiers', 'En planche sur les avant-bras, lève une jambe tendue de quelques centimètres, tiens deux secondes, repose et alterne.', 'gainage'],
  ['Planche jacks', 'core', MAT, 2, 'Abdominaux, épaules, cardio', 'En planche bras tendus, écarte et resserre les pieds en petits sauts, comme un jumping jack au sol.', 'gainage cardio'],
  ['Planche inversée', 'core', MAT, 2, 'Fessiers, lombaires, épaules', 'Assis, mains au sol derrière les fesses, doigts vers les pieds. Monte le bassin jusqu’à aligner épaules, hanches et talons. Tiens.', 'gainage dorsal reverse plank'],
  ['Planche de l’ours', 'core', MAT, 1, 'Abdominaux, épaules, cuisses', 'À quatre pattes, orteils en appui, décolle les genoux de quelques centimètres et tiens, dos plat.', 'gainage bear plank'],
  // ---------- Gainage latéral ----------
  ['Planche latérale genou au sol', 'core', MAT, 1, 'Obliques, fessiers', 'Sur un avant-bras et le genou du même côté, corps aligné des épaules aux genoux, hanches hautes. Tiens, puis change de côté.', 'gainage lateral facile'],
  ['Planche latérale avec élévation de hanche', 'core', MAT, 2, 'Obliques, fessiers', 'En planche latérale, descends la hanche vers le sol sans la poser, puis remonte-la plus haut que l’alignement. Toutes les répétitions d’un côté, puis l’autre.', 'gainage lateral dynamique hip dips'],
  ['Planche latérale avec rotation', 'core', MAT, 3, 'Obliques, épaules', 'En planche latérale, bras du dessus vers le plafond. Passe la main sous le buste en tournant les épaules, puis rouvre. Hanches immobiles.', 'gainage lateral thread the needle'],
  ['Planche latérale jambe levée', 'core', MAT, 3, 'Obliques, moyen fessier', 'En planche latérale, lève la jambe du dessus tendue et tiens, hanches hautes. Puis change de côté.', 'gainage lateral star'],
  // ---------- Au sol, sur le dos ----------
  ['Hollow (position creuse)', 'core', MAT, 2, 'Abdominaux (grand droit, transverse)', 'Sur le dos, bras tendus derrière la tête et jambes tendues, décolle épaules et pieds du sol pour former une banane. Tiens. Version facile : genoux pliés, bras le long du corps.', 'hollow hold gainage creux'],
  ['Hollow rocks', 'core', MAT, 3, 'Abdominaux', 'En position creuse, balance-toi d’avant en arrière comme une barque, sans changer la forme du corps.', 'hollow bascule balancier'],
  ['Relevés de jambes allongé', 'core', MAT, 2, 'Abdominaux (bas du ventre), fléchisseurs de hanche', 'Sur le dos, mains sous les fesses, monte les jambes tendues jusqu’à la verticale, puis redescends lentement sans toucher le sol.', 'leg raises abdos'],
  ['Crunch inversé', 'core', MAT, 1, 'Abdominaux (bas du ventre)', 'Sur le dos, genoux pliés au-dessus des hanches. Enroule le bassin pour amener les genoux vers la poitrine, puis redescends lentement.', 'reverse crunch abdos'],
  ['Crunch bicyclette', 'core', MAT, 2, 'Abdominaux, obliques', 'Sur le dos, mains derrière la tête. Amène un coude vers le genou opposé en tendant l’autre jambe, puis alterne en pédalant lentement.', 'bicycle crunch abdos obliques'],
  ['Battements de jambes', 'core', MAT, 2, 'Abdominaux (bas du ventre)', 'Sur le dos, jambes tendues à quelques centimètres du sol, fais de petits battements de haut en bas, rapides et réguliers.', 'flutter kicks ciseaux abdos'],
  ['Ciseaux', 'core', MAT, 2, 'Abdominaux, adducteurs', 'Sur le dos, jambes tendues levées, croise-les et décroise-les à l’horizontale, l’une au-dessus de l’autre.', 'scissors abdos'],
  ['Russian twist', 'core', MAT, 2, 'Obliques, abdominaux', 'Assis, buste incliné en arrière, pieds au sol ou levés. Tourne les épaules d’un côté puis de l’autre, mains jointes devant toi.', 'rotation obliques abdos'],
  ['V-ups', 'core', MAT, 3, 'Abdominaux', 'Sur le dos, bras et jambes tendus. Monte en même temps le buste et les jambes pour toucher tes pieds, puis redescends en contrôlant.', 'abdos jackknife'],
  ['Toucher de talons', 'core', MAT, 1, 'Obliques', 'Sur le dos, genoux pliés, épaules légèrement décollées. Va toucher un talon puis l’autre en penchant le buste sur le côté.', 'heel taps abdos obliques'],
  // ---------- À quatre pattes, sur le ventre ----------
  ['Superman', 'core', MAT, 1, 'Lombaires, fessiers, haut du dos', 'Allongé sur le ventre, bras tendus devant toi. Décolle en même temps bras et jambes de quelques centimètres, tiens deux secondes, repose.', 'dos lombaires gainage dorsal'],
  ['Superman alterné', 'core', MAT, 1, 'Lombaires, fessiers', 'Allongé sur le ventre, décolle un bras et la jambe opposée, repose et alterne.', 'dos lombaires gainage dorsal'],
  ['Kickback à quatre pattes', 'legs', MAT, 1, 'Fessiers', 'À quatre pattes, pousse un talon vers le plafond, genou plié à 90°, puis redescends. Toutes les répétitions d’un côté, puis l’autre.', 'donkey kick fessiers'],
  ['Relevés de jambe sur le côté', 'legs', MAT, 1, 'Moyen fessier, extérieur de la cuisse', 'Allongé sur le côté, jambes tendues l’une sur l’autre. Monte la jambe du dessus d’une vingtaine de centimètres, puis redescends lentement.', 'abduction allonge fessiers side leg raise'],
  // ---------- Dynamique ----------
  ['Mountain climbers croisés', 'core', BW, 2, 'Obliques, épaules, cardio', 'En position de pompe, ramène chaque genou vers le coude opposé, l’un après l’autre, rapidement.', 'cross body climbers gainage'],
  ['Marche de l’ours', 'full', BW, 2, 'Épaules, abdominaux, cuisses', 'À quatre pattes, genoux décollés, avance main droite et pied gauche ensemble, puis l’inverse. Quelques pas en avant, puis en arrière.', 'bear crawl'],
  ['Chenille', 'full', BW, 1, 'Ischio-jambiers, épaules, abdominaux', 'Debout, pose les mains au sol devant les pieds, avance-les jusqu’à la planche, puis ramène les pieds vers les mains à petits pas.', 'inchworm marche'],
  ['Squat thrust', 'full', BW, 2, 'Corps entier, cardio', 'Accroupi, mains au sol, saute les pieds en arrière jusqu’à la planche, puis ramène-les sous toi. Comme un burpee sans le saut.', 'burpee sans saut'],
  ['Montées de genoux', 'cardio', BW, 1, 'Cardio, fléchisseurs de hanche', 'Sur place, monte les genoux à hauteur des hanches l’un après l’autre, rapidement. Version douce : en marchant.', 'high knees skipping'],
  ['Talons-fesses', 'cardio', BW, 1, 'Cardio, ischio-jambiers', 'Sur place, ramène les talons vers les fesses l’un après l’autre, rapidement.', 'butt kicks'],
  ['Sauts de patineur', 'cardio', BW, 2, 'Fessiers, cuisses, cardio', 'Saute latéralement d’un pied sur l’autre, la jambe arrière croisée derrière toi, comme un patineur de vitesse.', 'skater jumps'],
  // ---------- Pompes ----------
  ['Pompes sur les genoux', 'push', MAT, 1, 'Pectoraux, triceps, épaules', 'Comme une pompe, mais genoux au sol : corps aligné des épaules aux genoux. Descends la poitrine près du sol, remonte en poussant.', 'pompes faciles push-ups'],
  ['Pompes contre un mur', 'push', BW, 1, 'Pectoraux, triceps, épaules', 'Debout face à un mur, mains à plat à hauteur d’épaules. Approche la poitrine du mur en pliant les bras, puis repousse.', 'pompes faciles debout'],
  ['Pompes inclinées', 'push', ['bench', 'bodyweight'], 1, 'Pectoraux (bas), triceps', 'Mains sur un banc ou une marche, corps aligné. Plus l’appui est haut, plus c’est facile.', 'pompes mains surelevees incline push-ups'],
  ['Pompes déclinées', 'push', ['bench', 'bodyweight'], 3, 'Pectoraux (haut), épaules, triceps', 'Pieds sur un banc, mains au sol. Descends la poitrine vers le sol, remonte en poussant.', 'pompes pieds sureleves decline push-ups'],
  ['Pompes diamant', 'push', BW, 3, 'Triceps, pectoraux', 'Mains rapprochées sous la poitrine, pouces et index qui forment un losange. Descends en gardant les coudes près du corps.', 'pompes serrees triceps diamond push-ups'],
  ['Pompes larges', 'push', BW, 2, 'Pectoraux, épaules', 'Mains nettement plus écartées que les épaules. Descends la poitrine près du sol, remonte en poussant.', 'wide push-ups'],
  ['Pompes pike', 'push', BW, 2, 'Épaules, triceps', 'Bassin haut, corps en V à l’envers. Plie les bras pour approcher le sommet de la tête du sol, puis repousse.', 'pompes epaules pike push-ups'],
  // ---------- Jambes ----------
  ['Chaise', 'legs', BW, 1, 'Quadriceps, fessiers', 'Dos contre un mur, descends jusqu’aux cuisses parallèles au sol, genoux au-dessus des chevilles. Tiens.', 'wall sit squat isometrique gainage jambes'],
  ['Squat sauté', 'legs', BW, 2, 'Quadriceps, fessiers, mollets', 'Descends en squat, puis saute le plus haut possible. Réceptionne-toi en douceur et enchaîne.', 'jump squat pliometrie'],
  ['Squat sumo', 'legs', BW, 1, 'Adducteurs, fessiers, quadriceps', 'Pieds bien plus larges que les épaules, pointes ouvertes. Descends en gardant le buste droit, puis remonte.', 'squat ecarte'],
  ['Fentes marchées', 'legs', BW, 2, 'Quadriceps, fessiers', 'Enchaîne les fentes avant en avançant : le pied arrière vient devant à chaque pas.', 'walking lunges'],
  ['Fentes latérales', 'legs', BW, 2, 'Adducteurs, fessiers, quadriceps', 'Grand pas sur le côté, descends sur cette jambe en poussant les fesses en arrière, l’autre jambe reste tendue. Reviens au centre.', 'side lunges'],
  ['Fentes croisées', 'legs', BW, 2, 'Moyen fessier, quadriceps', 'Recule une jambe en diagonale derrière l’autre, comme une révérence, et descends. Reviens et alterne.', 'curtsy lunges reverence'],
  ['Fentes sautées', 'legs', BW, 3, 'Quadriceps, fessiers, cardio', 'En fente, saute et change de jambe en l’air pour retomber en fente de l’autre côté.', 'jump lunges pliometrie'],
  ['Pont fessier une jambe', 'legs', MAT, 2, 'Fessiers, ischio-jambiers', 'Allongé sur le dos, un pied au sol, l’autre jambe tendue en l’air. Monte le bassin en poussant dans le talon au sol, redescends. Puis l’autre côté.', 'single leg glute bridge'],
  ['Montées de mollets une jambe', 'legs', BW, 2, 'Mollets', 'Sur un pied, sur une marche ou au sol, monte sur la pointe, marque une pause, redescends lentement. Puis l’autre côté.', 'calf raises unilateral'],
  ['Squat pistol assisté', 'legs', BW, 3, 'Quadriceps, fessiers, équilibre', 'Sur une jambe, l’autre tendue devant, descends en tenant un poteau ou le cadre d’une porte, puis remonte.', 'pistol squat une jambe'],
];

const toCatalog = ([name, muscle, equipment, level, muscles, instructions, also]: Entry): CatalogExercise => ({
  key: starterKey(name), name, muscle, equipment, instructions, level, muscles, ...(also ? { also } : {}),
});

export const BODYWEIGHT_EXERCISES: CatalogExercise[] = BODYWEIGHT.map(toCatalog);

/** Niveau et muscles des exercices de départ (D-096), qui n’avaient que leur groupe. */
const STARTER_DETAILS: Readonly<Record<string, [ExerciseLevel, string, string?]>> = {
  squat: [1, 'Quadriceps, fessiers'],
  'squat-goblet': [1, 'Quadriceps, fessiers'],
  'fentes-avant': [2, 'Quadriceps, fessiers'],
  'fentes-arriere': [1, 'Quadriceps, fessiers'],
  'fente-bulgare': [2, 'Quadriceps, fessiers', 'split squat'],
  'pont-fessier': [1, 'Fessiers, ischio-jambiers', 'glute bridge'],
  'hip-thrust': [2, 'Fessiers'],
  'souleve-de-terre-jambes-tendues': [2, 'Ischio-jambiers, fessiers, lombaires', 'romanian deadlift'],
  'montees-de-mollets': [1, 'Mollets', 'calf raises'],
  'step-up-sur-banc': [1, 'Quadriceps, fessiers'],
  pompes: [2, 'Pectoraux, triceps, épaules', 'push-ups'],
  'developpe-couche-halteres': [1, 'Pectoraux, triceps'],
  'developpe-militaire': [2, 'Épaules, triceps'],
  'dips-sur-banc': [1, 'Triceps, épaules', 'bench dips'],
  'elevations-laterales': [1, 'Épaules (deltoïde moyen)'],
  tractions: [3, 'Grand dorsal, biceps', 'pull-ups'],
  'rowing-haltere-un-bras': [1, 'Dos, biceps'],
  'rowing-elastique': [1, 'Dos, arrière des épaules'],
  'tirage-face-pull': [1, 'Arrière des épaules, haut du dos'],
  'curl-biceps': [1, 'Biceps'],
  planche: [1, 'Abdominaux, épaules', 'gainage plank'],
  'planche-laterale': [2, 'Obliques, fessiers', 'gainage lateral side plank'],
  'dead-bug': [1, 'Abdominaux (transverse)', 'gainage'],
  'bird-dog': [1, 'Lombaires, fessiers, abdominaux', 'gainage'],
  'mountain-climbers': [2, 'Abdominaux, épaules, cardio', 'gainage'],
  crunch: [1, 'Abdominaux (grand droit)', 'abdos'],
  'kettlebell-swing': [2, 'Fessiers, ischio-jambiers, cardio'],
  burpees: [2, 'Corps entier, cardio'],
  thruster: [2, 'Cuisses, fessiers, épaules'],
  'corde-a-sauter': [1, 'Cardio, mollets'],
  'jumping-jacks': [1, 'Cardio'],
  'mobilite-des-hanches-90-90': [1, 'Hanches'],
  'etirement-des-flechisseurs-de-hanche': [1, 'Fléchisseurs de hanche, psoas'],
  'chat-vache': [1, 'Colonne, dos'],
};

export const STARTER_CATALOG: CatalogExercise[] = STARTER_EXERCISES.map(([name, muscle, equipment, instructions]) => {
  const key = starterKey(name);
  const [level, muscles, also] = STARTER_DETAILS[key] ?? [1, ''];
  return { key, name, muscle, equipment, instructions, level, muscles, ...(also ? { also } : {}) };
});

/** Tout le catalogue hors machines : départ, puis gainage et poids du corps. */
export const CATALOG_EXERCISES: CatalogExercise[] = [...STARTER_CATALOG, ...BODYWEIGHT_EXERCISES];
const CATALOG_BY_KEY: ReadonlyMap<string, CatalogExercise> = new Map(CATALOG_EXERCISES.map((e) => [e.key, e]));
export const catalogExercise = (key: string | null | undefined): CatalogExercise | null => (key ? CATALOG_BY_KEY.get(key) ?? null : null);

// ---------- Conseils de position (D-209) ----------

/**
 * Deux ou trois repères par exercice, par clé (`starter_key`). Ils complètent les consignes et les trois consignes des
 * machines sans les répéter : placement du corps, appuis, regard, respiration.
 */
export const POSITION_TIPS: Readonly<Record<string, readonly string[]>> = {
  // Exercices de départ
  squat: ['Poids sur tout le pied, talons au sol', 'Poitrine haute, regard devant', 'Expire en remontant'],
  'squat-goblet': ['Pieds largeur d’épaules, pointes légèrement ouvertes', 'Genoux dans l’axe des pieds', 'Expire en remontant'],
  'fentes-avant': ['Buste droit, ventre serré', 'Pieds écartés largeur de hanches, comme sur des rails', 'Expire en remontant'],
  'fentes-arriere': ['Poids sur le talon avant', 'Genou avant dans l’axe du pied', 'Expire en remontant'],
  'fente-bulgare': ['Pied avant assez loin du banc', 'Genou avant dans l’axe du pied', 'Expire en remontant'],
  'pont-fessier': ['Talons proches des fesses', 'Côtes basses, sans cambrer en haut', 'Expire en montant'],
  'hip-thrust': ['Tibias verticaux en haut', 'Genoux dans l’axe des pieds', 'Expire en montant'],
  'souleve-de-terre-jambes-tendues': ['Charge collée aux jambes', 'Nuque dans l’alignement du dos', 'Expire en remontant'],
  'montees-de-mollets': ['Corps droit, ventre serré', 'Pousse par la base du gros orteil', 'Une main au mur pour l’équilibre'],
  'step-up-sur-banc': ['Pied entier posé sur le banc', 'Genou dans l’axe du pied', 'Buste droit, légèrement en avant'],
  pompes: ['Coudes à 45° du corps', 'Fessiers serrés, bassin aligné', 'Expire en poussant'],
  'developpe-couche-halteres': ['Omoplates serrées contre le banc', 'Poignets au-dessus des coudes', 'Expire en poussant'],
  'developpe-militaire': ['Fessiers serrés, côtes basses', 'Poignets au-dessus des coudes', 'Expire en poussant'],
  'dips-sur-banc': ['Dos près du banc', 'Épaules basses, loin des oreilles', 'Expire en poussant'],
  'elevations-laterales': ['Épaules basses, loin des oreilles', 'Les coudes mènent le mouvement', 'Expire en montant'],
  tractions: ['Ventre serré, jambes immobiles', 'Épaules basses avant de tirer', 'Expire en montant'],
  'rowing-haltere-un-bras': ['Nuque dans l’alignement du dos', 'Épaule basse en tirant', 'Expire en tirant'],
  'rowing-elastique': ['Dos droit, assis ou debout', 'Épaules basses', 'Expire en tirant'],
  'tirage-face-pull': ['Pieds largeur de hanches, ventre serré', 'Épaules basses', 'Expire en tirant'],
  'curl-biceps': ['Poignets droits', 'Épaules basses et immobiles', 'Expire en montant'],
  planche: ['Coudes sous les épaules', 'Regard vers le sol, nuque longue', 'Pousse le sol avec les avant-bras'],
  'planche-laterale': ['Coude sous l’épaule', 'Pieds empilés ou décalés', 'Tête dans l’alignement du corps'],
  'dead-bug': ['Côtes basses, ventre rentré', 'Expire en allongeant bras et jambe', 'Mouvement lent, sans à-coups'],
  'bird-dog': ['Mains sous les épaules, genoux sous les hanches', 'Regard vers le sol, nuque longue', 'Expire en allongeant'],
  'mountain-climbers': ['Mains sous les épaules', 'Fessiers bas, dos plat', 'Respire régulièrement'],
  crunch: ['Bas du dos posé au sol', 'Menton loin de la poitrine', 'Mains légères derrière la tête'],
  'kettlebell-swing': ['Dos plat, regard devant', 'Bras relâchés, la kettlebell flotte', 'Expire au coup de hanches'],
  burpees: ['Mains sous les épaules en planche', 'Ventre serré en planche', 'Réception souple, genoux fléchis'],
  thruster: ['Coudes devant au départ', 'Talons au sol pendant le squat', 'Expire en poussant'],
  'corde-a-sauter': ['Coudes près du corps', 'Genoux souples', 'Regard droit devant'],
  'jumping-jacks': ['Réception sur l’avant des pieds', 'Genoux souples', 'Ventre légèrement serré'],
  'mobilite-des-hanches-90-90': ['Mains au sol derrière toi si besoin', 'Respire lentement', 'Va seulement jusqu’où c’est confortable'],
  'etirement-des-flechisseurs-de-hanche': ['Genou au sol sur un coussin', 'Buste droit, côtes basses', 'Respire lentement'],
  'chat-vache': ['Mains sous les épaules, genoux sous les hanches', 'Bouge vertèbre par vertèbre', 'Le regard suit le mouvement'],

  // Gainage et poids du corps
  'planche-bras-tendus': ['Mains sous les épaules', 'Fessiers serrés', 'Regard vers le sol, nuque longue'],
  'planche-genoux-au-sol': ['Coudes sous les épaules', 'Ventre serré, bassin aligné', 'Respire calmement'],
  'planche-avec-touches-d-epaules': ['Pieds plus écartés pour plus de stabilité', 'Bassin immobile', 'Ventre serré'],
  'planche-haute-basse': ['Pieds écartés largeur de hanches', 'Bassin immobile', 'Mains sous les épaules'],
  'planche-avec-levee-de-jambe': ['Coudes sous les épaules', 'Bassin immobile, sans tourner', 'Fessier serré côté jambe levée'],
  'planche-jacks': ['Mains sous les épaules', 'Bassin bas et stable', 'Réception légère sur l’avant des pieds'],
  'planche-inversee': ['Mains sous les épaules', 'Fessiers serrés', 'Regard vers le plafond, nuque longue'],
  'planche-de-l-ours': ['Mains sous les épaules, genoux sous les hanches', 'Dos plat, ventre serré', 'Respire calmement'],
  'planche-laterale-genou-au-sol': ['Coude sous l’épaule', 'Hanches poussées vers l’avant', 'Tête dans l’alignement du corps'],
  'planche-laterale-avec-elevation-de-hanche': ['Coude sous l’épaule', 'Corps de profil, sans basculer', 'Expire en montant la hanche'],
  'planche-laterale-avec-rotation': ['Coude sous l’épaule', 'Pieds décalés pour l’équilibre', 'Le regard suit la main'],
  'planche-laterale-jambe-levee': ['Coude sous l’épaule', 'Pied levé dans l’alignement du corps', 'Respire calmement'],
  'hollow-position-creuse': ['Bas du dos plaqué au sol', 'Regard vers les pieds', 'Respire calmement, sans bloquer'],
  'hollow-rocks': ['Bas du dos arrondi, jamais creusé', 'Bras près des oreilles', 'Respire calmement'],
  'releves-de-jambes-allonge': ['Bas du dos plaqué au sol', 'Pointes de pieds tendues', 'Expire en montant'],
  'crunch-inverse': ['Bras à plat au sol', 'Bas du dos qui s’enroule, pas d’élan', 'Expire en enroulant'],
  'crunch-bicyclette': ['Bas du dos plaqué au sol', 'Coudes ouverts, nuque relâchée', 'Expire à chaque rotation'],
  'battements-de-jambes': ['Bas du dos plaqué au sol', 'Mains sous les fesses si besoin', 'Respire régulièrement'],
  ciseaux: ['Bas du dos plaqué au sol', 'Jambes tendues, pointes tendues', 'Respire régulièrement'],
  'russian-twist': ['Dos droit, sans t’arrondir', 'Les épaules tournent, pas seulement les bras', 'Expire à chaque rotation'],
  'v-ups': ['Mouvement contrôlé, sans élan', 'Bas du dos posé au départ', 'Expire en montant'],
  'toucher-de-talons': ['Bas du dos posé au sol', 'Menton loin de la poitrine', 'Expire à chaque touche'],
  superman: ['Regard vers le sol, nuque longue', 'Fessiers serrés', 'Expire en montant'],
  'superman-alterne': ['Regard vers le sol, nuque longue', 'Bassin posé au sol', 'Expire en montant'],
  'kickback-a-quatre-pattes': ['Mains sous les épaules, genoux sous les hanches', 'Dos plat, sans cambrer', 'Expire en poussant'],
  'releves-de-jambe-sur-le-cote': ['Corps aligné, hanches empilées', 'Pointe de pied vers l’avant', 'Expire en montant'],
  'mountain-climbers-croises': ['Mains sous les épaules', 'Fessiers bas, dos plat', 'Respire régulièrement'],
  'marche-de-l-ours': ['Dos plat, comme un plateau', 'Genoux près du sol', 'Regard au sol devant les mains'],
  chenille: ['Jambes presque tendues', 'Ventre serré en planche', 'Respire régulièrement'],
  'squat-thrust': ['Mains sous les épaules', 'Ventre serré en planche', 'Réception souple'],
  'montees-de-genoux': ['Buste droit', 'Sur l’avant des pieds', 'Bras qui accompagnent'],
  'talons-fesses': ['Buste droit', 'Sur l’avant des pieds', 'Genoux vers le sol'],
  'sauts-de-patineur': ['Réception souple, genou fléchi', 'Genou dans l’axe du pied', 'Buste légèrement penché'],
  'pompes-sur-les-genoux': ['Mains un peu plus larges que les épaules', 'Coudes à 45° du corps', 'Expire en poussant'],
  'pompes-contre-un-mur': ['Pieds assez loin du mur', 'Corps gainé, aligné', 'Expire en poussant'],
  'pompes-inclinees': ['Mains un peu plus larges que les épaules', 'Fessiers serrés, corps aligné', 'Expire en poussant'],
  'pompes-declinees': ['Mains sous les épaules', 'Ventre serré, sans cambrer', 'Expire en poussant'],
  'pompes-diamant': ['Coudes qui frôlent les côtes', 'Corps aligné, fessiers serrés', 'Expire en poussant'],
  'pompes-larges': ['Coudes au-dessus des poignets', 'Fessiers serrés, corps aligné', 'Expire en poussant'],
  'pompes-pike': ['Mains largeur d’épaules', 'Regard vers les pieds', 'Expire en poussant'],
  chaise: ['Bas du dos plaqué au mur', 'Pieds largeur de hanches', 'Respire calmement'],
  'squat-saute': ['Genoux dans l’axe des pieds', 'Réception sur l’avant des pieds, puis talons', 'Expire en sautant'],
  'squat-sumo': ['Genoux ouverts vers les pointes', 'Talons au sol', 'Expire en remontant'],
  'fentes-marchees': ['Buste droit, regard devant', 'Genou avant dans l’axe du pied', 'Expire en poussant'],
  'fentes-laterales': ['Pied de la jambe tendue à plat', 'Genou fléchi dans l’axe du pied', 'Expire en revenant'],
  'fentes-croisees': ['Buste droit', 'Genou avant dans l’axe du pied', 'Expire en remontant'],
  'fentes-sautees': ['Réception souple, genoux fléchis', 'Buste droit', 'Genou avant dans l’axe du pied'],
  'pont-fessier-une-jambe': ['Bassin horizontal, sans pencher', 'Talon au sol proche des fesses', 'Expire en montant'],
  'montees-de-mollets-une-jambe': ['Une main au mur pour l’équilibre', 'Genou tendu, sans verrouiller', 'Expire en montant'],
  'squat-pistol-assiste': ['Talon d’appui au sol', 'Genou dans l’axe du pied', 'Expire en remontant'],

  // Machines (D-179) : en plus des réglages et des trois consignes
  'presse-a-cuisses': ['Tête et épaules posées sur le dossier', 'Mains sur les poignées, pas sur les genoux', 'Expire en poussant'],
  'presse-pieds-hauts': ['Bas du dos plaqué au dossier', 'Genoux jamais verrouillés en haut', 'Expire en poussant'],
  'presse-une-jambe': ['Bassin plaqué au siège', 'Mains sur les poignées', 'Expire en poussant'],
  'mollets-presse': ['Dos et tête plaqués au dossier', 'Pousse par la base du gros orteil', 'Expire en montant'],
  'leg-extension': ['Dos plaqué au dossier', 'Pointes de pieds vers le plafond', 'Expire en tendant les jambes'],
  'leg-extension-une-jambe': ['Dos plaqué au dossier, bassin fixe', 'Mains serrées sur les poignées', 'Expire en tendant la jambe'],
  'leg-curl-assis': ['Mains sur les poignées, épaules basses', 'Pieds relâchés, orteils vers toi', 'Expire en ramenant les talons'],
  'leg-curl-allonge-ex': ['Menton posé, nuque longue', 'Mains serrées sur les poignées', 'Expire en pliant les jambes'],
  'abduction-machine': ['Bassin au fond du siège', 'Buste immobile, sans pencher en avant', 'Expire en écartant'],
  'adduction-machine': ['Bassin au fond du siège', 'Mains légères sur les poignées', 'Expire en serrant'],
  'fessier-machine': ['Hanche bien calée contre l’appui', 'Regard vers le sol, nuque longue', 'Expire en poussant'],
  'mollets-machine-ex': ['Épaules bien sous les épaulières', 'Buste droit, ventre serré', 'Expire en montant'],
  'developpe-machine': ['Pieds à plat au sol', 'Poignets droits, dans l’axe des avant-bras', 'Tête posée contre le dossier'],
  'developpe-machine-un-bras': ['Dos plaqué au dossier', 'Poignet droit, dans l’axe de l’avant-bras', 'Expire en poussant'],
  'developpe-incline-machine': ['Pieds à plat au sol', 'Omoplates serrées', 'Expire en poussant'],
  butterfly: ['Dos plaqué au dossier', 'Poitrine sortie, épaules basses', 'Expire en fermant'],
  'oiseau-machine': ['Épaules basses, loin des oreilles', 'Pieds au sol, buste immobile', 'Expire en ouvrant'],
  'developpe-epaules-machine': ['Pieds à plat au sol', 'Poignets au-dessus des coudes', 'Expire en poussant'],
  'elevations-laterales-machine-ex': ['Épaules basses, loin des oreilles', 'Les coudes mènent, pas les mains', 'Expire en montant'],
  'tirage-vertical': ['Épaules basses avant de tirer', 'Regard sur la barre, nuque longue', 'Expire en tirant'],
  'tirage-vertical-serre': ['Poitrine haute, buste légèrement en arrière', 'Cuisses calées sous les boudins', 'Expire en tirant'],
  'tirage-vertical-supination': ['Épaules basses, loin des oreilles', 'Cuisses calées sous les boudins', 'Expire en tirant'],
  'rowing-assis': ['Pieds à plat, bien calés', 'Épaules basses en tirant', 'Expire en tirant'],
  'rowing-assis-large': ['Poitrine contre l’appui', 'Épaules basses, loin des oreilles', 'Expire en tirant'],
  'curl-machine': ['Assis droit, poitrine contre le pupitre', 'Poignets droits, sans les casser', 'Expire en montant'],
  'triceps-machine-ex': ['Coudes serrés le long du corps', 'Buste droit, sans pencher en avant', 'Expire en poussant'],
  'crunch-machine': ['Bassin calé au fond du siège', 'Nuque relâchée, menton légèrement rentré', 'Tire avec le ventre, pas avec les bras'],
  'extension-lombaires-machine': ['Bassin calé au fond du siège', 'Regard droit devant, nuque longue', 'Expire en poussant'],
  'extension-lombaires-banc': ['Mains croisées sur la poitrine', 'Nuque dans l’alignement du dos', 'Expire en remontant'],
  'traction-assistee': ['Épaules basses avant de tirer', 'Ventre serré, sans balancer', 'Expire en montant'],
  'dips-assistes': ['Épaules basses, loin des oreilles', 'Coudes vers l’arrière, pas sur les côtés', 'Expire en poussant'],
  'hack-squat-ex': ['Bas du dos plaqué au dossier', 'Talons au sol tout le long', 'Expire en poussant'],
  'ecarte-poulies-haut-bas': ['Ventre serré, sans cambrer', 'Épaules basses', 'Expire en fermant'],
  'ecarte-poulies-bas-haut': ['Pieds largeur de hanches, ventre serré', 'Poitrine sortie, épaules basses', 'Expire en montant'],
  'extension-triceps-corde': ['Près de la poulie, buste légèrement penché', 'Épaules basses', 'Expire en poussant'],
  'extension-triceps-nuque': ['Un pied devant, ventre serré', 'Côtes basses, sans cambrer', 'Expire en tendant les bras'],
  'curl-poulie-basse': ['Debout droit, genoux souples', 'Poignets droits', 'Expire en montant'],
  'elevation-laterale-poulie': ['Épaule basse, loin de l’oreille', 'Main libre sur la colonne', 'Expire en montant'],
  'face-pull': ['Pieds largeur de hanches, ventre serré', 'Pouces vers l’arrière en fin de tirage', 'Expire en tirant'],
  'tirage-bras-tendus': ['Ventre serré, sans cambrer', 'Épaules basses', 'Expire en descendant'],
  'rowing-poulie-un-bras': ['Main libre sur la hanche ou la cuisse', 'Dos droit, ventre serré', 'Expire en tirant'],
  bucheron: ['Pieds largeur d’épaules, genoux souples', 'Ventre serré, les bras suivent le buste', 'Expire en descendant'],
  pallof: ['Genoux souples', 'Épaules basses', 'Respire normalement pendant le maintien'],
  'kickback-fessier-poulie': ['Jambe d’appui légèrement fléchie', 'Ventre serré', 'Expire en poussant'],
  'abduction-poulie': ['Jambe d’appui légèrement fléchie', 'Pointe de pied vers l’avant', 'Expire en écartant'],
  'crunch-poulie': ['Fesses au-dessus des genoux', 'Coudes vers les cuisses', 'Regard vers les genoux'],
  'pull-through': ['Bras tendus, la corde suit le mouvement', 'Regard au sol devant toi, nuque longue', 'Expire en remontant'],
  'oiseau-poulies': ['Pieds largeur de hanches, genoux souples', 'Épaules basses, loin des oreilles', 'Expire en ouvrant'],
  'squat-smith': ['Regard droit devant', 'Ventre serré avant de descendre', 'Expire en remontant'],
  'fente-smith': ['Ventre serré', 'Genou avant au-dessus de la cheville', 'Expire en remontant'],
  'developpe-couche-smith': ['Fesses et tête posées sur le banc', 'Poignets au-dessus des coudes', 'Expire en poussant'],
  'developpe-incline-smith': ['Pieds à plat au sol', 'Poignets au-dessus des coudes', 'Expire en poussant'],
  'developpe-militaire-smith': ['Ventre serré, sans cambrer', 'Pieds à plat au sol', 'Expire en poussant'],
  'rowing-smith': ['Genoux légèrement fléchis', 'Nuque dans l’alignement du dos', 'Expire en tirant'],
  'hip-thrust-smith': ['Bord du banc sous les omoplates', 'Genoux dans l’axe des pieds', 'Expire en montant'],
  'souleve-roumain-smith': ['Épaules basses, barre près du corps', 'Nuque dans l’alignement du dos', 'Expire en remontant'],
  'mollets-smith': ['Buste droit, ventre serré', 'Pousse par la base du gros orteil', 'Expire en montant'],
  'rowing-inverse-smith': ['Talons au sol, fessiers serrés', 'Épaules basses', 'Expire en tirant'],
  'pompes-inclinees-smith': ['Mains un peu plus larges que les épaules', 'Coudes à 45° du corps', 'Expire en poussant'],
  'marche-inclinee': ['Épaules relâchées, bras qui balancent', 'Ventre légèrement serré', 'Regard droit devant'],
  'course-tapis': ['Épaules relâchées', 'Pied qui se pose sous le bassin', 'Bras pliés à 90°'],
  'velo-droit-ex': ['Dos droit, sans t’affaisser', 'Genoux dans l’axe des pédales', 'Épaules relâchées'],
  'velo-allonge-ex': ['Mains sur les poignées latérales', 'Genoux dans l’axe des pédales', 'Épaules relâchées'],
  'rameur-ex': ['Dos droit, sans t’arrondir', 'Poignée tirée sous les côtes', 'Épaules basses en fin de tirage'],
  'velo-elliptique-ex': ['Genoux souples, jamais verrouillés', 'Regard droit devant', 'Ventre légèrement serré'],
  'escalier-ex': ['Ne te penche pas sur les rampes', 'Genoux dans l’axe des pieds', 'Épaules relâchées'],
  'velo-air-ex': ['Dos droit, ventre serré', 'Genoux dans l’axe des pédales', 'Épaules relâchées'],
  'skierg-ex': ['Genoux souples', 'Ventre serré en tirant', 'Expire en tirant'],
};

/** Conseils de position de CoachOS pour un exercice du catalogue, ou aucun. */
export function defaultTips(key: string | null | undefined): string[] {
  return key ? [...(POSITION_TIPS[key] ?? [])] : [];
}

/** Conseils montrés à l’élève : ceux du coach, sinon ceux de CoachOS ; aucun si le coach les a effacés. */
export function shownTips(e: { starterKey?: string | null; tips?: string | null }): string[] {
  if (e.tips === '') return [];
  if (e.tips) return splitTips(e.tips);
  return defaultTips(e.starterKey);
}

/**
 * Valeur à enregistrer pour ce que le coach a écrit. `undefined` : on n’y touche pas. Le texte de CoachOS tel quel
 * (ou null) redevient null, pour suivre ses améliorations ; un champ vidé devient '' s’il y avait des conseils de CoachOS.
 */
export function storedTips(written: string | null | undefined, key: string | null | undefined): string | null | undefined {
  if (written === undefined) return undefined;
  if (written === null) return null;
  const clean = splitTips(written).join('\n');
  const base = defaultTips(key).join('\n');
  if (clean === base) return null;
  if (!clean) return base ? '' : null;
  return clean;
}

/** Toutes les clés qui ont des conseils : départ, poids du corps et machines. */
export function tipsCoverage(): { key: string; count: number }[] {
  return [...CATALOG_EXERCISES.map((e) => e.key), ...MACHINE_EXERCISES.map((e) => e.key)].map((key) => ({ key, count: POSITION_TIPS[key]?.length ?? 0 }));
}
