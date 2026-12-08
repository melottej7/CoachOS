import { foldText } from './exercise-picker';
import type { TemplateLevel } from './library';
import type { Sport } from './sports';
import type { Block } from './structure';

/**
 * Bibliothèque, tranche 3 (7 décembre 2026) · Éducatifs techniques par sport : gammes de course, éducatifs de nage,
 * technique vélo, trail et transitions du triathlon. Chacun a la même fiche que les exercices de musculation (D-281) :
 * à quoi il sert, le geste étape par étape, ce que l’élève doit sentir, les erreurs fréquentes et leur correction, plus
 * facile et plus difficile, un repère de dosage pour le coach.
 * Vivent dans le code, sans migration. Le coach les nomme dans la note d’une étape (« 4×(25m « rattrapé » + R20") ») :
 * l’élève retrouve la fiche sous sa séance. Consignes générales, sans avis médical.
 */
export type DrillSport = Extract<Sport, 'running' | 'trail' | 'swimming' | 'cycling' | 'triathlon'>;
export const DRILL_SPORTS: readonly DrillSport[] = ['running', 'trail', 'swimming', 'cycling', 'triathlon'];

export interface Drill {
  key: string;
  sport: DrillSport;
  name: string;
  /** Autres façons de l’écrire dans une note, sans accents ni majuscules. */
  also: string[];
  level: TemplateLevel;
  /** À quoi il sert, en une phrase. */
  purpose: string;
  /** Le geste, trois ou quatre étapes dans l’ordre. */
  steps: string[];
  /** Ce que l’élève doit sentir. */
  feel: string;
  /** Erreurs fréquentes : [ce qu’on voit, comment corriger]. */
  mistakes: [string, string][];
  easier: string | null;
  harder: string | null;
  /** Repère de dosage pour le coach. */
  dose: string;
}

const D = 'beginner', I = 'intermediate', C = 'advanced';
const d = (key: string, sport: DrillSport, name: string, also: string[], level: TemplateLevel, purpose: string, steps: string[], feel: string,
  mistakes: [string, string][], easier: string, harder: string, dose: string): Drill =>
  ({ key: `edu-${key}`, sport, name, also, level, purpose, steps, feel, mistakes, easier: easier ? `edu-${easier}` : null, harder: harder ? `edu-${harder}` : null, dose });

export const DRILLS: Drill[] = [
  // ---------- Course à pied : gammes ----------
  d('montees-genoux', 'running', 'Montées de genoux', ['skipping haut', 'skip haut'], D,
    'Lever le genou et poser le pied sous le corps : une foulée plus efficace et moins de freinage.',
    ['Buste droit, regard devant, bras pliés à 90°.', 'Monte un genou à hauteur de hanche, pied relâché sous le genou.', 'Repose l’avant du pied sous la hanche, pas devant.', 'Change de jambe vite, en avançant de quelques centimètres par pas.'],
    'L’avant des cuisses et les mollets ; tu restes léger sur l’avant des pieds.',
    [['Le buste part en arrière', 'Penche-toi très légèrement vers l’avant, bassin haut'], ['Les talons touchent le sol', 'Reste sur l’avant du pied, comme sur un sol brûlant'], ['Les bras ne bougent plus', 'Coudes vers l’arrière, en rythme avec les jambes']],
    'skipping', 'foulees-bondissantes', '2 à 3 × 20 m · retour en marchant'),
  d('talons-fesses', 'running', 'Talons-fesses', ['talon fesse', 'talons fesses'], D,
    'Ramener vite le pied sous la fesse : un retour de jambe plus court et plus rapide.',
    ['Buste droit, sur l’avant des pieds.', 'Ramène un talon vers la fesse, genou dirigé vers le sol.', 'Repose le pied sous la hanche et enchaîne avec l’autre.', 'Avance lentement, la fréquence compte plus que la distance.'],
    'L’arrière des cuisses travaille, l’avant s’étire ; les pieds restent vifs.',
    [['Le genou part vers l’avant', 'Genou vers le sol, c’est le talon qui monte'], ['Le buste se penche en avant', 'Grandis-toi, regard à l’horizon']],
    '', 'montees-genoux', '2 à 3 × 20 m · retour en marchant'),
  d('skipping', 'running', 'Skipping', ['petites foulees', 'skipping bas', 'pieds rapides'], D,
    'Des appuis courts et très rapides : réactivité du pied et cadence.',
    ['Sur l’avant des pieds, genoux à peine levés.', 'Fais de tout petits pas très rapides, les pieds rebondissent sur le sol.', 'Bras rapides et relâchés, comme en sprint.', 'Avance doucement : 1 à 2 m par seconde suffit.'],
    'Les mollets et les chevilles, vifs et toniques.',
    [['Les talons se posent', 'Reste sur la plante, appuis « brûlants »'], ['Les épaules se crispent', 'Relâche les épaules, mains ouvertes']],
    '', 'montees-genoux', '3 × 15 à 20 m · retour en marchant'),
  d('pas-chasses', 'running', 'Pas chassés', ['pas chasse', 'pas latéraux'], D,
    'Travailler les appuis latéraux et la stabilité de la hanche, utiles en trail et pour prévenir les entorses.',
    ['De profil, genoux légèrement fléchis, sur l’avant des pieds.', 'Écarte un pied sur le côté, rejoins-le avec l’autre sans croiser.', 'Reste bas et léger, bras ouverts ou en rythme.', 'Fais l’aller sur un côté, le retour sur l’autre.'],
    'L’extérieur des hanches et les chevilles.',
    [['Les pieds se croisent', 'Ils se rejoignent sans jamais se toucher'], ['Tu sautes trop haut', 'Reste près du sol, appuis rapides']],
    '', 'foulees-bondissantes', '2 × 20 m de chaque côté'),
  d('foulees-bondissantes', 'running', 'Foulées bondissantes', ['bondissements', 'foulee bondissante'], I,
    'Allonger la poussée et gagner en élasticité : force et économie de course.',
    ['Pars en courant lentement.', 'Pousse fort sur la jambe d’appui et monte le genou avant, comme pour franchir un ruisseau.', 'Reste un instant en l’air, réception sur l’avant du pied sous le corps.', 'Enchaîne avec l’autre jambe, bras opposés amples.'],
    'Les mollets, les fessiers et l’avant des cuisses, dans chaque poussée.',
    [['Tu atterris sur le talon jambe tendue', 'Pose l’avant du pied, genou légèrement fléchi'], ['Les bonds sont courts et rapides', 'Cherche la hauteur et le temps en l’air, pas la vitesse']],
    'montees-genoux', '', '3 × 20 à 30 m · retour en marchant · jamais à froid'),
  d('griffe', 'running', 'Griffé', ['pas griffés', 'jambes tendues', 'griffe'], I,
    'Apprendre à poser le pied sous le corps en tirant le sol vers l’arrière, sans freiner.',
    ['Jambes presque tendues, buste droit.', 'Lance une jambe vers l’avant, pied relevé.', 'Ramène-la vers le sol et « griffe » le sol vers l’arrière, sous la hanche.', 'Enchaîne de l’autre jambe, en avançant.'],
    'L’arrière des cuisses et les fessiers tirent le sol vers l’arrière.',
    [['Le pied se pose loin devant', 'Pose-le sous la hanche, en tirant vers l’arrière'], ['Le buste recule', 'Garde-le droit ou légèrement en avant']],
    'talons-fesses', 'foulees-bondissantes', '2 à 3 × 20 m · retour en marchant'),
  d('lignes-droites', 'running', 'Lignes droites', ['accélérations progressives', 'accelerations', 'strides'], D,
    'Courir vite mais relâché sans se fatiguer : foulée, cadence et coordination, en fin d’échauffement ou de footing.',
    ['Sur 80 à 100 m plats, pars en trottinant.', 'Accélère progressivement jusqu’à environ 90 % de ta vitesse maximale.', 'Tiens quelques secondes en restant relâché : visage, épaules, mains.', 'Ralentis doucement, reviens en marchant ou en trottinant.'],
    'Vite et facile : la sensation de « voler » sans forcer.',
    [['Tu sprintes à fond dès le départ', 'Monte en vitesse sur la moitié de la distance'], ['Les épaules montent et le visage se crispe', 'Mâchoire relâchée, mains ouvertes']],
    '', '', '4 à 8 × 80 à 100 m · retour en marchant'),
  // ---------- Trail ----------
  d('marche-batons', 'trail', 'Marche avec bâtons', ['batons', 'marche puissante', 'marche nordique'], I,
    'Monter plus vite et plus économique dans les pentes raides en partageant l’effort avec les bras.',
    ['Règle les bâtons : coude à 90° sur le plat, un peu plus courts en montée.', 'Plante les deux bâtons près des pieds, légèrement devant.', 'Pousse sur les bâtons en même temps que tu montes la jambe, buste un peu penché.', 'Petits pas, rythme régulier, respiration calée sur les pas.'],
    'Les épaules et les triceps poussent ; les cuisses travaillent moins seules.',
    [['Tu plantes les bâtons loin devant', 'Plante-les à hauteur des pieds, tu pousses au lieu de tirer'], ['Grands pas en montée', 'Raccourcis les pas, garde la cadence']],
    'mains-cuisses', '', '3 × 5 à 10 min en montée raide'),
  d('mains-cuisses', 'trail', 'Marche mains sur les cuisses', ['mains sur les cuisses', 'marche rapide en cote'], D,
    'Marcher efficacement dans une pente trop raide pour courir, sans bâtons.',
    ['Penche le buste vers l’avant, dos plat.', 'Pose les mains juste au-dessus des genoux.', 'À chaque pas, pousse sur la cuisse avec la main du même côté.', 'Petits pas, appuis sur l’avant du pied, rythme régulier.'],
    'Les fessiers et l’avant des cuisses ; les bras soulagent les jambes.',
    [['Le dos s’arrondit', 'Poitrine vers l’avant, dos plat'], ['Les pas sont longs et lents', 'Petits pas rapides']],
    '', 'marche-batons', '3 à 5 × 2 à 4 min en pente raide'),
  d('descente-pas-courts', 'trail', 'Descente en pas courts', ['pas courts', 'descente technique', 'descente rapide'], I,
    'Descendre vite et en sécurité, en ménageant les cuisses et les chevilles.',
    ['Regard 3 à 5 m devant toi, pas sur tes pieds.', 'Buste légèrement en avant, perpendiculaire à la pente, pas en arrière.', 'Fais des pas courts et rapides, pieds sous le corps.', 'Bras écartés et relâchés pour l’équilibre.'],
    'Des appuis légers et rapides ; les cuisses amortissent sans brûler.',
    [['Tu te penches en arrière et freines sur les talons', 'Avance le buste, pas courts : tu gardes le contrôle'], ['Tu regardes tes pieds', 'Lève les yeux, choisis la trajectoire à l’avance']],
    '', '', '6 à 10 × 30 s à 1 min en descente · remonte en marchant'),
  // ---------- Natation ----------
  d('battements-planche', 'swimming', 'Battements avec planche', ['battements planche', 'jambes planche'], D,
    'Des jambes qui portent le corps : un bassin haut et moins de traînée.',
    ['Tiens la planche bras tendus, visage dans l’eau ou menton posé sur l’eau.', 'Battements depuis la hanche, jambes presque tendues, chevilles relâchées.', 'Petits battements rapides, les pieds effleurent la surface.', 'Expire dans l’eau, lève la tête devant pour inspirer.'],
    'L’avant des cuisses et les fessiers ; les pieds « fouettent » l’eau.',
    [['Tu pédales, genoux très pliés', 'Pars de la hanche, genoux souples mais presque tendus'], ['Les pieds sortent de l’eau et éclaboussent', 'Battements plus petits, juste sous la surface']],
    '', 'battements-cote', '4 à 8 × 25 m · 20 à 30 s de récupération'),
  d('battements-cote', 'swimming', 'Battements sur le côté', ['battements cote', 'position laterale', 'nage sur le cote'], D,
    'Trouver l’équilibre et la rotation du crawl, et respirer sans lever la tête.',
    ['Sur le côté, bras du dessous tendu devant, l’autre le long du corps.', 'Oreille posée sur le bras, regard vers le fond.', 'Battements réguliers, bassin et épaules alignés.', 'Pour respirer, tourne seulement la tête vers le plafond, puis replonge-la.'],
    'Un corps gainé et stable, qui glisse sur le côté.',
    [['Tu lèves la tête pour respirer', 'Tourne-la, l’oreille reste dans l’eau'], ['Les hanches coulent', 'Battements plus réguliers, ventre serré']],
    'battements-planche', 'rattrape', '6 × 25 m en alternant les côtés · 20 s de récupération'),
  d('rattrape', 'swimming', 'Rattrapé', ['rattrape', 'nage rattrapee', 'catch up'], D,
    'Allonger la nage : une main attend l’autre devant, tu glisses plus longtemps.',
    ['Bras tendus devant, à la largeur des épaules.', 'Un bras fait un mouvement complet de crawl pendant que l’autre reste devant.', 'Il revient toucher la main restée devant, puis l’autre bras part.', 'Respire du côté du bras qui tire, en tournant la tête.'],
    'La glisse après chaque mouvement, le corps allongé du bout des doigts aux pieds.',
    [['Le bras devant s’enfonce', 'Garde-le juste sous la surface, coude haut'], ['Tu marques une longue pause sans battre des jambes', 'Les jambes battent en continu']],
    'battements-cote', 'un-bras', '6 à 8 × 25 ou 50 m · 15 à 20 s de récupération'),
  d('point-mort', 'swimming', 'Point mort', ['3 temps arret', 'arret bras devant'], I,
    'Marquer une pause bras devant pour sentir l’équilibre et la rotation entre deux mouvements.',
    ['Nage le crawl normalement.', 'À chaque fois qu’une main entre dans l’eau, arrête-la devant 2 à 3 battements de jambes.', 'Pendant l’arrêt, le corps est tourné sur le côté, l’autre bras le long du corps.', 'Repars avec l’autre bras.'],
    'Le corps qui roule d’un côté à l’autre, stable dans chaque position.',
    [['Le corps reste à plat', 'Tourne épaules et bassin ensemble à chaque arrêt'], ['Les jambes s’arrêtent', 'Battements continus pendant la pause']],
    'battements-cote', 'rattrape', '4 à 8 × 25 ou 50 m · 15 s de récupération'),
  d('un-bras', 'swimming', 'Un bras', ['un bras', 'bras unique', 'single arm'], I,
    'Travailler chaque bras séparément : appui, trajet sous l’eau et poussée jusqu’à la cuisse.',
    ['L’autre bras reste tendu devant (version facile) ou le long du corps (version difficile).', 'Le bras qui nage attrape l’eau coude haut, puis pousse jusqu’à la cuisse.', 'Respire du côté opposé au bras qui nage, ou du côté du bras le long du corps.', '25 m bras droit, 25 m bras gauche.'],
    'L’appui de la main et de l’avant-bras sur l’eau, jusqu’au bout de la poussée.',
    [['La main sort près de la hanche, sans pousser', 'Va jusqu’à frôler la cuisse avant de sortir'], ['Le coude tombe en début de mouvement', 'Coude haut, main et avant-bras vers le fond']],
    'rattrape', 'poings-fermes', '4 à 8 × 25 m · 20 s de récupération'),
  d('poings-fermes', 'swimming', 'Poings fermés', ['poing ferme', 'poings fermes'], I,
    'Nager avec l’avant-bras : apprendre à tirer avec tout le bras, pas seulement la main.',
    ['Ferme les poings sans serrer.', 'Nage le crawl normalement, coude haut sous l’eau.', 'Cherche l’appui sur l’avant-bras tout entier.', 'Rouvre les mains pour la dernière longueur : l’appui paraît énorme.'],
    'L’avant-bras qui « accroche » l’eau ; l’appui revient d’un coup quand tu rouvres les mains.',
    [['Tu tournes les bras très vite pour compenser', 'Ralentis, cherche l’appui'], ['Le coude tombe', 'Coude haut, avant-bras vertical']],
    'un-bras', '', '4 × 50 m dont 25 m poings fermés et 25 m mains ouvertes'),
  d('fermeture-eclair', 'swimming', 'Fermeture éclair', ['fermeture eclair', 'zip', 'retour du bras'], I,
    'Un retour de bras coude haut et relâché, près du corps, pour une entrée dans l’eau dans l’axe.',
    ['Nage le crawl.', 'Pendant le retour du bras, fais glisser le pouce le long du flanc, de la hanche à l’aisselle, comme une fermeture éclair.', 'Le coude reste haut, l’avant-bras pend, relâché.', 'La main entre dans l’eau devant l’épaule, pas devant la tête.'],
    'Un bras léger et détendu au-dessus de l’eau.',
    [['Le bras revient tendu sur le côté', 'Plie le coude, le pouce frôle le corps'], ['La main croise devant la tête', 'Entre dans l’axe de l’épaule']],
    'rattrape', '', '4 à 6 × 25 ou 50 m · 15 s de récupération'),
  d('respiration-3-temps', 'swimming', 'Respiration tous les 3 temps', ['respire tous les 3 temps', 'respiration bilaterale', 'des deux cotes', '3 temps'], D,
    'Respirer à droite et à gauche : une nage symétrique, et la possibilité de voir des deux côtés en eau libre.',
    ['Expire dans l’eau en continu, doucement, par le nez et la bouche.', 'Inspire tous les trois mouvements de bras, donc une fois à droite, une fois à gauche.', 'Tourne la tête avec les épaules, un œil reste dans l’eau.', 'Si tu manques d’air, respire tous les 2 temps une longueur, puis reviens à 3.'],
    'Une respiration calme et régulière, sans précipitation.',
    [['Tu bloques l’air sous l’eau', 'Souffle tout le temps, comme dans une paille'], ['Tu lèves la tête pour inspirer', 'Tourne-la, une oreille dans l’eau']],
    'battements-cote', '', '4 à 8 × 50 à 100 m'),
  d('pull-buoy', 'swimming', 'Pull buoy', ['pullbuoy'], D,
    'Nager avec les bras seuls, jambes portées : travailler l’appui et la position du haut du corps.',
    ['Place le pull buoy entre les cuisses, en haut.', 'Jambes serrées, sans battement.', 'Nage le crawl en cherchant un appui long jusqu’à la cuisse.', 'Garde le ventre gainé pour que les hanches ne se balancent pas.'],
    'Les épaules et le dos ; les hanches restent hautes sans les jambes.',
    [['Les jambes balancent de gauche à droite', 'Serre le ventre et les fessiers'], ['Tu nages plus vite des bras', 'Même rythme qu’en nage complète']],
    '', 'poings-fermes', '4 × 100 à 200 m · 20 s de récupération'),
  d('regard-avant', 'swimming', 'Regard devant', ['regarde devant', 'orientation', 'sighting', 'yeux de crocodile'], I,
    'S’orienter en eau libre sans casser la nage : lever les yeux seulement, comme un crocodile.',
    ['Nage le crawl normalement.', 'Tous les 6 à 8 mouvements, au moment où une main appuie devant, lève les yeux juste au-dessus de l’eau.', 'Regarde un repère devant (en piscine : le plot de départ), sans inspirer.', 'Repose la tête puis respire sur le côté au mouvement suivant.'],
    'Un regard bref, la nage continue sans ralentir.',
    [['Tu lèves toute la tête et les hanches coulent', 'Les yeux seulement, la bouche reste dans l’eau'], ['Tu inspires en levant les yeux', 'Regarde devant, respire ensuite sur le côté']],
    'respiration-3-temps', '', '4 × 100 à 300 m'),
  // ---------- Vélo ----------
  d('velocite', 'cycling', 'Vélocité', ['cadence haute', 'pedalage rapide'], D,
    'Pédaler vite et rond sans rebondir : moins de fatigue musculaire à la même puissance.',
    ['Petit braquet, sur le plat ou sur home trainer.', 'Monte progressivement la cadence jusqu’à 100 à 110 tours par minute.', 'Bassin immobile sur la selle, buste calme.', 'Pense à « tourner rond » : pousser devant, tirer en bas, remonter le genou.'],
    'Des jambes rapides et légères, sans effort musculaire important.',
    [['Tu rebondis sur la selle', 'Baisse un peu la cadence jusqu’à ce que le bassin reste posé'], ['Tu forces, la respiration s’emballe', 'Allège le braquet : c’est la vitesse des jambes qui compte']],
    '', 'pedalage-une-jambe', '5 à 8 × 1 min · 2 min souples entre deux'),
  d('pedalage-une-jambe', 'cycling', 'Pédalage une jambe', ['une jambe', 'single leg'], I,
    'Trouver le point mort du pédalage et apprendre à remonter la pédale : un coup de pédale régulier.',
    ['Sur home trainer, petit braquet, cadence 70 à 80.', 'Décroche un pied et pose-le à l’arrière, sur le cadre du home trainer ou un tabouret.', 'Pédale avec une seule jambe en tirant la pédale vers l’arrière en bas, et en remontant le genou.', '30 s à 1 min par jambe, puis les deux.'],
    'L’arrière des cuisses et l’avant de la hanche travaillent pour remonter la pédale.',
    [['La pédale « cogne » en haut', 'Ralentis, remonte le genou plus tôt'], ['Le buste se balance', 'Mains posées, buste immobile']],
    'velocite', '', '4 à 6 × 30 s par jambe · 1 min à deux jambes entre deux'),
  d('cadence-basse', 'cycling', 'Cadence basse en côte', ['force en cote', 'gros braquet', '50 a 60 tr/min'], I,
    'Travailler la force spécifique du cycliste, assis, comme un renforcement sur le vélo.',
    ['Dans une côte régulière, passe un gros braquet.', 'Pédale à 50 à 60 tours par minute, assis, mains en haut du cintre.', 'Buste immobile, tu pousses avec les jambes seulement.', 'À la moindre gêne au genou, allège le braquet.'],
    'Les fessiers et l’avant des cuisses, à chaque coup de pédale.',
    [['Le buste tire sur le guidon', 'Relâche les bras, mains posées'], ['Tu te mets en danseuse', 'Reste assis, c’est l’exercice']],
    'velocite', '', '4 à 6 × 3 à 5 min · 3 min souples entre deux'),
  d('danseuse', 'cycling', 'Danseuse', ['en danseuse', 'debout sur les pedales'], D,
    'Se lever pour relancer ou franchir un raidard, sans gaspiller d’énergie.',
    ['Passe une ou deux dents plus dur avant de te lever.', 'Debout, mains sur les cocottes, bras légèrement fléchis.', 'Laisse le vélo osciller doucement sous toi, le corps reste au-dessus du pédalier.', 'Rassieds-toi en revenant à un braquet plus facile.'],
    'Le poids du corps qui appuie sur la pédale descendante.',
    [['Le vélo recule quand tu te lèves', 'Passe plus dur avant, lève-toi sur une pédale qui descend'], ['Tu balances le vélo très fort', 'Petites oscillations seulement']],
    '', 'cadence-basse', '6 × 20 à 30 s en côte'),
  d('virages', 'cycling', 'Virages', ['trajectoire', 'prendre un virage'], D,
    'Passer les virages vite et en sécurité : freiner avant, regarder la sortie.',
    ['Freine avant le virage, en ligne droite, jamais dedans.', 'Pédale extérieure en bas, appuie dessus ; pédale intérieure en haut.', 'Regarde la sortie du virage, pas l’obstacle.', 'Large à l’entrée, serré au milieu, large à la sortie, en restant sur ta voie.'],
    'Le poids sur la pédale extérieure ; le vélo s’incline sous toi.',
    [['Tu freines dans le virage', 'Freine avant, relâche les freins en entrant'], ['La pédale intérieure est en bas', 'Remonte-la : elle peut toucher le sol']],
    '', '', 'Sur un parking ou une route sans circulation, 10 à 15 passages'),
  d('boire-en-roulant', 'cycling', 'Boire et manger en roulant', ['boire en roulant', 'manger en roulant', 'ravitaillement'], D,
    'Se ravitailler sans s’arrêter ni dévier, indispensable dès 1 h 30 et en course.',
    ['Choisis un passage droit et dégagé.', 'Une main au centre du cintre, regard devant.', 'Prends le bidon sans regarder, bois, repose-le.', 'Prépare tes barres ouvertes à l’avance, dans une poche facile.'],
    'Une trajectoire qui reste droite pendant que tu bois.',
    [['Tu regardes le bidon et dévies', 'Garde les yeux sur la route, cherche le bidon à l’aveugle'], ['Tu attends d’avoir soif', 'Bois quelques gorgées toutes les 15 à 20 min']],
    '', '', 'À chaque sortie de plus de 1 h'),
  // ---------- Triathlon ----------
  d('sortie-eau', 'triathlon', 'Sortie de l’eau', ['sortie de l eau', 'enlever la combinaison'], I,
    'Sortir de l’eau et enlever la combinaison vite, sans perdre l’équilibre.',
    ['Nage jusqu’à ce que tes mains touchent le fond, puis lève-toi.', 'En marchant vers le parc, ouvre la fermeture et descends la combinaison à la taille.', 'Retire les lunettes et le bonnet, garde-les en main.', 'Au parc, enlève la combinaison en marchant dessus, un pied après l’autre.'],
    'Les jambes lourdes et la tête qui tourne un peu : normal, marche quelques pas.',
    [['Tu te lèves trop tôt dans l’eau', 'Nage tant que tes mains ne touchent pas le fond'], ['La combinaison reste coincée aux chevilles', 'Mets un peu de lubrifiant aux chevilles, coupe le bas si besoin']],
    '', 'transition-t1', '3 à 5 répétitions à l’entraînement en eau libre'),
  d('transition-t1', 'triathlon', 'Transition T1', ['t1', 'transition natation velo'], D,
    'Passer de la natation au vélo sans rien oublier : casque d’abord, toujours.',
    ['Prépare ton emplacement : casque ouvert sur le guidon, lunettes dedans, chaussures prêtes.', 'Combinaison enlevée, mets le casque et attache-le avant de toucher le vélo.', 'Chaussures, dossard si besoin, puis décroche le vélo.', 'Pousse le vélo jusqu’à la ligne de montée, pas avant.'],
    'Des gestes calmes et dans l’ordre, sans précipitation.',
    [['Tu touches le vélo avant d’attacher le casque', 'Casque attaché d’abord : c’est la règle en course'], ['Tu cherches tes affaires', 'Toujours le même ordre, posé de la même façon']],
    '', 'montee-velo', '4 à 6 répétitions chronométrées'),
  d('transition-t2', 'triathlon', 'Transition T2', ['t2', 'transition velo course', 'change de chaussures'], D,
    'Passer du vélo à la course rapidement : le casque s’enlève en dernier.',
    ['Descends du vélo avant la ligne, marche ou cours jusqu’à ton emplacement.', 'Raccroche le vélo, puis seulement détache et enlève le casque.', 'Chaussures de course (lacets élastiques), dossard devant.', 'Pars en petites foulées : les jambes reviennent en quelques minutes.'],
    'Les jambes « en bois » au début de la course, qui se débloquent avec des pas courts.',
    [['Tu enlèves le casque avant d’avoir raccroché le vélo', 'Vélo raccroché d’abord'], ['Tu pars trop vite', 'Petites foulées rapides les 2 premières minutes']],
    '', 'montee-velo', '4 à 6 répétitions, en enchaînement vélo puis course'),
  d('montee-velo', 'triathlon', 'Montée et descente du vélo', ['monter sur le velo', 'descendre du velo', 'chaussures fixees'], C,
    'Monter et descendre du vélo en marche, chaussures déjà clipsées : quelques secondes gagnées sans effort.',
    ['Chaussures clipsées sur les pédales, tenues à l’horizontale par des élastiques.', 'Cours à côté du vélo en le tenant par la selle, puis monte d’un pas, pieds sur les chaussures.', 'Pédale quelques tours, puis glisse les pieds dans les chaussures et serre.', 'Pour descendre : sors les pieds avant la ligne, passe une jambe par-dessus et cours à côté.'],
    'De la fluidité : tu ne t’arrêtes jamais.',
    [['Tu essaies d’enfiler les chaussures tout de suite', 'Prends de la vitesse d’abord, chaussures ensuite'], ['Tu le tentes en course sans l’avoir répété', 'Des dizaines de répétitions sur parking avant']],
    'transition-t1', '', '10 à 20 répétitions sur un parking, en herbe d’abord'),
];

const BY_KEY = new Map(DRILLS.map((x) => [x.key, x]));
export const drill = (key: string | null | undefined): Drill | null => (key ? BY_KEY.get(key) ?? null : null);
export const drillName = (key: string | null | undefined): string | null => drill(key)?.name ?? null;
/** Les éducatifs d’un sport ; le triathlon reprend aussi ceux de ses trois sports, le duathlon ceux du vélo et de la course. */
export function drillsFor(sport: Sport): Drill[] {
  const of: Sport[] = sport === 'triathlon' ? ['swimming', 'cycling', 'running', 'triathlon'] : sport === 'duathlon' ? ['cycling', 'running', 'triathlon']
    : sport === 'trail' ? ['trail', 'running'] : [sport];
  return DRILLS.filter((x) => of.includes(x.sport));
}

/** Mots à chercher dans une note : le nom et ses autres écritures, du plus long au plus court. */
const NEEDLES: { key: string; needle: string }[] = DRILLS
  .flatMap((x) => [x.name, ...x.also].map((n) => ({ key: x.key, needle: foldText(n) })))
  .sort((a, b) => b.needle.length - a.needle.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Les éducatifs nommés dans un texte, dans l’ordre où ils apparaissent ; un mot ne compte qu’une fois. */
export function drillsInText(text: string | null | undefined): Drill[] {
  if (!text) return [];
  let hay = ` ${foldText(text)} `;
  const found: { at: number; key: string }[] = [];
  for (const { key, needle } of NEEDLES) {
    const m = new RegExp(`(?<![a-z0-9])${esc(needle)}(?![a-z0-9])`).exec(hay);
    if (!m) continue;
    if (!found.some((f) => f.key === key)) found.push({ at: m.index, key });
    hay = hay.slice(0, m.index) + ' '.repeat(m[0].length) + hay.slice(m.index + m[0].length);
  }
  return found.sort((a, b) => a.at - b.at).map((f) => BY_KEY.get(f.key)!);
}

/** Les éducatifs nommés dans les notes d’une séance, sans doublon, dans l’ordre de la séance. */
export function drillsInBlocks(blocks: readonly Block[]): Drill[] {
  const out: Drill[] = [];
  const walk = (b: Block) => {
    if (b.type === 'repeat') { b.steps.forEach(walk); return; }
    for (const x of drillsInText(b.note)) if (!out.includes(x)) out.push(x);
  };
  blocks.forEach(walk);
  return out;
}

/** Recherche dans les éducatifs (nom, autres écritures, à quoi il sert), sans accents. */
export function searchDrills(q: string, sport: DrillSport | null = null): Drill[] {
  const words = foldText(q).split(/\s+/).filter(Boolean);
  return DRILLS.filter((x) => (!sport || x.sport === sport) && words.every((w) => foldText(`${x.name} ${x.also.join(' ')} ${x.purpose}`).includes(w)));
}
