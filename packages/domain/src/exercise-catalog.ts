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

/**
 * Refonte de la bibliothèque (D-281) · Charges libres : les bases de la salle qui manquaient au catalogue (barre,
 * haltères, kettlebell), et quelques exercices de prévention utiles aux coureurs (nordic, Copenhague, tibial).
 */
const FREE: Entry[] = [
  // ---------- Jambes ----------
  ['Squat barre', 'legs', ['barbell'], 2, 'Quadriceps, fessiers, adducteurs', 'Barre posée sur le haut du dos, pas sur la nuque. Descends en poussant les fesses en arrière et les genoux vers l’avant, au moins jusqu’aux cuisses parallèles, puis remonte en poussant le sol.', 'back squat barre arriere'],
  ['Squat avant barre', 'legs', ['barbell'], 3, 'Quadriceps, fessiers, haut du dos', 'Barre posée sur l’avant des épaules, coudes hauts devant toi. Descends buste droit, puis remonte en gardant les coudes hauts.', 'front squat'],
  ['Soulevé de terre', 'legs', ['barbell'], 2, 'Fessiers, ischio-jambiers, dos', 'Barre au-dessus du milieu des pieds. Attrape-la bras tendus, dos plat, puis pousse le sol avec les jambes jusqu’à te tenir droit. Redescends la barre le long des jambes.', 'deadlift souleve de terre classique'],
  ['Soulevé de terre une jambe', 'legs', ['dumbbells', 'kettlebell'], 2, 'Fessiers, ischio-jambiers, équilibre', 'Debout sur une jambe, charge dans la main opposée. Bascule le buste vers l’avant en tendant l’autre jambe derrière toi, puis remonte. Toutes les répétitions d’un côté, puis l’autre.', 'single leg deadlift rdl unilateral'],
  ['Good morning', 'legs', ['barbell'], 2, 'Ischio-jambiers, fessiers, lombaires', 'Barre sur le haut du dos, genoux légèrement fléchis. Penche le buste vers l’avant en poussant les fesses en arrière, dos plat, puis remonte.', 'bonjour charniere hanche'],
  ['Fentes marchées haltères', 'legs', ['dumbbells'], 2, 'Quadriceps, fessiers', 'Un haltère dans chaque main, bras le long du corps. Avance en fentes, le pied arrière vient devant à chaque pas.', 'walking lunges halteres'],
  ['Nordic curl', 'legs', ['mat', 'bodyweight'], 3, 'Ischio-jambiers', 'À genoux, chevilles bloquées par un partenaire ou sous un meuble. Laisse-toi tomber vers l’avant le plus lentement possible, corps droit, rattrape-toi avec les mains, puis reviens.', 'nordic hamstring ischios prevention'],
  ['Planche Copenhague', 'legs', ['bench', 'mat'], 3, 'Adducteurs, obliques', 'En planche latérale sur l’avant-bras, la jambe du dessus posée sur un banc. Monte le bassin et tiens, la jambe du dessous en l’air. Version facile : genou sur le banc.', 'copenhagen adducteurs prevention'],
  ['Descente de marche', 'legs', ['bench', 'bodyweight'], 1, 'Quadriceps, fessiers', 'Debout sur une marche, sur une jambe. Descends lentement l’autre talon vers le sol, frôle-le, puis remonte. Toutes les répétitions d’un côté, puis l’autre.', 'step down excentrique genou'],
  ['Relevés de pointes de pieds', 'legs', ['bodyweight'], 1, 'Muscles du tibia (jambier antérieur)', 'Dos contre un mur, talons à une trentaine de centimètres. Relève les pointes de pieds le plus haut possible, puis redescends lentement.', 'tibialis raise tibial periostite'],
  // ---------- Poussée ----------
  ['Développé couché barre', 'push', ['barbell', 'bench'], 2, 'Pectoraux, triceps, épaules', 'Allongé, yeux sous la barre. Décroche-la bras tendus, descends-la jusqu’au bas de la poitrine, puis pousse-la vers le haut.', 'bench press developpe couche'],
  ['Développé incliné haltères', 'push', ['dumbbells', 'bench'], 1, 'Haut des pectoraux, épaules, triceps', 'Banc incliné à 30°. Pousse les haltères au-dessus du haut de la poitrine, puis redescends-les sur les côtés.', 'incline dumbbell press'],
  ['Écarté haltères', 'push', ['dumbbells', 'bench'], 1, 'Pectoraux', 'Allongé sur le banc, haltères au-dessus de la poitrine, coudes légèrement fléchis. Ouvre les bras en arc de cercle, puis referme comme pour enlacer un arbre.', 'dumbbell fly ecarte couche'],
  ['Développé Arnold', 'push', ['dumbbells', 'bench'], 2, 'Épaules, triceps', 'Assis, haltères devant le visage, paumes vers toi. Pousse-les au-dessus de la tête en tournant les paumes vers l’avant, puis reviens.', 'arnold press epaules'],
  ['Dips aux barres parallèles', 'push', ['bodyweight'], 3, 'Pectoraux (bas), triceps, épaules', 'En appui bras tendus sur les barres. Descends en pliant les coudes jusqu’à environ 90°, buste légèrement penché, puis remonte.', 'dips barres paralleles'],
  ['Extension triceps haltère au-dessus de la tête', 'push', ['dumbbells'], 1, 'Triceps', 'Assis ou debout, un haltère tenu à deux mains au-dessus de la tête. Descends-le derrière la nuque en pliant les coudes, puis tends les bras.', 'overhead triceps extension'],
  ['Barre au front', 'push', ['barbell', 'dumbbells', 'bench'], 2, 'Triceps', 'Allongé, charge au-dessus du front, bras tendus. Plie seulement les coudes pour descendre la charge vers le front, puis tends les bras.', 'skull crusher triceps couche'],
  // ---------- Tirage ----------
  ['Rowing barre', 'pull', ['barbell'], 2, 'Dos, arrière des épaules, biceps', 'Debout, buste penché à environ 45°, dos plat, barre bras tendus. Tire la barre vers le bas du ventre, puis redescends-la.', 'bent over row rowing buste penche'],
  ['Pull-over haltère', 'pull', ['dumbbells', 'bench'], 2, 'Grand dorsal, pectoraux', 'Allongé, un haltère tenu à deux mains au-dessus de la poitrine. Descends-le derrière la tête bras presque tendus, puis ramène-le.', 'pullover'],
  ['Oiseau haltères', 'pull', ['dumbbells'], 1, 'Arrière des épaules, haut du dos', 'Buste penché vers l’avant, dos plat, haltères sous les épaules. Ouvre les bras sur les côtés, coudes légèrement fléchis, puis redescends.', 'rear delt fly oiseau buste penche'],
  ['Curl marteau', 'pull', ['dumbbells'], 1, 'Biceps, avant-bras', 'Comme un curl, paumes face à face. Monte les haltères en pliant les coudes, puis redescends lentement.', 'hammer curl'],
  ['Haussements d’épaules', 'pull', ['dumbbells', 'barbell'], 1, 'Trapèzes', 'Debout, charges le long du corps. Monte les épaules vers les oreilles, marque une pause, puis relâche.', 'shrug trapezes'],
  ['Tractions avec élastique', 'pull', ['pullup_bar', 'bands'], 1, 'Grand dorsal, biceps', 'Élastique accroché à la barre, un genou ou un pied dedans. Tire la poitrine vers la barre, puis redescends bras tendus.', 'tractions assistees elastique'],
  ['Tractions négatives', 'pull', ['pullup_bar'], 2, 'Grand dorsal, biceps', 'Monte menton au-dessus de la barre en t’aidant d’un banc, puis redescends le plus lentement possible jusqu’aux bras tendus.', 'tractions excentriques negatives'],
  // ---------- Gainage et corps entier ----------
  ['Pallof press à l’élastique', 'core', ['bands'], 1, 'Obliques, abdominaux', 'Élastique accroché sur le côté à hauteur de poitrine. Tiens-le contre le sternum, pousse les mains droit devant toi sans laisser le buste tourner, puis ramène-les.', 'anti rotation gainage pallof'],
  ['Roulette abdominale', 'core', ['mat'], 3, 'Abdominaux, épaules', 'À genoux, mains sur la roulette. Roule vers l’avant en gardant le dos plat aussi loin que tu le contrôles, puis reviens.', 'ab wheel rollout'],
  ['Marche du fermier', 'full', ['dumbbells', 'kettlebell'], 1, 'Avant-bras, trapèzes, gainage', 'Une charge lourde dans chaque main, bras le long du corps. Marche à pas courts et réguliers sur la distance ou le temps prévus.', 'farmer walk porte'],
  ['Turkish get-up', 'full', ['kettlebell', 'mat'], 3, 'Épaules, gainage, hanches', 'Allongé, la charge tenue bras tendu vers le plafond. Relève-toi jusqu’à la position debout étape par étape, sans quitter la charge des yeux, puis redescends.', 'releve turc tgu'],
];

export const FREE_WEIGHT_EXERCISES: CatalogExercise[] = FREE.map(toCatalog);

/**
 * Décision 2026-12-08-catalogue-hybride · Remise en forme, Hyrox et CrossFit : les huit ateliers de l’Hyrox et sa course,
 * la gymnastique et l’haltérophilie du CrossFit, les mouvements des cours de remise en forme. Chaque consigne dit le
 * standard (ce qui compte comme une répétition) et comment adapter. Le SkiErg, le rameur et le vélo à air sont des machines.
 */
const HYBRID: Entry[] = [
  // ---------- Hyrox : course et ateliers ----------
  ['Course', 'cardio', BW, 1, 'Cardio, jambes', 'Course à pied à allure régulière. En Hyrox, 1 km avant chaque atelier, huit fois : pars à une allure que tu pourras tenir jusqu’au dernier kilomètre.', 'run running footing hyrox'],
  ['Traîneau poussé', 'legs', ['sled'], 2, 'Quadriceps, fessiers, mollets', 'Mains sur les montants, buste penché vers l’avant, bras tendus ou fléchis. Pousse par petits pas rapides sur l’avant des pieds, sans t’arrêter. En course Hyrox : 4 longueurs de 12,5 m. Pour adapter : moins de charge sur le traîneau.', 'sled push hyrox'],
  ['Traîneau tiré', 'pull', ['sled'], 2, 'Dos, biceps, avant-bras, jambes', 'Face au traîneau, la corde en main, recule jusqu’à la ligne. Tire la corde main sur main en t’asseyant un peu sur les jambes, puis range la corde derrière toi. En course Hyrox : 4 longueurs de 12,5 m.', 'sled pull hyrox corde'],
  ['Burpee broad jump', 'full', BW, 2, 'Corps entier, cardio', 'Burpee poitrine au sol, puis saut en longueur pieds joints vers l’avant. Réception sur les deux pieds, et le burpee suivant part de là. En course Hyrox : 80 m. Pour adapter : un pas en arrière au lieu du saut pour descendre.', 'burpee saut en longueur hyrox bbj'],
  ['Fentes avec sandbag', 'legs', ['sandbag'], 2, 'Quadriceps, fessiers', 'Sandbag posé sur les épaules, derrière la nuque. Avance en fentes : le genou arrière touche le sol à chaque pas, puis tu te relèves sur le pied avant. En course Hyrox : 100 m.', 'sandbag lunges hyrox fentes marchees'],
  ['Wall ball', 'full', ['wall_ball'], 2, 'Cuisses, fessiers, épaules', 'Ballon contre la poitrine, descends en squat sous la parallèle, puis remonte et lance le ballon sur la cible en tendant les bras. Rattrape-le en redescendant dans le squat suivant. Cible à 3 m pour les hommes, 2,70 m pour les femmes ; en course Hyrox : 100 répétitions.', 'wallball wall balls lancer ballon medecine ball hyrox'],
  // ---------- CrossFit : gymnastique ----------
  ['Pull-up kipping', 'pull', ['pullup_bar'], 3, 'Grand dorsal, épaules, gainage', 'Suspendu bras tendus, balance le corps de la position creuse à la position cambrée, puis un coup de hanches envoie le menton au-dessus de la barre. Apprends d’abord les tractions strictes.', 'traction kipping crossfit'],
  ['Chest-to-bar', 'pull', ['pullup_bar'], 3, 'Grand dorsal, haut du dos, biceps', 'Une traction qui monte jusqu’à toucher la barre avec la poitrine, sous les clavicules. Stricte ou en kipping. Pour adapter : tractions menton au-dessus de la barre.', 'traction poitrine c2b crossfit'],
  ['Toes-to-bar', 'core', ['pullup_bar'], 3, 'Abdominaux, grand dorsal, avant-bras', 'Suspendu à la barre, monte les pieds jusqu’à toucher la barre entre tes mains, en poussant la barre vers le bas bras tendus. Pour adapter : knees-to-elbows ou relevés de genoux.', 't2b orteils barre abdos crossfit'],
  ['Knees-to-elbows', 'core', ['pullup_bar'], 2, 'Abdominaux, avant-bras', 'Suspendu à la barre, monte les genoux jusqu’à toucher les coudes, puis redescends en contrôlant. La marche avant le toes-to-bar.', 'genoux coudes k2e relevés de genoux suspendu'],
  ['Handstand push-up', 'push', BW, 3, 'Épaules, triceps', 'En équilibre sur les mains contre un mur, descends jusqu’à poser la tête sur un coussin, puis repousse jusqu’aux bras tendus. Pour adapter : pompes pike, pieds sur une box.', 'hspu pompes poirier equilibre crossfit'],
  ['Wall walk', 'push', BW, 2, 'Épaules, gainage', 'Allongé sur le ventre, pieds contre le mur. Pousse en planche, monte les pieds le long du mur et rapproche les mains jusqu’à frôler le mur avec le ventre, puis redescends de la même façon.', 'marche au mur crossfit'],
  ['Dips aux anneaux', 'push', ['rings'], 3, 'Pectoraux, triceps, épaules', 'En appui aux anneaux bras tendus, anneaux contre les hanches. Descends jusqu’aux épaules sous les coudes, puis repousse. Pour adapter : dips aux barres parallèles ou sur banc.', 'ring dips crossfit'],
  ['Tirage aux anneaux', 'pull', ['rings'], 1, 'Dos, biceps, arrière des épaules', 'Sous les anneaux, talons au sol, corps droit. Tire la poitrine vers les anneaux, puis redescends bras tendus. Plus les pieds avancent, plus c’est dur.', 'ring row rowing anneaux'],
  ['Muscle-up aux anneaux', 'pull', ['rings'], 3, 'Dos, pectoraux, triceps', 'Traction explosive avec fausse prise, bascule rapide des poignets au-dessus des anneaux, puis dip jusqu’aux bras tendus. Pour adapter : tractions et dips aux anneaux séparés.', 'ring muscle up crossfit'],
  ['L-sit', 'core', BW, 3, 'Abdominaux, triceps, fléchisseurs de hanche', 'En appui bras tendus sur deux supports ou au sol, jambes tendues devant toi à l’horizontale. Tiens. Pour adapter : un genou plié, puis les deux.', 'l sit gainage crossfit'],
  ['Sit-up abmat', 'core', ['mat'], 1, 'Abdominaux, fléchisseurs de hanche', 'Assis, plantes des pieds l’une contre l’autre, un coussin sous le bas du dos. Allonge-toi jusqu’à toucher le sol derrière ta tête, puis reviens toucher tes pieds.', 'sit up abdos abmat crossfit'],
  ['Double unders', 'cardio', ['jump_rope'], 3, 'Mollets, épaules, cardio', 'La corde passe deux fois sous les pieds à chaque saut. Un saut un peu plus haut, poignets rapides près des hanches. Pour adapter : le double de sauts simples.', 'corde a sauter double passage du crossfit'],
  ['Box jump', 'legs', ['box'], 2, 'Cuisses, fessiers, mollets', 'Face à la box, saute pieds joints et pose-toi les deux pieds à plat dessus. En haut, hanches et genoux tendus. Redescends en marchant pour épargner les tendons. Pour adapter : step-up sur la box.', 'saut sur box crossfit'],
  ['Box jump over', 'legs', ['box'], 2, 'Cuisses, fessiers, mollets, cardio', 'Saute sur la box ou par-dessus, et repars de l’autre côté. Le but est de passer, poser les pieds en haut n’est pas obligatoire.', 'saut par dessus la box crossfit'],
  // ---------- CrossFit : haltérophilie et charges ----------
  ['Power clean', 'full', ['barbell'], 3, 'Ischio-jambiers, fessiers, trapèzes', 'Barre au sol comme pour un soulevé de terre. Monte-la le long des cuisses, explose des hanches, puis passe vite les coudes devant pour la recevoir sur les épaules, en quart de squat.', 'epaule de force clean crossfit halterophilie'],
  ['Hang power clean', 'full', ['barbell'], 3, 'Fessiers, trapèzes, épaules', 'Comme le power clean, mais la barre part des cuisses, au-dessus des genoux. Bascule le buste, puis explose des hanches et reçois la barre sur les épaules.', 'epaule suspendu clean crossfit halterophilie'],
  ['Power snatch', 'full', ['barbell'], 3, 'Corps entier, épaules', 'Prise large, barre au sol. Monte-la le long du corps, explose des hanches et reçois-la bras tendus au-dessus de la tête, en quart de squat, en un seul mouvement.', 'arrache snatch crossfit halterophilie'],
  ['Push press', 'push', ['barbell', 'dumbbells'], 2, 'Épaules, triceps, jambes', 'Barre posée sur l’avant des épaules. Petite flexion des genoux, puis pousse fort avec les jambes et finis bras tendus au-dessus de la tête.', 'developpe pousse crossfit'],
  ['Push jerk', 'push', ['barbell'], 3, 'Épaules, triceps, jambes', 'Comme le push press, mais tu replonges sous la barre en fléchissant les genoux pour la recevoir bras tendus, puis tu te redresses.', 'jete crossfit halterophilie'],
  ['Overhead squat', 'legs', ['barbell'], 3, 'Cuisses, fessiers, épaules, gainage', 'Barre tenue bras tendus au-dessus de la tête, prise large. Descends en squat en gardant la barre au-dessus du milieu des pieds. Pour adapter : avec un bâton.', 'squat bras tendus ohs crossfit'],
  ['Sumo deadlift high pull', 'full', ['barbell', 'kettlebell'], 2, 'Fessiers, trapèzes, épaules', 'Pieds très écartés, mains serrées sur la barre. Pousse le sol avec les jambes, puis tire la barre jusque sous le menton, coudes hauts. Redescends dans l’ordre inverse.', 'sdhp tirage menton sumo crossfit'],
  ['Kettlebell swing américain', 'full', ['kettlebell'], 2, 'Fessiers, ischio-jambiers, épaules', 'Le swing monte jusqu’au-dessus de la tête, bras tendus, la kettlebell à la verticale. Le coup de hanches fait le travail. Pour adapter : swing à hauteur des yeux.', 'american swing crossfit'],
  ['Snatch haltère', 'full', ['dumbbells'], 2, 'Corps entier, épaules', 'Haltère au sol entre les pieds. En un mouvement, pousse le sol avec les jambes et monte l’haltère au-dessus de la tête bras tendu. Alterne les bras.', 'dumbbell snatch arrache haltere crossfit'],
  ['Devil press', 'full', ['dumbbells'], 3, 'Corps entier, épaules, cardio', 'Burpee les mains sur deux haltères, puis en un mouvement amène les deux haltères du sol au-dessus de la tête, bras tendus.', 'crossfit burpee halteres'],
  ['Sandbag clean', 'full', ['sandbag'], 2, 'Fessiers, dos, bras', 'Sandbag au sol entre les pieds. Enlace-le, monte-le contre les cuisses, puis d’un coup de hanches amène-le contre la poitrine ou sur une épaule.', 'sac de sable crossfit strongman'],
  // ---------- Remise en forme ----------
  ['Assis-debout', 'legs', ['bodyweight'], 1, 'Quadriceps, fessiers', 'Assis au bord d’une chaise, pieds à plat. Relève-toi sans t’aider des mains, puis rassieds-toi lentement. Le premier exercice des jambes pour reprendre.', 'sit to stand chaise squat debutant'],
  ['Marche rapide', 'cardio', BW, 1, 'Cardio, jambes', 'Marche dynamique, bras qui balancent, au rythme où tu peux encore parler mais plus chanter.', 'walking marche active'],
  ['Navette', 'cardio', BW, 1, 'Cardio, jambes', 'Course aller-retour entre deux plots, en touchant le sol à chaque demi-tour. Freine en abaissant les hanches avant de repartir.', 'shuttle run aller retour'],
  ['Sprawl', 'full', BW, 2, 'Corps entier, cardio', 'Debout, pose les mains au sol et lance les pieds en arrière jusqu’à poser les hanches au sol, puis ramène les pieds et relève-toi. Un burpee sans pompe ni saut.', 'burpee sprawl cardio'],
  ['Ball slam', 'full', ['wall_ball'], 1, 'Abdominaux, épaules, dos', 'Ballon au-dessus de la tête bras tendus, lance-le au sol de toutes tes forces en fléchissant les hanches, puis ramasse-le en squat.', 'slam ball medecine ball lancer'],
  ['Rowing en planche', 'core', ['dumbbells'], 3, 'Abdominaux, dos, épaules', 'En planche bras tendus, mains sur deux haltères. Tire un haltère vers la hanche sans laisser le bassin tourner, repose-le, puis l’autre.', 'renegade row gainage'],
  ['Fentes avec rotation', 'legs', BW, 1, 'Quadriceps, fessiers, obliques', 'Fente avant, puis tourne le buste du côté de la jambe avant, bras tendus devant toi. Reviens face à l’avant et remonte.', 'lunge twist fentes'],
  ['Élévations frontales', 'push', ['dumbbells', 'bands'], 1, 'Épaules (avant)', 'Debout, haltères devant les cuisses. Monte-les bras tendus devant toi jusqu’à hauteur d’épaules, puis redescends lentement.', 'front raise epaules'],
  ['Kickback triceps', 'push', ['dumbbells'], 1, 'Triceps', 'Buste penché, coude collé contre le corps à hauteur de la taille. Tends le bras vers l’arrière, puis replie-le lentement.', 'triceps extension arriere haltere'],
];

export const HYBRID_EXERCISES: CatalogExercise[] = HYBRID.map(toCatalog);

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

/** Tout le catalogue hors machines : départ, gainage et poids du corps, charges libres (D-281), puis hybride (Hyrox, CrossFit, remise en forme). */
export const CATALOG_EXERCISES: CatalogExercise[] = [...STARTER_CATALOG, ...BODYWEIGHT_EXERCISES, ...FREE_WEIGHT_EXERCISES, ...HYBRID_EXERCISES];
const CATALOG_BY_KEY: ReadonlyMap<string, CatalogExercise> = new Map(CATALOG_EXERCISES.map((e) => [e.key, e]));
export const catalogExercise = (key: string | null | undefined): CatalogExercise | null => (key ? CATALOG_BY_KEY.get(key) ?? null : null);

// ---------- Unité naturelle d’un exercice ----------

/**
 * Une planche se tient, un traîneau se pousse sur une distance : choisis, ces exercices arrivent dans la séance en
 * secondes ou en mètres, à des doses de débutant, plutôt qu’en « 10 répétitions ». Les autres restent en répétitions.
 */
const HOLD_SECONDS: Readonly<Record<string, number>> = {
  planche: 30, 'planche-bras-tendus': 30, 'planche-genoux-au-sol': 20, 'planche-avec-touches-d-epaules': 30, 'planche-haute-basse': 30,
  'planche-avec-levee-de-jambe': 30, 'planche-jacks': 30, 'planche-inversee': 20, 'planche-de-l-ours': 20, 'planche-laterale': 20,
  'planche-laterale-genou-au-sol': 20, 'planche-laterale-jambe-levee': 20, 'planche-copenhague': 15, 'hollow-position-creuse': 20,
  'battements-de-jambes': 30, ciseaux: 30, chaise: 30, 'l-sit': 10, 'mountain-climbers': 30, 'mountain-climbers-croises': 30,
  'jumping-jacks': 30, 'corde-a-sauter': 60, 'montees-de-genoux': 30, 'talons-fesses': 30, 'marche-de-l-ours': 30,
  'mobilite-des-hanches-90-90': 60, 'etirement-des-flechisseurs-de-hanche': 30, 'chat-vache': 60, 'marche-rapide': 300,
};
const DISTANCE_METERS: Readonly<Record<string, number>> = {
  course: 400, 'traineau-pousse': 25, 'traineau-tire': 25, 'marche-du-fermier': 40, 'fentes-avec-sandbag': 20, 'burpee-broad-jump': 20,
};
export type ExerciseDose = { kind: 'reps'; reps: number } | { kind: 'time'; seconds: number } | { kind: 'distance'; meters: number };
/** La dose de départ d’un exercice du catalogue, par sa clé : secondes, mètres, sinon 10 répétitions. */
export function exerciseDose(key: string | null | undefined): ExerciseDose {
  if (key && HOLD_SECONDS[key]) return { kind: 'time', seconds: HOLD_SECONDS[key]! };
  if (key && DISTANCE_METERS[key]) return { kind: 'distance', meters: DISTANCE_METERS[key]! };
  return { kind: 'reps', reps: 10 };
}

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
  // Charges libres (D-281)
  'squat-barre': ['Mains serrées sur la barre, coudes sous la barre', 'Inspire et serre le ventre avant de descendre', 'Genoux dans l’axe des pieds'],
  'squat-avant-barre': ['Barre au creux des épaules, doigts juste posés', 'Talons au sol, poids sur tout le pied', 'Expire en remontant'],
  'souleve-de-terre': ['Épaules juste devant la barre au départ', 'Bras tendus comme des cordes', 'Inspire et serre le ventre avant de tirer'],
  'souleve-de-terre-une-jambe': ['Hanches parallèles au sol', 'Genou d’appui souple', 'Regard au sol à deux mètres'],
  'good-morning': ['Mains serrées, coudes vers le bas', 'Nuque dans l’alignement du dos', 'Expire en remontant'],
  'fentes-marchees-halteres': ['Épaules basses, poitrine haute', 'Genou avant dans l’axe du pied', 'Expire en poussant'],
  'nordic-curl': ['Hanches tendues, corps droit des genoux à la tête', 'Coussin sous les genoux', 'Expire en descendant'],
  'planche-copenhague': ['Coude sous l’épaule', 'Corps aligné de la tête aux pieds', 'Respire calmement'],
  'descente-de-marche': ['Bassin horizontal, hanches à niveau', 'Genou d’appui dans l’axe du pied', 'Main au mur si besoin'],
  'releves-de-pointes-de-pieds': ['Fesses et dos contre le mur', 'Jambes tendues', 'Mouvement lent en descente'],
  'developpe-couche-barre': ['Omoplates serrées, poitrine haute', 'Pieds à plat, bien ancrés', 'Poignets droits au-dessus des coudes'],
  'developpe-incline-halteres': ['Omoplates serrées contre le banc', 'Coudes à 45° du corps', 'Expire en poussant'],
  'ecarte-halteres': ['Omoplates serrées contre le banc', 'Angle des coudes fixe', 'Expire en refermant'],
  'developpe-arnold': ['Dos collé au dossier, ventre serré', 'Poignets droits', 'Expire en poussant'],
  'dips-aux-barres-paralleles': ['Épaules basses, loin des oreilles', 'Coudes vers l’arrière', 'Expire en remontant'],
  'extension-triceps-haltere-au-dessus-de-la-tete': ['Coudes pointés vers le plafond', 'Ventre serré, sans cambrer', 'Expire en tendant les bras'],
  'barre-au-front': ['Bras légèrement inclinés vers la tête', 'Coudes serrés, pointés vers le plafond', 'Expire en tendant les bras'],
  'rowing-barre': ['Genoux fléchis, ventre serré', 'Nuque dans l’alignement du dos', 'Expire en tirant'],
  'pull-over-haltere': ['Bas du dos posé, côtes basses', 'Coudes légèrement fléchis', 'Inspire en descendant'],
  'oiseau-halteres': ['Nuque dans l’alignement du dos', 'Épaules basses', 'Expire en ouvrant'],
  'curl-marteau': ['Coudes collés au corps', 'Poignets droits', 'Expire en montant'],
  'haussements-d-epaules': ['Bras tendus et relâchés', 'Monte droit, sans rouler les épaules', 'Expire en montant'],
  'tractions-avec-elastique': ['Épaules basses avant de tirer', 'Ventre serré, jambes immobiles', 'Expire en montant'],
  'tractions-negatives': ['Épaules basses, loin des oreilles', 'Ventre serré', 'Compte cinq secondes en descente'],
  'pallof-press-a-l-elastique': ['Pieds largeur d’épaules, genoux souples', 'Hanches et épaules face à l’avant', 'Respire normalement'],
  'roulette-abdominale': ['Fessiers serrés, bassin rentré', 'Bras tendus', 'Expire en revenant'],
  'marche-du-fermier': ['Épaules basses, poitrine haute', 'Ventre serré', 'Regard droit devant'],
  'turkish-get-up': ['Bras chargé tendu, poignet droit', 'Épaule basse et solide', 'Respire à chaque étape'],
  // Hyrox, CrossFit, remise en forme (décision 2026-12-08-catalogue-hybride)
  course: ['Foulée courte sous le bassin', 'Épaules relâchées', 'Respire par le ventre'],
  'traineau-pousse': ['Dos plat, du bassin à la tête', 'Hanches basses', 'Pousse le sol derrière toi'],
  'traineau-tire': ['Talons ancrés au sol', 'Tire avec le dos, pas seulement les bras', 'Garde la corde tendue'],
  'burpee-broad-jump': ['Bras lancés pour le saut', 'Réception souple, genoux fléchis', 'Garde le même rythme du début à la fin'],
  'fentes-avec-sandbag': ['Buste droit, regard devant', 'Genou avant dans l’axe du pied', 'Pose le genou arrière en douceur'],
  'wall-ball': ['Coudes sous le ballon', 'Talons au sol pendant le squat', 'Regarde la cible'],
  'pull-up-kipping': ['Épaules actives en bas', 'Ventre serré pendant le balancier', 'Pousse la barre vers les hanches'],
  'chest-to-bar': ['Coudes vers l’arrière', 'Poitrine vers la barre', 'Ventre serré'],
  'toes-to-bar': ['Bras tendus, épaules actives', 'Enroule le bassin', 'Contrôle la descente'],
  'knees-to-elbows': ['Épaules loin des oreilles', 'Enroule le bassin', 'Évite de te balancer'],
  'handstand-push-up': ['Mains à un poing du mur', 'Fessiers serrés', 'Tête entre les mains, en triangle'],
  'wall-walk': ['Ventre serré, sans cambrer', 'Petits pas des mains', 'Regard entre les mains'],
  'dips-aux-anneaux': ['Anneaux serrés contre le corps', 'Épaules basses', 'Expire en poussant'],
  'tirage-aux-anneaux': ['Corps gainé comme une planche', 'Épaules basses', 'Expire en tirant'],
  'muscle-up-aux-anneaux': ['Anneaux près du corps', 'Bascule vite les poignets', 'Ventre serré'],
  'l-sit': ['Épaules basses, loin des oreilles', 'Pointes de pieds tendues', 'Respire calmement'],
  'sit-up-abmat': ['Bras qui accompagnent le mouvement', 'Nuque relâchée', 'Expire en montant'],
  'double-unders': ['Poignets près des hanches', 'Sauts sur la pointe des pieds', 'Corps droit, sans plier les jambes'],
  'box-jump': ['Bras lancés vers le haut', 'Réception souple au centre de la box', 'Hanches tendues en haut, puis descends'],
  'box-jump-over': ['Bras lancés vers le haut', 'Réception souple', 'Repars aussitôt de l’autre côté'],
  'power-clean': ['Barre près du corps', 'Dos plat au départ', 'Coudes vite devant'],
  'hang-power-clean': ['Barre près des cuisses', 'Épaules au-dessus de la barre', 'Coudes vite devant'],
  'power-snatch': ['Barre près du corps', 'Bras tendus et verrouillés en haut', 'Regard droit devant'],
  'push-press': ['Coudes un peu devant la barre', 'Talons au sol pendant la flexion', 'Tête qui passe sous la barre en haut'],
  'push-jerk': ['Flexion droite, buste vertical', 'Bras verrouillés à la réception', 'Talons au sol'],
  'overhead-squat': ['Bras verrouillés', 'Talons au sol', 'Poitrine haute'],
  'sumo-deadlift-high-pull': ['Dos plat au départ', 'Coudes plus hauts que la barre', 'Expire en tirant'],
  'kettlebell-swing-americain': ['Dos plat, regard devant', 'Côtes basses en haut', 'Expire au coup de hanches'],
  'snatch-haltere': ['Haltère près du corps', 'Bras verrouillé en haut', 'Main libre écartée pour l’équilibre'],
  'devil-press': ['Dos plat en ramassant les haltères', 'Haltères près du corps', 'Bras verrouillés en haut'],
  'sandbag-clean': ['Dos plat en ramassant', 'Pousse avec les jambes', 'Coudes serrés sous le sac'],
  'assis-debout': ['Pieds largeur de hanches', 'Buste penché en avant pour te lever', 'Expire en te levant'],
  'marche-rapide': ['Talon puis pointe du pied', 'Coudes pliés à 90°', 'Regard loin devant'],
  navette: ['Hanches basses au demi-tour', 'Petits pas pour freiner', 'Repars en poussant fort'],
  sprawl: ['Mains sous les épaules', 'Hanches basses sans cambrer', 'Relève-toi d’un bond'],
  'ball-slam': ['Bras tendus en haut', 'Dos plat en ramassant', 'Expire en lançant'],
  'rowing-en-planche': ['Pieds écartés pour la stabilité', 'Bassin immobile', 'Expire en tirant'],
  'fentes-avec-rotation': ['Genou avant dans l’axe du pied', 'Bassin face à l’avant', 'Tourne les épaules, pas le bassin'],
  'elevations-frontales': ['Épaules basses', 'Coudes à peine fléchis', 'Expire en montant'],
  'kickback-triceps': ['Dos plat', 'Coude immobile', 'Expire en tendant le bras'],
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
