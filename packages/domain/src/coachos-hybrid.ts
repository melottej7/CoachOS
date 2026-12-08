import type { LibraryCategory, TemplateLevel } from './library';
import type { Sport } from './sports';

/**
 * Décision 2026-12-08-seances-hybrides · Séances CoachOS de remise en forme, Hyrox et CrossFit, par objectif et par niveau,
 * comme la musculation (D-214) et l’endurance : même notation que l’éditeur, exercices du catalogue, en lecture seule.
 *
 * Repères lus le 8 décembre 2026 :
 * - Remise en forme : OMS, « Activité physique » (aide-mémoire, bureau Europe) : adultes 150 à 300 min d’activité modérée
 *   ou 75 à 150 min d’activité soutenue par semaine, renforcement de tous les grands muscles au moins 2 jours ; après
 *   65 ans, en plus, équilibre et force au moins 3 jours par semaine pour prévenir les chutes.
 * - Hyrox : ordre et distances de la course (Red Bull, guide des ateliers) : 8 × 1 km de course, chacun suivi de SkiErg
 *   1 000 m, traîneau poussé 50 m (4 × 12,5 m), traîneau tiré 50 m, burpee broad jumps 80 m, rameur 1 000 m, fermier 200 m,
 *   fentes avec sandbag 100 m, 100 wall balls. Charges par catégorie (Red Bull, saison 2025-26) : traîneau poussé 102 / 152 kg
 *   (Open femmes / hommes), tiré 78 / 103 kg, fermier 2 × 16 / 2 × 24 kg, sandbag 10 / 20 kg, wall ball 4 / 6 kg.
 * - CrossFit : formats et WOD de référence courants (Cindy, Helen, Karen, Jackie, Fran), avec leurs standards usuels en
 *   note ; non relus dans une source primaire, à valider par un coach de box.
 * Pas de charge imposée hors des WOD de référence : le coach ajoute les kilos. Consignes générales, sans avis médical.
 */

export const HYBRID_METHODS = [
  'rf-reprise', 'rf-circuit', 'rf-cardio', 'rf-maison', 'rf-renfo', 'rf-autonomie',
  'hyrox-ateliers', 'hyrox-fatigue', 'hyrox-force', 'hyrox-allure', 'hyrox-simulation',
  'cf-fondamentaux', 'cf-wod', 'cf-halterophilie', 'cf-gymnastique', 'cf-force', 'cf-benchmark', 'cf-engine',
] as const;
export type HybridMethod = (typeof HYBRID_METHODS)[number];

/** Sport, libellé court, une ligne pour le coach, catégorie de la bibliothèque. */
export const HYBRID_METHOD_INFO: Record<HybridMethod, { sport: Sport; label: string; hint: string; category: LibraryCategory }> = {
  'rf-reprise': { sport: 'fitness', label: 'Reprise en douceur', category: 'endurance', hint: 'Pour qui ne bouge plus depuis longtemps : marche, gestes du quotidien et premiers renforcements, sans être essoufflé.' },
  'rf-circuit': { sport: 'fitness', label: 'Circuit training', category: 'strength', hint: 'Exercices enchaînés, peu de repos : tout le corps et le souffle dans la même séance, 2 à 3 fois par semaine.' },
  'rf-cardio': { sport: 'fitness', label: 'Cardio et fractionné', category: 'intervals', hint: 'Du cardio doux au fractionné court. L’OMS conseille 150 à 300 minutes d’activité modérée par semaine.' },
  'rf-maison': { sport: 'fitness', label: 'À la maison', category: 'strength', hint: 'Un tapis et un peu de place : des séances courtes sans matériel, quand la salle n’est pas possible.' },
  'rf-renfo': { sport: 'fitness', label: 'Renforcement et tonification', category: 'strength', hint: 'Haltères légers, élastique et poids du corps : tous les grands muscles au moins deux fois par semaine (OMS).' },
  'rf-autonomie': { sport: 'fitness', label: 'Équilibre et autonomie', category: 'technique', hint: 'Après 65 ans ou pour une reprise fragile : force des jambes, équilibre, se relever et porter, 3 fois par semaine (OMS).' },
  'hyrox-ateliers': { sport: 'hyrox', label: 'Technique des ateliers', category: 'technique', hint: 'Les huit ateliers dans l’ordre de la course, à volume réduit : la bonne position avant la vitesse.' },
  'hyrox-fatigue': { sport: 'hyrox', label: 'Course sous fatigue', category: 'intervals', hint: 'Courir juste après un atelier, les jambes lourdes : le cœur de la préparation Hyrox (« compromised running »).' },
  'hyrox-force': { sport: 'hyrox', label: 'Force spécifique', category: 'strength', hint: 'La force qui fait avancer les traîneaux et tenir les fentes : squats, soulevés de terre, fentes et portés.' },
  'hyrox-allure': { sport: 'hyrox', label: 'Allure et seuil', category: 'threshold', hint: 'Le moteur : endurance facile, kilomètres à l’allure de course et seuil sur SkiErg et rameur.' },
  'hyrox-simulation': { sport: 'hyrox', label: 'Simulation de course', category: 'race', hint: 'Une moitié ou toute la course, dans l’ordre : allure, transitions et nutrition. Toutes les 3 à 4 semaines au plus.' },
  'cf-fondamentaux': { sport: 'crossfit', label: 'Fondamentaux', category: 'technique', hint: 'Squats, développés et soulevés de terre appris à vide puis chargés : le point de départ de tout pratiquant.' },
  'cf-wod': { sport: 'crossfit', label: 'WOD', category: 'intervals', hint: 'Le travail du jour : AMRAP, EMOM ou For time, court et intense. Charges et mouvements adaptés au niveau (scaling).' },
  'cf-halterophilie': { sport: 'crossfit', label: 'Haltérophilie', category: 'technique', hint: 'Épaulés, arrachés et jetés : technique en EMOM, puis charges. Des gestes rapides, à faire frais.' },
  'cf-gymnastique': { sport: 'crossfit', label: 'Gymnastique', category: 'technique', hint: 'Tractions, toes-to-bar, pompes en équilibre, muscle-up : progressions pas à pas, du strict vers le kipping.' },
  'cf-force': { sport: 'crossfit', label: 'Force', category: 'strength', hint: 'Squat, soulevé de terre et développés lourds, puis un court métcon : la force qui rend les WOD plus faciles.' },
  'cf-benchmark': { sport: 'crossfit', label: 'WOD de référence', category: 'race', hint: 'Les WOD connus (Cindy, Helen, Fran…), refaits tous les 2 à 3 mois : même standard, on compare le score.' },
  'cf-engine': { sport: 'crossfit', label: 'Engine (cardio)', category: 'endurance', hint: 'Travail long sur rameur, SkiErg, vélo et course : tenir l’effort et récupérer plus vite entre les WOD.' },
};

export interface HybridDef {
  /** Identifiant stable, sans le préfixe « coachos- ». Ne jamais renommer : les copies des coachs s’y réfèrent. */
  id: string;
  method: HybridMethod;
  level: TemplateLevel;
  title: string;
  /** Lignes de notation, enchaînées par « + ». */
  lines: string[];
  /** Consignes générales, lues par l’élève. */
  tips: string;
}

const D = 'beginner', I = 'intermediate', C = 'advanced';

// Échauffements et retours au calme récurrents.
const RAMEUR = "échauffement 5' rameur RPE3";
const VELO = "échauffement 5' vélo RPE3";
const MARCHE = "échauffement 5' Marche rapide RPE3";
const CALME_VELO = "calme 5' vélo RPE2";
const CALME_MARCHE = "calme 3' Marche rapide RPE2";
const FOOTING = "échauffement 10' Course RPE3";

export const HYBRID_DEFS: HybridDef[] = [
  // ——— Remise en forme · Reprise en douceur ———
  { id: 'rf-reprise-marche', method: 'rf-reprise', level: D, title: 'Marche et gestes du quotidien', tips: 'Trois fois par semaine, un jour sur deux. Pendant la marche, tu peux parler par phrases courtes. Quand tout passe facilement deux semaines de suite, allonge la marche de 5 minutes.', lines: [
    MARCHE, "15' Marche rapide RPE4", "3×10 Assis-debout R1'", "3×10 Pompes contre un mur R1'", '2×12 Montées de mollets « tiens une chaise » R45"',
    '2×8 Bird dog « par côté » R30"', "calme 2' Chat-vache"] },
  { id: 'rf-reprise-renfo', method: 'rf-reprise', level: D, title: 'Premiers renforcements', tips: 'Effort 5 à 6 sur 10 : tu finis chaque série en pensant pouvoir en faire 3 de plus. Gestes lents, souffle libre, aucune douleur. Deux à trois fois par semaine.', lines: [
    "échauffement 3' Montées de genoux « sur place, sans sauter »", "3×10 Assis-debout « sans les mains si possible » R1'", "3×10 Pompes inclinées R1'", "3×12 Pont fessier R1'",
    "3×10 Rowing élastique R1'", "2×8 Step-up sur banc « par jambe » R1'", '3×(20" Planche genoux au sol + repos 40")', "calme 2' Étirement des fléchisseurs de hanche"] },
  { id: 'rf-reprise-marche-active', method: 'rf-reprise', level: I, title: 'Marche active et montées', tips: 'La marche alterne vite et tranquille : sur le vite, tu parles encore, mais par mots. Les montées sur banc remplacent un escalier. Quand c’est facile, passe à « Marche et course alternées ».', lines: [
    MARCHE, "4×(4' Marche rapide RPE6 + 2' Marche rapide RPE3)", "3×12 Step-up sur banc « par jambe » R1'", "3×10 Fentes arrière « par jambe » R1'",
    '3×(30" Planche + repos 30")', CALME_MARCHE] },

  // ——— Remise en forme · Circuit training ———
  { id: 'rf-circuit-decouverte', method: 'rf-circuit', level: D, title: 'Circuit découverte', tips: '40 secondes d’effort, 20 de repos, cinq exercices, puis une minute de pause : trois tours. Effort 6 sur 10, à ton rythme : la qualité du geste avant la vitesse.', lines: [
    "échauffement 3' Montées de genoux", `3×(40" Squat + repos 20" + 40" Pompes inclinées + repos 20" + 40" Rowing élastique + repos 20" + 40" Pont fessier + repos 20" + 40" Montées de genoux + repos 1')`,
    CALME_MARCHE] },
  { id: 'rf-circuit-halteres', method: 'rf-circuit', level: I, title: 'Circuit haltères à la minute', tips: 'Au début de chaque minute : 10 squats et 8 rowings en planche, puis repos jusqu’à la minute suivante. Haltères qui te laissent 2 ou 3 répétitions en réserve. Effort 7 sur 10.', lines: [
    RAMEUR, "EMOM 16'(10 Squat goblet + 8 Rowing en planche)", "3×(12 Fentes avec rotation + 10 Élévations frontales + 12 Kickback triceps + repos 1')",
    '3×(30" Mountain climbers + repos 30")', CALME_MARCHE] },
  { id: 'rf-circuit-intense', method: 'rf-circuit', level: C, title: 'Circuit intense 20 minutes', tips: 'Vingt minutes sans t’arrêter : un rythme que tu tiens jusqu’au bout plutôt qu’un départ rapide. Compte tes tours et note-les dans ton retour. Le Tabata pour finir : 8 fois 20 s à fond, 10 s de repos.', lines: [
    RAMEUR, "AMRAP 20'(10 Thruster + 10 Ball slam + 10 Rowing en planche + 200m Course)", 'Tabata(Sprawl)', CALME_MARCHE] },

  // ——— Remise en forme · Cardio et fractionné ———
  { id: 'rf-cardio-machines', method: 'rf-cardio', level: D, title: 'Cardio doux sur trois machines', tips: 'Trente minutes de cardio sur trois machines, à une allure où tu peux parler. C’est la base : 2 à 3 fois par semaine, puis allonge chaque bloc de 2 à 3 minutes.', lines: [
    VELO, "10' vélo RPE4", "10' elliptique RPE4", "10' rameur RPE4", CALME_VELO] },
  { id: 'rf-cardio-marche-course', method: 'rf-cardio', level: D, title: 'Marche et course alternées', tips: 'Une minute de course très lente, deux de marche, huit fois : tu dois pouvoir parler en courant. Chaque semaine, ajoute 30 secondes de course ; en 6 à 8 semaines, 20 minutes sans pause deviennent possibles.', lines: [
    MARCHE, "8×(1' Course RPE5 + 2' Marche rapide RPE3)", "calme 5' Marche rapide RPE2"] },
  { id: 'rf-cardio-30-30', method: 'rf-cardio', level: I, title: 'Fractionné 30-30 vélo et rameur', tips: '30 secondes vite, 30 secondes doux : effort 8 sur 10 sur le vite, tu ne peux plus parler. Une fois par semaine suffit ; les autres jours, cardio doux ou renforcement.', lines: [
    "échauffement 8' vélo RPE3", `10×(30" vélo RPE8 + 30" vélo RPE3)`, "3' vélo RPE3", `10×(30" rameur RPE8 + 30" rameur RPE3)`, CALME_VELO] },
  { id: 'rf-cardio-hiit', method: 'rf-cardio', level: C, title: 'HIIT trois Tabata', tips: 'Trois Tabata de 4 minutes, une minute de pause entre deux. À fond sur chaque 20 secondes, mais la forme d’abord : si elle se dégrade, ralentis. Pas plus de deux fois par semaine.', lines: [
    "échauffement 5' Corde à sauter", 'Tabata(Burpees)', "repos 1'", 'Tabata(Squat sauté + Mountain climbers)', "repos 1'", 'Tabata(Sauts de patineur + Sprawl)', "calme 5' Marche rapide RPE2"] },

  // ——— Remise en forme · À la maison ———
  { id: 'rf-maison-20', method: 'rf-maison', level: D, title: 'Maison 20 minutes', tips: 'Sur un tapis, chez toi : trois tours, une minute de pause entre deux. Quand 12 répétitions passent facilement, passe aux pompes complètes et ralentis la descente des squats.', lines: [
    "échauffement 3' Montées de genoux", "3×(12 Squat + 10 Pompes sur les genoux + 12 Pont fessier + 10 Superman + repos 1')", '2×(30" Planche genoux au sol + repos 30")', "calme 2' Chat-vache"] },
  { id: 'rf-maison-cardio', method: 'rf-maison', level: I, title: 'Maison cardio et gainage', tips: 'Quinze minutes à enchaîner les quatre exercices, à un rythme régulier : compte tes tours. Puis trois séries de gainage. Si les sauts gênent les voisins, remplace-les par des squats et des fentes lents.', lines: [
    "échauffement 3' Jumping jacks", "AMRAP 15'(10 Squat sauté + 10 Pompes + 20 Mountain climbers + 10 Fentes sautées)", '3×(30" Planche avec touches d’épaules + repos 30")',
    "calme 2' Étirement des fléchisseurs de hanche"] },
  { id: 'rf-maison-defi', method: 'rf-maison', level: C, title: 'Défi maison aller-retour', tips: 'Une échelle aller-retour, le plus vite possible avec de belles répétitions. Fractionne comme tu veux (par 10, par 5). Note ton temps : refais-la dans 4 à 6 semaines pour mesurer tes progrès.', lines: [
    "échauffement 3' Jumping jacks", "For time cap 25'(50 Jumping jacks + 40 Squat + 30 Fentes arrière + 20 Pompes + 10 Burpees + 20 Pompes + 30 Fentes arrière + 40 Squat + 50 Jumping jacks)",
    "calme 2' Chat-vache"] },

  // ——— Remise en forme · Renforcement et tonification ———
  { id: 'rf-renfo-jambes', method: 'rf-renfo', level: D, title: 'Jambes et fessiers', tips: 'Garde 2 à 3 répétitions en réserve. Genoux dans l’axe des pieds, pas de douleur. À alterner avec « Haut du corps et bras » : 2 à 4 séances par semaine.', lines: [
    VELO, "3×12 Squat goblet RPE6 R1'", "3×12 Pont fessier R1'", "3×10 Fentes arrière « par jambe » R1'", "2×10 Fentes latérales « par jambe » R1'",
    '3×15 Montées de mollets R45"', '2×12 Kickback à quatre pattes « par jambe » R30"', "calme 2' Étirement des fléchisseurs de hanche"] },
  { id: 'rf-renfo-haut', method: 'rf-renfo', level: D, title: 'Haut du corps et bras', tips: 'Garde 2 à 3 répétitions en réserve et monte un peu la charge quand toutes les séries passent facilement. À alterner avec « Jambes et fessiers ».', lines: [
    RAMEUR, "3×10 Pompes inclinées R1'", "3×12 Rowing élastique R1'", "3×10 Développé Arnold RPE6 R1'", '2×12 Élévations latérales R45"',
    '2×12 Curl biceps R45"', '2×12 Kickback triceps R45"', '3×(20" Planche + repos 40")'] },
  { id: 'rf-renfo-supersets', method: 'rf-renfo', level: I, title: 'Tonification en supersets', tips: 'Deux exercices enchaînés, puis le repos : on travaille plus en moins de temps. Finis chaque série à 1 ou 2 répétitions de l’échec. Trois fois par semaine au plus.', lines: [
    RAMEUR, "3×(12 Squat goblet + 10 Pompes + repos 1')", "3×(10 Fentes marchées haltères « par jambe » + 10 Rowing en planche + repos 1')",
    "3×(12 Soulevé de terre jambes tendues + 12 Élévations latérales + repos 1')", '3×(20 Russian twist + 10 Superman + repos 45")'] },
  { id: 'rf-renfo-complexe', method: 'rf-renfo', level: C, title: 'Complexe haltères', tips: 'Les quatre mouvements sans poser les haltères, puis 1 min 30 de repos. Une seule paire, choisie pour le plus dur (le rowing en planche). Effort 8 sur 10, dos plat du début à la fin.', lines: [
    RAMEUR, "5×(8 Soulevé de terre jambes tendues RPE8 + 8 Rowing en planche + 8 Thruster + 8 Fentes avec rotation + repos 1'30)", '3×(30" Hollow (position creuse) + repos 30")'] },

  // ——— Remise en forme · Équilibre et autonomie ———
  { id: 'rf-autonomie-equilibre', method: 'rf-autonomie', level: D, title: 'Équilibre et force des jambes', tips: 'Trois fois par semaine, une chaise ou un mur toujours à portée de main. Quand c’est facile, lâche l’appui quelques secondes. Arrête en cas de vertige ou de douleur.', lines: [
    MARCHE, "3×10 Assis-debout R1'", '3×12 Montées de mollets « tiens une chaise » R45"', "3×8 Step-up sur banc « marche basse, par jambe » R1'",
    "3×8 Soulevé de terre une jambe « main sur un mur, par jambe » R1'", '2×8 Bird dog « par côté » R30"', CALME_MARCHE] },
  { id: 'rf-autonomie-porter', method: 'rf-autonomie', level: I, title: 'Se relever, porter, descendre', tips: 'Les gestes qui gardent autonome : se relever du sol, porter ses courses, descendre un escalier. Charges légères, gestes lents. Trois fois par semaine, en plus de la marche.', lines: [
    MARCHE, "3×3 Turkish get-up « sans charge, par côté » R1'", "3×10 Squat goblet RPE6 R1'", `4×(30" Marche du fermier + repos 1')`, "3×8 Descente de marche « par jambe » R1'",
    '3×(20" Planche + repos 40")'] },

  // ——— Hyrox · Technique des ateliers ———
  { id: 'hyrox-ateliers-1-4', method: 'hyrox-ateliers', level: D, title: 'Découverte des ateliers 1 à 4', tips: 'SkiErg, traîneau poussé, traîneau tiré, burpee broad jumps : charges légères et gestes propres. Lis la fiche de chaque exercice avant. Effort 6 sur 10.', lines: [
    RAMEUR, "3×(250m SkiErg RPE6 + repos 1')", "4×(25m Traîneau poussé « charge légère » + repos 1')", "4×(25m Traîneau tiré « charge légère » + repos 1')",
    "3×(20m Burpee broad jump + repos 1')", CALME_VELO] },
  { id: 'hyrox-ateliers-5-8', method: 'hyrox-ateliers', level: D, title: 'Découverte des ateliers 5 à 8', tips: 'Rameur, fermier, fentes avec sandbag, wall balls : apprends la position avant de chercher la vitesse. Wall balls : cible à 3 m pour les hommes, 2,70 m pour les femmes. Effort 6 sur 10.', lines: [
    "échauffement 5' SkiErg RPE3", "3×(250m Rameur RPE6 + repos 1')", "3×(50m Marche du fermier + repos 1')", "3×(20m Fentes avec sandbag + repos 1')",
    "3×(15 Wall ball + repos 1')", CALME_VELO] },
  { id: 'hyrox-ateliers-mi-volume', method: 'hyrox-ateliers', level: I, title: 'Les huit ateliers à mi-volume', tips: 'Les huit ateliers dans l’ordre de la course, à mi-distance, sans courir : deux tours, 3 minutes entre les deux. Travaille les transitions : poser, saisir, repartir sans hésiter.', lines: [
    RAMEUR, "2×(500m SkiErg RPE7 + 25m Traîneau poussé + 25m Traîneau tiré + 40m Burpee broad jump + 500m Rameur RPE7 + 100m Marche du fermier + 50m Fentes avec sandbag + 50 Wall ball + repos 3')",
    CALME_VELO] },

  // ——— Hyrox · Course sous fatigue ———
  { id: 'hyrox-fatigue-premiere', method: 'hyrox-fatigue', level: D, title: 'Première course sous fatigue', tips: 'Un peu de course, un peu d’atelier, quatre fois. Découvre la sensation des jambes lourdes au départ de la course : laisse l’allure revenir sur 200 m. Effort 6 sur 10.', lines: [
    FOOTING, "4×(500m Course RPE6 + 10 Wall ball + 10m Burpee broad jump + repos 1'30)", CALME_VELO] },
  { id: 'hyrox-fatigue-traineaux', method: 'hyrox-fatigue', level: I, title: 'Course et traîneaux', tips: 'Le kilomètre à ton allure de course Hyrox, puis les traîneaux sans pause. Après l’atelier, les 200 premiers mètres sont lourds : c’est normal, l’allure revient. 1 minute de repos entre les tours.', lines: [
    FOOTING, "4×(1km Course RPE7 + 25m Traîneau poussé + 25m Traîneau tiré + repos 1')", CALME_VELO] },
  { id: 'hyrox-fatigue-fin-de-course', method: 'hyrox-fatigue', level: I, title: 'Course, fentes et wall balls', tips: 'La fin d’un Hyrox : fentes puis wall balls sur des jambes déjà fatiguées. Des séries de wall balls régulières (par 10 ou 15) valent mieux qu’une longue série qui casse.', lines: [
    FOOTING, "5×(800m Course RPE7 + 20m Fentes avec sandbag + 20 Wall ball + repos 1'30)", CALME_VELO] },
  { id: 'hyrox-fatigue-6-tours', method: 'hyrox-fatigue', level: C, title: 'Six kilomètres compromis', tips: 'Six kilomètres à l’allure de course, chacun suivi d’un atelier court. Vise des kilomètres réguliers à 5 secondes près : c’est la régularité qui fait le chrono Hyrox.', lines: [
    FOOTING, "6×(1km Course RPE8 + 250m SkiErg RPE8 + 15 Wall ball + repos 1')", CALME_VELO] },

  // ——— Hyrox · Force spécifique ———
  { id: 'hyrox-force-bases', method: 'hyrox-force', level: D, title: 'Force Hyrox : les bases', tips: 'Deux fois par semaine, en plus de la course. Garde 2 à 3 répétitions en réserve : cette base protège genoux et dos sur les traîneaux et les fentes.', lines: [
    RAMEUR, "3×10 Squat goblet RPE6 R1'30", "3×10 Soulevé de terre RPE6 R1'30", "3×10 Fentes marchées haltères « par jambe » R1'30", "3×10 Rowing haltère un bras « par bras » R1'",
    "3×(30m Marche du fermier + repos 1')", '3×(30" Planche + repos 30")'] },
  { id: 'hyrox-force-traineaux', method: 'hyrox-force', level: I, title: 'Force pour les traîneaux', tips: 'Traîneaux plus lourds que ta charge de course : pas courts et continus, bras fixes. Les squats et les fentes lourds en premier, quand tu es frais.', lines: [
    RAMEUR, "4×6 Squat barre RPE7 R2'", "3×8 Fente bulgare RPE7 « par jambe » R1'30", "4×8 Rowing barre RPE7 R1'30",
    "4×(25m Traîneau poussé « 2 longueurs, plus lourd qu’en course » + 25m Traîneau tiré + repos 1'30)", "3×(40m Marche du fermier + repos 1')"] },
  { id: 'hyrox-force-lourde', method: 'hyrox-force', level: C, title: 'Force lourde et portés', tips: 'Charges lourdes, effort 8 sur 10, longs repos. Place-la loin de ta séance de course la plus dure, à 48 h si possible. Portés lourds : dos droit, pas courts.', lines: [
    RAMEUR, "5×5 Squat barre RPE8 R2'30", "4×5 Soulevé de terre RPE8 R2'30", "3×(20m Fentes avec sandbag + 12 Wall ball + repos 1'30)", "4×(50m Marche du fermier RPE8 + repos 1'30)",
    '3×10 Pallof press à l’élastique « par côté » R45"'] },

  // ——— Hyrox · Allure et seuil ———
  { id: 'hyrox-allure-base', method: 'hyrox-allure', level: D, title: 'Endurance de base course et ergos', tips: 'Le socle : 40 minutes faciles, tu peux parler tout du long. La plupart de tes séances de course doivent ressembler à celle-ci ; la vitesse vient ensuite.', lines: [
    "20' Course RPE4", "10' rameur RPE4", "10' SkiErg RPE4"] },
  { id: 'hyrox-allure-kilometres', method: 'hyrox-allure', level: I, title: 'Kilomètres à allure Hyrox', tips: 'L’allure de tes kilomètres en course Hyrox, sans les ateliers : apprends à la sentir. Six kilomètres au même temps, à 5 secondes près.', lines: [
    FOOTING, "6×(1km Course RPE7 + repos 1'30)", "calme 10' Course RPE2"] },
  { id: 'hyrox-allure-tempo', method: 'hyrox-allure', level: I, title: 'Seuil en course 3 × 10 minutes', tips: 'Trois blocs de 10 minutes à ton allure seuil : soutenue, mais tenable près d’une heure. Le seuil est le moteur d’un bon Hyrox. Une fois par semaine.', lines: [
    FOOTING, "3×(10' Course RPE7 + repos 2')", "calme 10' Course RPE2"] },
  { id: 'hyrox-allure-ergos', method: 'hyrox-allure', level: C, title: 'Seuil sur SkiErg et rameur', tips: 'Les deux ergomètres de la course, au seuil : un effort tenable 30 à 40 minutes. Note ton temps aux 500 m : c’est ton repère d’allure pour le jour J.', lines: [
    "échauffement 8' rameur RPE3", "3×(1km SkiErg RPE8 + repos 1'30 + 1km Rameur RPE8 + repos 2'30)", CALME_VELO] },

  // ——— Hyrox · Simulation de course ———
  { id: 'hyrox-simulation-premiere-moitie', method: 'hyrox-simulation', level: I, title: 'Demi-simulation : la première moitié', tips: 'Les quatre premiers kilomètres et ateliers, dans l’ordre, à l’allure visée le jour J. Charges de ta catégorie. Note ton temps total et celui de chaque kilomètre.', lines: [
    FOOTING, "For time (1km Course + 1km SkiErg + 1km Course + 50m Traîneau poussé + 1km Course + 50m Traîneau tiré + 1km Course + 80m Burpee broad jump)", "calme 10' vélo RPE2"] },
  { id: 'hyrox-simulation-seconde-moitie', method: 'hyrox-simulation', level: I, title: 'Demi-simulation : la seconde moitié', tips: 'Les quatre derniers kilomètres et ateliers, dans l’ordre. La fin de course se gagne sur les fentes et les wall balls : découpe les 100 wall balls en séries régulières.', lines: [
    FOOTING, "For time (1km Course + 1km Rameur + 1km Course + 200m Marche du fermier + 1km Course + 100m Fentes avec sandbag + 1km Course + 100 Wall ball)", "calme 10' vélo RPE2"] },
  { id: 'hyrox-simulation-complete', method: 'hyrox-simulation', level: C, title: 'Simulation Hyrox complète', tips: 'Toute la course, charges de ta catégorie. Une ou deux fois, 3 à 6 semaines avant la course, jamais la dernière semaine. Teste aussi ton repas d’avant, tes chaussures et ta boisson.', lines: [
    FOOTING, "For time (1km Course + 1km SkiErg + 1km Course + 50m Traîneau poussé + 1km Course + 50m Traîneau tiré + 1km Course + 80m Burpee broad jump + 1km Course + 1km Rameur + 1km Course + 200m Marche du fermier + 1km Course + 100m Fentes avec sandbag + 1km Course + 100 Wall ball)",
    "calme 10' vélo RPE2"] },

  // ——— CrossFit · Fondamentaux ———
  { id: 'cf-fond-squats', method: 'cf-fondamentaux', level: D, title: 'Fondamentaux : les squats', tips: 'Squat, squat avant, squat bras tendus : la même position, trois façons de tenir la charge. Talons au sol, genoux dans l’axe des pieds, poitrine haute. Le WOD de 8 minutes, à ton rythme.', lines: [
    RAMEUR, "3×10 Squat « talons au sol » R1'", "3×10 Squat avant barre RPE5 « barre à vide » R1'30", "3×10 Overhead squat RPE5 « bâton ou barre à vide » R1'30",
    "AMRAP 8'(10 Squat + 10 Pompes + 10 Sit-up abmat)", "calme 2' Mobilité des hanches 90/90"] },
  { id: 'cf-fond-developpes', method: 'cf-fondamentaux', level: D, title: 'Fondamentaux : les développés', tips: 'Trois façons de mettre la barre au-dessus de la tête : les bras seuls, avec l’aide des jambes, puis en passant dessous. Ventre et fessiers serrés, la barre finit au-dessus de la nuque.', lines: [
    RAMEUR, "3×10 Développé militaire RPE5 R1'30", "3×10 Push press RPE5 R1'30", "3×8 Push jerk RPE5 « barre à vide » R1'30", "EMOM 10'(6 Push press + 8 Squat)", "calme 2' Chat-vache"] },
  { id: 'cf-fond-souleves', method: 'cf-fondamentaux', level: D, title: 'Fondamentaux : soulevés de terre', tips: 'Dos plat du sol jusqu’en haut, la barre frôle les jambes. Le high pull ajoute un tirage rapide jusqu’au menton. Charges légères : c’est une séance d’apprentissage.', lines: [
    RAMEUR, "3×10 Soulevé de terre RPE5 R1'30", "3×10 Sumo deadlift high pull RPE5 R1'30", "3×10 Kettlebell swing R1'",
    "For time cap 12' 3×(10 Soulevé de terre + 10 Wall ball + 200m Course)", "calme 2' Étirement des fléchisseurs de hanche"] },

  // ——— CrossFit · WOD ———
  { id: 'cf-wod-couplet', method: 'cf-wod', level: D, title: 'WOD débutant : wall balls et anneaux', tips: 'Deux mouvements, 12 minutes : un rythme que tu tiens jusqu’au bout, et compte tes tours. Ballon léger, cible plus basse si besoin : adapter, c’est le principe.', lines: [
    "échauffement 3' Corde à sauter", "3×(5 Wall ball + 5 Tirage aux anneaux + repos 30\")", "AMRAP 12'(12 Wall ball + 8 Tirage aux anneaux)", "calme 3' vélo RPE2"] },
  { id: 'cf-wod-triplet', method: 'cf-wod', level: D, title: 'WOD débutant : course, swings, box', tips: 'Cinq tours le plus vite possible, en 15 minutes au plus. Box basse, ou monte en marchant : la vitesse vient avec le temps. Note ton temps, ou les tours faits à 15 minutes.', lines: [
    RAMEUR, "For time cap 15' 5×(200m Course + 10 Kettlebell swing + 10 Box jump « ou montées sur box »)", "calme 3' vélo RPE2"] },
  { id: 'cf-wod-chipper', method: 'cf-wod', level: I, title: 'Chipper 20 minutes', tips: 'Un « chipper » : chaque mouvement d’un bloc avant de passer au suivant. Fractionne dès le début (par 10 ou 15) pour ne jamais t’arrêter longtemps. Limite 20 minutes.', lines: [
    RAMEUR, "For time cap 20'(60 Double unders + 50 Wall ball + 40 Kettlebell swing + 30 Sit-up abmat + 20 Burpees + 10 Hang power clean)", CALME_VELO] },
  { id: 'cf-wod-e2mom', method: 'cf-wod', level: I, title: 'E2MOM 20 minutes', tips: 'Toutes les 2 minutes, un tour complet, puis repos jusqu’au tour suivant. Si un tour dépasse 1 min 20, allège ou retire des répétitions : il faut garder du repos.', lines: [
    RAMEUR, "E2MOM 20'(12 Wall ball + 8 Toes-to-bar + 6 Burpees)", CALME_VELO] },
  { id: 'cf-wod-haltere', method: 'cf-wod', level: I, title: 'AMRAP 15 haltère et box', tips: 'Quinze minutes, autant de tours que possible. Arraché à un bras, en alternant les bras à chaque répétition. Note tes tours et le poids de l’haltère.', lines: [
    RAMEUR, "AMRAP 15'(10 Snatch haltère « bras alternés » + 10 Box jump over + 15 Sit-up abmat)", CALME_VELO] },
  { id: 'cf-wod-lourd', method: 'cf-wod', level: C, title: 'WOD lourd et court', tips: 'Charge d’épaulé que tu fais en séries de 3 à 4 quand tu es frais. Quatre tours le plus vite possible, 12 minutes au plus. Note ton temps et ta charge.', lines: [
    RAMEUR, "3×3 Power clean RPE7 « montée en charge » R1'30", "For time cap 12' 4×(7 Power clean RPE8 + 10 Chest-to-bar + 15 Wall ball)", CALME_VELO] },
  { id: 'cf-wod-long', method: 'cf-wod', level: C, title: 'AMRAP 30 minutes', tips: 'Trente minutes : pars à un rythme que tu pourrais tenir 45. Découpe les tractions et les devil press avant d’être bloqué. Note tes tours.', lines: [
    RAMEUR, "AMRAP 30'(500m Rameur + 20 Wall ball + 15 Box jump over + 10 Pull-up kipping + 5 Devil press)", CALME_VELO] },

  // ——— CrossFit · Haltérophilie ———
  { id: 'cf-halt-epaule', method: 'cf-halterophilie', level: I, title: 'Haltéro : épaulé en puissance', tips: 'La barre monte près du corps et tu la reçois sur les épaules, coudes hauts, en demi-squat. EMOM : 3 épaulés propres en début de minute, puis repos. Monte la charge seulement si la position reste nette.', lines: [
    RAMEUR, "3×5 Hang power clean « barre légère, technique » R1'30", "EMOM 12'(3 Power clean RPE7)", "AMRAP 7'(5 Power clean + 10 Burpees)"] },
  { id: 'cf-halt-arrache', method: 'cf-halterophilie', level: I, title: 'Haltéro : arraché en puissance', tips: 'L’overhead squat d’abord : il apprend à tenir la barre bras tendus. Puis 2 arrachés au début de chaque minute, prise large, barre près du corps. Le WOD final se fait à l’haltère.', lines: [
    RAMEUR, "3×5 Overhead squat « barre légère » R1'30", "EMOM 12'(2 Power snatch RPE7)", "For time cap 10' 3×(10 Snatch haltère + 15 Wall ball)"] },
  { id: 'cf-halt-complexe', method: 'cf-halterophilie', level: C, title: 'Haltéro : complexe et jeté', tips: 'Toutes les 2 minutes, le complexe sans poser la barre : épaulé du sol, épaulé suspendu, deux jetés. Effort 8 sur 10. Puis l’arraché en court WOD.', lines: [
    RAMEUR, "E2MOM 16'(1 Power clean RPE8 + 1 Hang power clean + 2 Push jerk)", "5×2 Push jerk RPE8 R2'", "AMRAP 8'(5 Power snatch + 10 Toes-to-bar)"] },

  // ——— CrossFit · Gymnastique ———
  { id: 'cf-gym-traction', method: 'cf-gymnastique', level: D, title: 'Gym : vers la première traction', tips: 'Les tractions strictes avant le kipping : les descentes lentes et l’élastique construisent la force. Ventre serré en position creuse. Deux fois par semaine, la première traction vient en quelques semaines.', lines: [
    "échauffement 3' Corde à sauter", "4×5 Tractions négatives « 5 s de descente » R1'30", "3×8 Tractions avec élastique R1'30", "3×10 Tirage aux anneaux R1'",
    '3×(20" Hollow (position creuse) + repos 40")', "3×8 Knees-to-elbows « ou genoux à 90° » R1'"] },
  { id: 'cf-gym-kipping', method: 'cf-gymnastique', level: I, title: 'Gym : kipping et toes-to-bar', tips: 'Le balancier vient des hanches, bras tendus. Au moins 5 tractions strictes avant de kipper. EMOM : 5 et 5 en début de minute ; si ça casse, passe à 3 et 3.', lines: [
    RAMEUR, '3×(30" Hollow rocks + repos 30")', "4×5 Pull-up kipping R1'30", "4×6 Toes-to-bar R1'30", "EMOM 10'(5 Pull-up kipping + 5 Toes-to-bar)"] },
  { id: 'cf-gym-avance', method: 'cf-gymnastique', level: C, title: 'Gym : pompes en équilibre et muscle-up', tips: 'Wall walks pour l’épaule, pompes en équilibre contre le mur, muscle-up en séries courtes : qualité avant volume. Arrête une série dès que le geste se dégrade.', lines: [
    RAMEUR, "4×3 Wall walk R1'30", "5×5 Handstand push-up RPE8 R1'30", "5×2 Muscle-up aux anneaux RPE8 R2'", "EMOM 12'(3 Chest-to-bar + 5 Dips aux anneaux)",
    '3×(20" L-sit + repos 40")'] },

  // ——— CrossFit · Force ———
  { id: 'cf-force-squat', method: 'cf-force', level: I, title: 'Force : squat et métcon court', tips: 'Cinq séries de 5 au squat, effort 7 sur 10, en montant la charge d’une semaine à l’autre. Puis 8 minutes rapides : wall balls et box jumps.', lines: [
    RAMEUR, "5×5 Squat barre RPE7 R2'", "3×8 Fente bulgare RPE7 « par jambe » R1'30", "AMRAP 8'(10 Wall ball + 10 Box jump)"] },
  { id: 'cf-force-souleve', method: 'cf-force', level: C, title: 'Force : soulevé de terre et développé', tips: 'Charges lourdes, effort 8 sur 10 : trois répétitions au soulevé de terre, cinq au développé. Repos complet. Puis un 21-15-9 court et rapide.', lines: [
    RAMEUR, "5×3 Soulevé de terre RPE8 R2'30", "5×5 Développé militaire RPE8 R2'",
    "For time cap 8'(21 Kettlebell swing américain + 21 Push press + 15 Kettlebell swing américain + 15 Push press + 9 Kettlebell swing américain + 9 Push press)"] },

  // ——— CrossFit · WOD de référence ———
  { id: 'cf-ref-cindy', method: 'cf-benchmark', level: I, title: 'WOD de référence : Cindy', tips: 'Vingt minutes, autant de tours que possible. Tractions strictes ou kipping, avec élastique si besoin : note la version faite pour comparer la prochaine fois. À refaire dans 2 à 3 mois.', lines: [
    RAMEUR, "AMRAP 20'(5 Tractions « strictes ou kipping » + 10 Pompes + 15 Squat)", CALME_VELO] },
  { id: 'cf-ref-helen', method: 'cf-benchmark', level: I, title: 'WOD de référence : Helen', tips: 'Trois tours le plus vite possible. Swings jusqu’au-dessus de la tête, kettlebell de 24 kg (hommes) ou 16 kg (femmes) ; allège si besoin et note la charge. À refaire dans 2 à 3 mois.', lines: [
    RAMEUR, "For time cap 20' 3×(400m Course + 21 Kettlebell swing américain « 24 / 16 kg » + 12 Tractions)", CALME_VELO] },
  { id: 'cf-ref-karen', method: 'cf-benchmark', level: I, title: 'WOD de référence : Karen', tips: '150 wall balls le plus vite possible : ballon de 9 kg à 3 m (hommes), 6 kg à 2,70 m (femmes). Découpe-les dès le début (par 15 ou 20) avec des pauses courtes.', lines: [
    RAMEUR, "For time cap 20'(150 Wall ball « 9 / 6 kg »)", CALME_VELO] },
  { id: 'cf-ref-jackie', method: 'cf-benchmark', level: C, title: 'WOD de référence : Jackie', tips: 'Rameur, thrusters à la barre de 20 kg (hommes) ou 15 kg (femmes), puis tractions : le plus vite possible. Le rameur se fait vite mais pas à fond, il reste 80 répétitions.', lines: [
    RAMEUR, "For time cap 15'(1km Rameur + 50 Thruster « 20 / 15 kg » + 30 Tractions)", CALME_VELO] },
  { id: 'cf-ref-fran', method: 'cf-benchmark', level: C, title: 'WOD de référence : Fran', tips: 'Thrusters et tractions en 21, 15 puis 9 répétitions, le plus vite possible. Barre de 43 kg (hommes) ou 30 kg (femmes) ; allège si les 21 premiers ne passent pas en 2 ou 3 séries. Note ton temps et la charge.', lines: [
    RAMEUR, "2×(5 Thruster « barre légère » + 5 Tractions + repos 1')",
    "For time cap 10'(21 Thruster « 43 / 30 kg » + 21 Tractions + 15 Thruster + 15 Tractions + 9 Thruster + 9 Tractions)", CALME_VELO] },

  // ——— CrossFit · Engine ———
  { id: 'cf-engine-base', method: 'cf-engine', level: D, title: 'Engine : aérobie de base', tips: 'Long et facile : tu respires par le nez ou tu parles encore. Ce travail calme rend les WOD intenses plus supportables et accélère la récupération. Une à deux fois par semaine.', lines: [
    RAMEUR, "2×(8' rameur RPE5 + 8' vélo RPE5 + repos 2')", CALME_VELO] },
  { id: 'cf-engine-intervalles', method: 'cf-engine', level: I, title: 'Engine : intervalles sur ergomètres', tips: 'Deux minutes soutenues sur chaque machine, une minute de repos : effort 7 sur 10, régulier d’un tour à l’autre. Note tes distances pour les comparer.', lines: [
    RAMEUR, "5×(2' rameur RPE7 + repos 1' + 2' SkiErg RPE7 + repos 1')", CALME_VELO] },
  { id: 'cf-engine-e4mom', method: 'cf-engine', level: C, title: 'Engine : E4MOM 32 minutes', tips: 'Toutes les 4 minutes, un tour complet, puis repos jusqu’au suivant : huit tours. Le but est de tenir le même temps du premier au dernier, autour de 3 minutes.', lines: [
    RAMEUR, "E4MOM 32'(400m Course + 20 Kettlebell swing + 15 Box jump over)", CALME_VELO] },
];
