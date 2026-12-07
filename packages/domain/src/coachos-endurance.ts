import type { LibraryCategory, TemplateLevel } from './library';
import type { Sport } from './sports';

/**
 * Bibliothèque, tranche 2 (7 décembre 2026) · Séances CoachOS d’endurance : vélo, natation, trail, triathlon et duathlon,
 * par objectif et par niveau, comme les séances de musculation (D-214). Même notation que l’éditeur, en lecture seule.
 *
 * Écrites en zones CoachOS (Z1 à Z7), jamais en % de FTP : l’élève lit ses watts (FTP) à vélo et son allure (CSS) en
 * natation dès que son repère est connu, sinon la sensation de la zone (D-215) ; l’écran de séance ne montre pas encore
 * une cible en % de FTP. Le trail s’écrit à l’effort sur 10 : en côte et en descente,
 * une allure tirée de la VMA ne veut rien dire. Repères courants, non relus ici dans une source primaire, à valider par le
 * fondateur : zones de puissance en % de FTP (Coggan), seuil de nage critique (CSS = (temps du 400 − temps du 200) ÷ 2
 * par 100 m), environ 80 % du volume en intensité facile chez l’endurant (Seiler), tests alignés sur « Mes zones » (D-263).
 * Pas d’avis médical ; les durées sont des points de départ que le coach ajuste.
 */

export const ENDURANCE_METHODS = [
  'course-technique',
  'velo-endurance', 'velo-tempo', 'velo-seuil', 'velo-pma', 'velo-force', 'velo-test',
  'nat-technique', 'nat-endurance', 'nat-seuil', 'nat-vitesse', 'nat-eau-libre', 'nat-test',
  'trail-endurance', 'trail-cotes', 'trail-descente', 'trail-seuil',
  'tri-enchainement', 'tri-transition', 'tri-simulation',
  'du-enchainement',
] as const;
export type EnduranceMethod = (typeof ENDURANCE_METHODS)[number];

/** Sport, libellé court, une ligne pour le coach, catégorie de la bibliothèque. */
export const ENDURANCE_METHOD_INFO: Record<EnduranceMethod, { sport: Sport; label: string; hint: string; category: LibraryCategory }> = {
  'course-technique': { sport: 'running', label: 'Gammes et technique', category: 'technique', hint: 'Éducatifs de course (tranche 3) dans un footing : foulée, appuis, cadence. Les autres séances de course sont dans tes séances types.' },
  'velo-endurance': { sport: 'cycling', label: 'Endurance', category: 'endurance', hint: 'Le socle : rouler longtemps en Z2, en parlant. Environ 80 % du temps de selle d’un cycliste qui progresse.' },
  'velo-tempo': { sport: 'cycling', label: 'Tempo et sweet spot', category: 'tempo', hint: 'Entre 76 et 94 % de la FTP : beaucoup de travail utile pour une fatigue raisonnable. La meilleure porte vers le seuil.' },
  'velo-seuil': { sport: 'cycling', label: 'Seuil (FTP)', category: 'threshold', hint: 'Autour de 95 à 105 % de la FTP, en blocs de 8 à 20 minutes : repousser la puissance tenue une heure.' },
  'velo-pma': { sport: 'cycling', label: 'PMA', category: 'intervals', hint: 'Efforts de 30 secondes à 5 minutes au-dessus de la FTP : monter le plafond (VO2max). Une séance par semaine suffit.' },
  'velo-force': { sport: 'cycling', label: 'Force et vélocité', category: 'technique', hint: 'Cadence basse en côte pour la force, cadence haute pour la souplesse, sprints courts pour l’explosivité.' },
  'velo-test': { sport: 'cycling', label: 'Test FTP', category: 'race', hint: 'Le test de 20 minutes de « Mes zones » : il fixe la FTP, donc les watts de toutes les séances.' },
  'nat-technique': { sport: 'swimming', label: 'Technique', category: 'technique', hint: 'Éducatifs et nage lente : position, respiration, glisse. En natation, la technique rapporte plus que le volume.' },
  'nat-endurance': { sport: 'swimming', label: 'Endurance', category: 'endurance', hint: 'Nager longtemps sans s’arrêter, en Z2 : la base du nageur de triathlon et de l’eau libre.' },
  'nat-seuil': { sport: 'swimming', label: 'Seuil (CSS)', category: 'threshold', hint: 'Séries à l’allure CSS, récupérations courtes : l’allure que tu tiens sur 1 500 m.' },
  'nat-vitesse': { sport: 'swimming', label: 'Vitesse', category: 'intervals', hint: 'Répétitions courtes et vives, récupérations longues : vitesse et qualité de nage sous fatigue.' },
  'nat-eau-libre': { sport: 'swimming', label: 'Eau libre', category: 'race', hint: 'En piscine, préparer le lac ou la mer : s’orienter, nager sans mur, changer de rythme dans un groupe.' },
  'nat-test': { sport: 'swimming', label: 'Test CSS', category: 'race', hint: 'Le test 400 m puis 200 m de « Mes zones » : il fixe la CSS, donc les allures de toutes les séances.' },
  'trail-endurance': { sport: 'trail', label: 'Endurance et sortie longue', category: 'long', hint: 'Durée et dénivelé plutôt que kilomètres, à l’effort : marcher les montées raides fait partie du trail.' },
  'trail-cotes': { sport: 'trail', label: 'Côtes et montée', category: 'hills', hint: 'Répétitions en montée, en courant ou en marche rapide : force, puissance et économie en pente.' },
  'trail-descente': { sport: 'trail', label: 'Descente', category: 'technique', hint: 'Descendre vite et en sécurité s’apprend : pas courts, regard loin devant, et des cuisses habituées au choc.' },
  'trail-seuil': { sport: 'trail', label: 'Seuil et fartlek', category: 'threshold', hint: 'Allure soutenue mais tenable, sur sentier : l’effort que tu tiens près d’une heure, au ressenti.' },
  'tri-enchainement': { sport: 'triathlon', label: 'Enchaînements', category: 'race', hint: 'Vélo puis course sans pause : habituer les jambes à courir après avoir pédalé.' },
  'tri-transition': { sport: 'triathlon', label: 'Transitions', category: 'technique', hint: 'Répéter T1 et T2 : chaque seconde gagnée au parc à vélos l’est sans effort.' },
  'tri-simulation': { sport: 'triathlon', label: 'Simulation de course', category: 'race', hint: 'Les trois sports à l’allure de course, pour tester rythme, nutrition et matériel. 3 à 6 semaines avant l’objectif.' },
  'du-enchainement': { sport: 'duathlon', label: 'Enchaînements', category: 'race', hint: 'Course, vélo, course : la seconde course, sur des jambes fatiguées, se prépare spécifiquement.' },
};

export interface EnduranceDef {
  /** Identifiant stable, sans le préfixe « coachos- ». Ne jamais renommer : les copies des coachs s’y réfèrent. */
  id: string;
  method: EnduranceMethod;
  level: TemplateLevel;
  title: string;
  /** Lignes de notation, enchaînées par « + ». */
  lines: string[];
  /** Consignes générales, lues par l’élève. */
  tips: string;
}

const D = 'beginner', I = 'intermediate', C = 'advanced';
const BOIRE = 'Bois toutes les 15 à 20 minutes.';
const MANGER = 'Au-delà de 1 h 30, mange 30 à 60 g de glucides par heure (barre, gel, compote).';

export const ENDURANCE_DEFS: EnduranceDef[] = [
  // ——— Course à pied : gammes (bibliothèque, tranche 3) ———
  { id: 'course-gammes-d', method: 'course-technique', level: D, title: 'Footing et premières gammes', tips: 'Les gammes se font après 15 minutes de footing, jamais à froid. Ouvre la fiche de chaque éducatif sous la séance. La qualité prime sur la vitesse : retour en marchant.', lines: [
    "échauffement 15' Z2", "3×(20m « montées de genoux » + R20m marche)", "3×(20m « talons-fesses » + R20m marche)", "3×(20m « skipping » + R20m marche)",
    "effort 10' Z2", "4×(80m effort 7/10 « lignes droites » + R1' marche)", "calme 5' Z1"] },
  { id: 'course-gammes-i', method: 'course-technique', level: I, title: 'Gammes complètes et lignes droites', tips: 'Après 20 minutes de footing. Chaque éducatif sur 20 à 30 m, retour en marchant. Les lignes droites : vite mais relâché, jamais un sprint.', lines: [
    "échauffement 20' Z2", "3×(20m « montées de genoux » + R20m marche)", "3×(20m « griffé » + R20m marche)", "3×(30m « foulées bondissantes » + R30m marche)",
    "2×(20m « pas chassés » + R20m marche)", "6×(100m Z7 « lignes droites » + R1' marche)", "calme 10' Z1"] },
  // ——— Vélo ———
  { id: 'velo-ef-1h', method: 'velo-endurance', level: D, title: 'Sortie endurance 1 h', tips: `Tu dois pouvoir parler en phrases complètes du début à la fin. Pédale souple, vers 85 à 95 tours par minute, en petit braquet dans les côtes. ${BOIRE}`, lines: [
    "échauffement 10' Z1", "effort 45' Z2 « souple, en parlant »", "calme 5' Z1"] },
  { id: 'velo-ef-2h', method: 'velo-endurance', level: D, title: 'Sortie longue 2 h', tips: `La durée compte, pas la vitesse : reste en Z2 même dans les bosses, quitte à monter tout à gauche. ${BOIRE} ${MANGER}`, lines: [
    "échauffement 15' Z1", "effort 1h35 Z2 « régulier, en parlant »", "calme 10' Z1"] },
  { id: 'velo-recup', method: 'velo-endurance', level: D, title: 'Récupération active 45 min', tips: 'Le lendemain d’une séance dure ou d’une course : très facile, sur le plat, jambes qui tournent vite et sans force. Si tu te sens lourd, coupe à 30 minutes.', lines: [
    "effort 45' Z1 « très facile, 90 tr/min et plus »"] },
  { id: 'velo-longue-tempo', method: 'velo-endurance', level: C, title: 'Sortie longue 3 h avec blocs tempo', tips: `Trois blocs tempo au milieu d’une longue sortie : tenir la puissance quand la fatigue monte. Mange dès la première heure. ${MANGER}`, lines: [
    "échauffement 20' Z1", "effort 40' Z2", "3×(20' Z3 « assis, cadence 85 à 90 » + R10' Z2)", "effort 30' Z2", "calme 10' Z1"] },
  { id: 'velo-tempo-d', method: 'velo-tempo', level: D, title: 'Premiers blocs tempo 3 × 6 min', tips: 'En tempo, tu parles par bouts de phrase. Garde la même puissance du début à la fin de chaque bloc : le dernier doit ressembler au premier.', lines: [
    "échauffement 15' Z2", "3×(6' Z3 + R4' Z1)", "calme 10' Z1"] },
  { id: 'velo-sweet-spot', method: 'velo-tempo', level: I, title: 'Sweet spot 3 × 12 min', tips: 'Entre 88 et 94 % de ta FTP : soutenu mais tenable, quelques mots seulement. Assis, buste calme, cadence 85 à 95. Sur home trainer ou une route sans arrêt.', lines: [
    "échauffement 15' Z2", "3×(12' Z4 « sweet spot : bas de la zone, 88 à 94 % de la FTP » + R4' Z1)", "calme 10' Z1"] },
  { id: 'velo-seuil-2x15', method: 'velo-seuil', level: I, title: 'Seuil 2 × 15 min', tips: 'À 95-100 % de ta FTP : dur mais régulier, tu ne dois pas exploser avant la fin. Si la puissance chute de plus de 5 % dans le second bloc, arrête-le : on ajustera.', lines: [
    "échauffement 15' Z2", "effort 3' Z3 « pour ouvrir »", "R3' Z1", "2×(15' Z4 « au seuil, régulier » + R5' Z1)", "calme 10' Z1"] },
  { id: 'velo-over-under', method: 'velo-seuil', level: C, title: 'Over-under 4 × 9 min', tips: 'Alterne juste sous et juste au-dessus du seuil sans jamais récupérer : apprendre à absorber les relances d’une course. Ne pars pas trop fort sur la première série.', lines: [
    "échauffement 20' Z2", "4×(3×(2' Z4 « juste sous le seuil » + 1' Z5 « juste au-dessus ») + R5' Z1)", "calme 10' Z1"] },
  { id: 'velo-pma-5x3', method: 'velo-pma', level: I, title: 'PMA 5 × 3 min', tips: 'Dur : 106 à 120 % de ta FTP, la respiration à fond dès la 2e minute. Récupère vraiment en Z1. Pas plus d’une séance de PMA par semaine.', lines: [
    "échauffement 20' Z2", "5×(3' Z5 + R3' Z1)", "calme 10' Z1"] },
  { id: 'velo-pma-30-15', method: 'velo-pma', level: C, title: 'PMA 30/15 · 2 × 10 répétitions', tips: '30 secondes fortes, 15 secondes très faciles, sans t’arrêter de pédaler. Tiens la même puissance sur les 20 répétitions : si elle s’effondre, coupe la seconde série.', lines: [
    "échauffement 20' Z2", '2×(10×(30" Z6 + R15" Z1) + R5\' Z1)', "effort 15' Z2", "calme 5' Z1"] },
  { id: 'velo-velocite', method: 'velo-force', level: D, title: 'Vélocité 6 × 1 min', tips: 'Monte la cadence à 100-110 tours par minute sans rebondir sur la selle : bassin immobile, pieds qui « tournent rond ». Puissance facile, c’est la vitesse des jambes qui compte.', lines: [
    "échauffement 10' Z1", "6×(1' Z2 « vélocité, 100 à 110 tr/min » + R2' Z2)", "effort 15' Z2", "calme 5' Z1"] },
  { id: 'velo-force-cote', method: 'velo-force', level: I, title: 'Force en côte 5 × 4 min', tips: 'Dans une côte régulière, gros braquet, 50 à 60 tours par minute, assis, buste immobile. La moindre gêne au genou : allège le braquet et remonte la cadence.', lines: [
    "échauffement 15' Z2", "5×(4' Z3 « en côte, 50 à 60 tr/min, assis » + R3' Z1 « descente souple »)", "effort 15' Z2", "calme 5' Z1"] },
  { id: 'velo-sprints', method: 'velo-force', level: C, title: 'Sprints 8 × 12 s', tips: 'Sprints lancés, debout, à fond, sur une route sûre. Récupère complètement entre deux : la qualité prime, chaque sprint doit être aussi fort que le premier.', lines: [
    "échauffement 20' Z2", '8×(12" Z7 « sprint lancé, debout » + R4\'48 Z1)', "effort 20' Z2", "calme 10' Z1"] },
  { id: 'velo-test-ftp', method: 'velo-test', level: I, title: 'Test FTP 20 min', tips: 'Reposé, sur home trainer ou une route sans arrêt. Pars un peu sous ce que tu crois tenir et finis fort. FTP = 95 % de ta puissance moyenne des 20 minutes : saisis-la dans « Mes zones ».', lines: [
    "échauffement 20' Z2", "effort 5' Z4 « soutenu »", "R10' Z1", "effort 20' effort 9/10 « test : la plus haute puissance tenue, régulière »", "calme 10' Z1"] },

  // ——— Natation ———
  { id: 'nat-decouverte', method: 'nat-technique', level: D, title: 'Découverte : nager sans s’essouffler', tips: 'Expire dans l’eau, doucement, par le nez et la bouche, puis tourne la tête pour inspirer. Si 50 m de crawl, c’est trop, fais 25 m et repose-toi au mur. Environ 800 m.', lines: [
    "échauffement 200m « crawl souple, pause au mur si besoin »", "4×(25m « battements avec planche » + R30\")", "8×(50m Z2 + R30\")", "calme 100m Z1 « dos ou brasse »"] },
  { id: 'nat-technique-crawl', method: 'nat-technique', level: D, title: 'Technique crawl : équilibre et respiration', tips: 'Tête dans l’axe, regard vers le fond, bassin haut. Lentement : un éducatif bien fait vaut mieux que dix mal faits. Environ 900 m.', lines: [
    "échauffement 200m Z1", "6×(25m « battements sur le côté, bras devant » + R20\")", "6×(25m « rattrapé » + R20\")", "4×(50m Z2 « nage complète, respire tous les 3 temps » + R30\")", "calme 200m Z1"] },
  { id: 'nat-technique-glisse', method: 'nat-technique', level: I, title: 'Technique : glisse et appuis', tips: 'Compte tes mouvements de bras par longueur et cherche à en faire un de moins, sans ralentir : c’est la glisse. Environ 1 700 m.', lines: [
    "échauffement 300m Z1 « crawl, dos, brasse »", "8×(50m « 25 m point mort, 25 m nage complète » + R15\")", "6×(100m Z2 « compte tes mouvements de bras » + R20\")", "4×(50m Z3 « pull buoy » + R15\")", "calme 200m Z1"] },
  { id: 'nat-endurance-d', method: 'nat-endurance', level: D, title: 'Endurance 4 × 150 m', tips: 'Nage à une allure que tu pourrais tenir longtemps, sans t’arrêter dans la longueur. Environ 1 100 m.', lines: [
    "échauffement 200m Z1", "4×(150m Z2 + R30\")", "4×(50m Z3 + R30\")", "calme 100m Z1"] },
  { id: 'nat-endurance-i', method: 'nat-endurance', level: I, title: 'Endurance 3 × 400 m', tips: 'Régulier : le troisième 400 m au même temps que le premier. Respire des deux côtés, tous les 3 mouvements. Environ 2 000 m.', lines: [
    "échauffement 300m Z1", "4×(50m « 25 m un bras, 25 m nage complète » + R15\")", "3×(400m Z2 « respire tous les 3 temps » + R30\")", "calme 300m Z1 « dos ou brasse »"] },
  { id: 'nat-endurance-c', method: 'nat-endurance', level: C, title: 'Endurance longue 3 km', tips: 'Un long bloc continu, puis des 200 m un cran plus vite. Garde la même amplitude de nage jusqu’au bout. Environ 3 000 m.', lines: [
    "échauffement 400m Z1", "effort 1500m Z2 « continu, respire des deux côtés »", "4×(200m Z3 + R20\")", "calme 300m Z1"] },
  { id: 'nat-pyramide', method: 'nat-seuil', level: I, title: 'Pyramide 100-200-300-200-100', tips: 'Monte puis redescends, chaque palier à la même allure. Le dernier 100 m un peu plus vite. Environ 1 400 m.', lines: [
    "échauffement 300m Z1", "effort 100m Z3", "R20\"", "200m Z3", "R20\"", "300m Z3", "R30\"", "200m Z3", "R20\"", "100m Z4", "calme 200m Z1"] },
  { id: 'nat-css-10x100', method: 'nat-seuil', level: I, title: 'Seuil CSS 10 × 100 m', tips: 'Chaque 100 m à ton allure CSS, 15 secondes au mur. Le 10e au même temps que le 1er : si tu ralentis de plus de 3 s, allonge la récupération à 20 s. Environ 1 800 m.', lines: [
    "échauffement 400m Z1 « crawl, dos, brasse »", "4×(50m « 25 m fermeture éclair, 25 m nage complète » + R15\")", "10×(100m Z4 + R15\")", "calme 200m Z1"] },
  { id: 'nat-css-200', method: 'nat-seuil', level: C, title: 'Seuil CSS 3 × (4 × 200 m)', tips: 'Allure CSS tenue sur 2 400 m de séries : c’est la séance clé du triathlète et du nageur de 1 500 m. Environ 3 200 m.', lines: [
    "échauffement 400m Z1", "4×(50m Z3 « 25 m rattrapé, 25 m nage complète » + R15\")", "3×(4×(200m Z4 + R15\") + R1')", "calme 200m Z1"] },
  { id: 'nat-vitesse-50', method: 'nat-vitesse', level: I, title: 'Vitesse 12 × 50 m', tips: 'Vite mais propre : si ta nage se désorganise, ralentis. Récupération complète au mur. Environ 1 500 m.', lines: [
    "échauffement 300m Z1", "4×(50m « 25 m poings fermés, 25 m nage complète » + R15\")", "12×(50m Z6 + R30\")", "effort 200m Z2 « pull buoy »", "calme 200m Z1"] },
  { id: 'nat-vitesse-100', method: 'nat-vitesse', level: C, title: 'VO2 8 × 100 m', tips: 'Quatre 25 m très vite pour lancer, puis 100 m durs (un peu plus vite que ta CSS) avec 40 s au mur. Environ 2 000 m.', lines: [
    "échauffement 500m Z1", "4×(25m Z7 + R30\")", "8×(100m Z6 + R40\")", "effort 400m Z2 « pull buoy »", "calme 200m Z1"] },
  { id: 'nat-eau-libre', method: 'nat-eau-libre', level: I, title: 'Eau libre en piscine', tips: 'Lève les yeux vers l’avant tous les 6 à 8 mouvements, sans t’arrêter aux murs (demi-tour sans pousser). Puis des départs rapides comme dans un départ groupé. Environ 2 000 m.', lines: [
    "échauffement 300m Z1", "4×(300m Z3 « regard devant tous les 6 à 8 mouvements, sans pousser au mur » + R30\")", "6×(50m Z6 « départ rapide, puis allure de course » + R30\")", "calme 200m Z1"] },
  { id: 'nat-test-css', method: 'nat-test', level: I, title: 'Test CSS 400 m et 200 m', tips: 'Reposé. Chronomètre les deux efforts. CSS par 100 m = (temps du 400 − temps du 200) ÷ 2 ; exemple : 7:20 et 3:30 donnent 1:55. Saisis-la dans « Mes zones ».', lines: [
    "échauffement 400m Z1", "4×(50m Z3 « en accélérant » + R20\")", "R2'", "effort 400m effort 9/10 « test : régulier, chronomètre »", "repos 5'", "200m effort 10/10 « test : à fond, chronomètre »", "calme 200m Z1"] },

  // ——— Trail ———
  { id: 'trail-decouverte', method: 'trail-endurance', level: D, title: 'Première sortie nature 1 h', tips: 'Sur un sentier roulant. Marche dès que ça monte fort : en trail, c’est normal et souvent plus efficace. Tu dois pouvoir parler tout du long.', lines: [
    "échauffement 10' effort 3/10 « en trottinant »", "effort 45' effort 4/10 « marche dans les montées raides »", "calme 5' marche"] },
  { id: 'trail-rando-course', method: 'trail-endurance', level: D, title: 'Rando-course 1 h 15', tips: 'Cours sur le plat et en descente douce, marche vite dans les montées, mains sur les cuisses si c’est raide. Prends une flasque d’eau. Dénivelé positif : 200 à 400 m.', lines: [
    "effort 1h10 effort 4/10 « courir le plat, marcher vite les montées »", "calme 5' marche"] },
  { id: 'trail-longue-2h', method: 'trail-endurance', level: I, title: 'Sortie longue vallonnée 2 h', tips: `Dénivelé positif : 400 à 700 m. L’effort reste facile même en montée : marche dès que tu dois forcer. ${MANGER} Bois régulièrement.`, lines: [
    "échauffement 15' effort 3/10", "effort 1h40 effort 4/10 « vallonné, marche les montées raides »", "calme 5' marche"] },
  { id: 'trail-longue-3h30', method: 'trail-endurance', level: C, title: 'Sortie longue 3 h 30 spécifique', tips: `Dénivelé positif : 1 000 à 1 500 m, sur un terrain proche de ta course. Teste ton sac, tes bâtons, tes chaussures et ton ravitaillement de course. ${MANGER}`, lines: [
    "échauffement 15' effort 3/10", "effort 3h10 effort 5/10 « terrain de course, bâtons si tu en auras »", "calme 5' marche"] },
  { id: 'trail-cotes-courtes', method: 'trail-cotes', level: D, title: 'Côtes courtes 6 × 1 min', tips: 'Dans une côte régulière de 5 à 10 %. Petits pas, buste droit, bras actifs. Redescends en marchant : la récupération fait partie de la séance.', lines: [
    "échauffement 15' Z2", "6×(1' effort 7/10 « en côte, petits pas, buste droit » + récup libre « redescendre en marchant »)", "calme 10' Z1"] },
  { id: 'trail-cotes-longues', method: 'trail-cotes', level: I, title: 'Côtes longues 5 × 4 min', tips: 'Montée régulière : si la pente dépasse 15 %, alterne course et marche rapide. Même effort sur les cinq, pas la même vitesse. Redescente souple.', lines: [
    "échauffement 20' Z2", "5×(4' effort 7/10 « montée régulière, marche rapide si très raide » + récup libre « redescente souple »)", "calme 10' Z1"] },
  { id: 'trail-montee-batons', method: 'trail-cotes', level: C, title: 'Montée longue 3 × 12 min avec bâtons', tips: 'Sur pente raide : marche puissante avec bâtons, plantés près des pieds, et cours dès que la pente s’adoucit. Effort de seuil, tenu jusqu’au bout.', lines: [
    "échauffement 25' Z2", "3×(12' effort 7/10 « pente raide, marche puissante avec bâtons » + récup libre « redescente active »)", "calme 10' Z1"] },
  { id: 'trail-descente', method: 'trail-descente', level: I, title: 'Technique de descente 8 × 1 min', tips: 'Regard 3 à 5 m devant, pas courts et rapides, bras écartés pour l’équilibre, léger buste en avant. Sur une descente sans gros obstacle d’abord. Remonte en marchant.', lines: [
    "échauffement 20' Z2", "8×(1' effort 6/10 « en descente, pas courts et rapides, regard loin » + récup libre « remonter en marchant »)", "calme 10' Z1"] },
  { id: 'trail-montee-descente', method: 'trail-descente', level: C, title: 'Montées et descentes enchaînées 6 × 6 min', tips: 'Monte fort puis redescends vite sans récupérer : les cuisses apprennent à encaisser la descente fatiguées, comme en course. Arrête si la technique se dégrade.', lines: [
    "échauffement 20' Z2", "6×(3' effort 7/10 « montée » + 3' effort 6/10 « descente rapide et relâchée »)", "calme 10' Z1"] },
  { id: 'trail-seuil-montee', method: 'trail-seuil', level: I, title: 'Seuil en montée 3 × 8 min', tips: 'Sur une longue montée roulante, effort de seuil : soutenu, quelques mots seulement, tenable jusqu’au bout. Redescends en trottinant.', lines: [
    "échauffement 20' Z2", "3×(8' effort 7/10 « montée continue, quelques mots seulement » + R4' trot)", "calme 10' Z1"] },
  { id: 'trail-fartlek', method: 'trail-seuil', level: C, title: 'Fartlek nature 1 h 15', tips: 'Accélère sur 2 minutes là où le terrain s’y prête (montée, faux-plat, sentier roulant), puis trottine 1 minute. Au ressenti, sans regarder la montre.', lines: [
    "échauffement 15' Z2", "10×(2' effort 7/10 « selon le terrain » + R1' trot)", "effort 20' Z2", "calme 10' Z1"] },

  // ——— Triathlon ———
  { id: 'tri-enchainement-d', method: 'tri-enchainement', level: D, title: 'Premier enchaînement vélo puis course', tips: 'Les jambes « en bois » les premières minutes de course sont normales : raccourcis la foulée et augmente la cadence, ça passe en 5 à 10 minutes.', lines: [
    "vélo échauffement 10' Z1", "vélo effort 35' Z2", "course 10' Z2 « dès la descente du vélo, petites foulées »"] },
  { id: 'tri-enchainement-i', method: 'tri-enchainement', level: I, title: 'Enchaînement 1 h 30 vélo et 20 min course', tips: 'Deux blocs tempo à vélo, puis la course juste derrière à ton allure de course visée. Prépare tes affaires de course avant de partir à vélo.', lines: [
    "vélo échauffement 15' Z2", "2×(vélo 20' Z3 + vélo R5' Z2)", "vélo effort 20' Z2", "course 20' Z3 « allure de course visée »"] },
  { id: 'tri-enchainements-repetes', method: 'tri-enchainement', level: C, title: 'Enchaînements répétés 3 × (15 min vélo + 5 min course)', tips: 'Change de sport le plus vite possible, sans pause entre le vélo et la course. Même allure de course sur les trois : le plus dur est le dernier.', lines: [
    "vélo échauffement 20' Z2", "3×(vélo 15' Z4 + course 5' Z4)", "course 10' Z1"] },
  { id: 'tri-longue', method: 'tri-enchainement', level: C, title: 'Longue distance : 3 h vélo et 45 min course', tips: 'Séance clé pour un half ou un Ironman : rythme de course à vélo, puis course juste derrière. Teste ta nutrition : 60 à 90 g de glucides par heure à vélo.', lines: [
    "vélo échauffement 20' Z1", "vélo effort 2h40 Z2 « rythme de course, mange toutes les 20 min »", "course 45' Z3 « allure de course »"] },
  { id: 'tri-transitions', method: 'tri-transition', level: D, title: 'Répéter les transitions', tips: 'Prépare ton emplacement comme le jour J. Entre chaque bloc : casque, chaussures, dossard, sans te presser puis de plus en plus vite. Chronomètre tes changements.', lines: [
    "vélo échauffement 10' Z1", "4×(vélo 5' Z2 + course 3' Z2 « transition T2 : change de chaussures le plus vite possible »)", "course 5' Z1"] },
  { id: 'tri-simulation-sprint', method: 'tri-simulation', level: I, title: 'Simulation format S', tips: 'Les trois sports à l’allure de course visée, transitions comprises. Pour tester rythme, matériel et nutrition, 3 à 6 semaines avant l’objectif. Récupère deux jours après.', lines: [
    "natation échauffement 200m Z1", "natation effort 750m Z4", "repos 3' « T1 : combinaison, casque »", "vélo effort 20km Z4", "repos 2' « T2 : chaussures »", "course effort 5km Z4", "course 10' Z1"] },
  { id: 'tri-simulation-olympique', method: 'tri-simulation', level: C, title: 'Simulation distance olympique, vélo et course', tips: 'Vélo à l’allure de course puis course à l’allure de course, comme en compétition. Ravitaille à vélo comme le jour J. Récupère deux à trois jours après.', lines: [
    "vélo échauffement 15' Z2", "vélo effort 40km Z4 « allure de course visée »", "repos 2' « T2 »", "course effort 10km Z4", "course 10' Z1"] },

  // ——— Duathlon ———
  { id: 'du-decouverte', method: 'du-enchainement', level: D, title: 'Course, vélo, course découverte', tips: 'Tout en facile : le but est de sentir les deux changements. La seconde course paraît dure : petites foulées, elle se débloque en quelques minutes.', lines: [
    "course échauffement 15' Z2", "vélo effort 30' Z2", "course 10' Z2"] },
  { id: 'du-seuil', method: 'du-enchainement', level: I, title: 'Duathlon : blocs au seuil', tips: 'Deux efforts courts au seuil autour du vélo : la course après le vélo doit rester à la même allure que celle d’avant.', lines: [
    "course échauffement 15' Z2", "course effort 2km Z4", "vélo effort 30' Z3", "course effort 2km Z4", "course 10' Z1"] },
  { id: 'du-simulation', method: 'du-enchainement', level: C, title: 'Simulation duathlon format S', tips: 'Allure de course sur les trois parties. Pars un peu sous ton allure sur la première course : c’est la seconde qui décide de la course.', lines: [
    "course échauffement 15' Z1", "course effort 5km Z4", "vélo effort 20km Z4", "course effort 2,5km Z4", "course 10' Z1"] },
];
