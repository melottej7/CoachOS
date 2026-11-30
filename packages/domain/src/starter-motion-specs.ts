import type { MotionSpec, Path, Pt, Shape } from './machine-motion';

/**
 * D-207 · Dessins des 34 exercices de départ (D-096), avec le gabarit des machines (D-179) : poids du corps, haltères,
 * kettlebell, élastique, banc ou tapis en schéma. Ils donnent la vignette de chaque exercice dans les listes et, une
 * fois validés par le fondateur (MOTION_REVIEWS), l’animation de l’élève. Tous commencent « À relire ».
 * Clés : starterKey(nom de départ). Profil, tourné vers la droite sauf mention ; sol à y = 166.
 */

const still = (p: Pt): Path => ({ from: p, to: p });
const line = (from: Pt, to: Pt): Path => ({ from, to });
const frame = (a: Pt, b: Pt, w = 6): Shape => ({ k: 'line', a, b, w });
/** Tapis de sol. */
const mat: Shape = { k: 'line', a: [24, 164], b: [216, 164], w: 4, tone: 'pad' };
/** Banc plat, dessus à la hauteur y, de x1 à x2. */
const bench = (x1: number, x2: number, y = 128): Shape[] => [
  { k: 'line', a: [x1, y], b: [x2, y], w: 8, tone: 'pad' }, frame([x1 + 8, y + 4], [x1 + 8, 166], 5), frame([x2 - 8, y + 4], [x2 - 8, 166], 5),
];
/** Haltère tenu en main (de profil : une poignée et ses disques). */
const dumbbell: Shape[] = [
  { k: 'line', a: [-8, 0], b: [8, 0], w: 4, on: 'hand', tone: 'move' },
  { k: 'circle', at: [-8, 0], r: 4.5, on: 'hand', tone: 'move' }, { k: 'circle', at: [8, 0], r: 4.5, on: 'hand', tone: 'move' },
];
const kettlebell: Shape[] = [{ k: 'circle', at: [0, 9], r: 8, on: 'hand', tone: 'move' }, { k: 'line', a: [-4, 0], b: [4, 0], w: 3, on: 'hand', tone: 'move' }];
/** Barre vue de profil : un disque au niveau des mains. */
const barEnd: Shape = { k: 'circle', at: [0, 0], r: 6, on: 'hand', tone: 'move' };
/** Élastique accroché à un point fixe, jusqu’aux mains. */
const band = (from: Pt): Shape[] => [{ k: 'circle', at: from, r: 3 }, { k: 'cable', from, to: 'hand', w: 2, tone: 'cable' }];

/** Pompe : pieds fixes, corps gainé qui pivote autour des chevilles ; mains au sol. */
const PUSH_LOW: Pt = [114.6, 151.3];
const PUSH_HIGH: Pt = [121.6, 124.6];

const S = (spec: MotionSpec): MotionSpec => spec;

export const STARTER_MOTION_LIST: MotionSpec[] = [
  // ---------- Jambes ----------
  S({ key: 'squat', thumb: 1, zoom: 1.25, hip: line([104, 80], [84, 120]), torso: [6, 35], feet: { path: still([118, 160]), foot: 4 },
    hands: { path: line([28, 22], [40, 8]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [] }),
  S({ key: 'squat-goblet', thumb: 1, zoom: 1.25, hip: line([104, 80], [86, 118]), torso: [4, 24], feet: { path: still([118, 160]), foot: 4 },
    hands: { path: still([14, 14]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [...kettlebell] }),
  S({ key: 'fentes-avant', thumb: 1, zoom: 1.25, hip: line([100, 84], [100, 116]), torso: [0, 2], stance: { ankle: [62, 156], foot: -60, bend: 1 },
    feet: { path: still([136, 160]), foot: 4 }, hands: { path: still([6, 54]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [...dumbbell] }),
  S({ key: 'fentes-arriere', thumb: 1, zoom: 1.25, hip: line([104, 84], [98, 116]), torso: [4, 8], stance: { ankle: [58, 156], foot: -60, bend: 1 },
    feet: { path: still([132, 160]), foot: 4 }, hands: { path: still([20, 40]), relative: true }, bend: { knee: -1, elbow: -1 }, effort: 'toA', machine: [] }),
  S({ key: 'fente-bulgare', thumb: 1, zoom: 1.25, hip: line([104, 84], [104, 114]), torso: [4, 10], stance: { ankle: [60, 120], foot: -50, bend: 1 },
    feet: { path: still([143, 160]), foot: 4 }, hands: { path: still([6, 54]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toA',
    machine: [...bench(30, 70, 126), ...dumbbell] }),
  S({ key: 'pont-fessier', thumb: 1, hip: line([122, 154], [124, 130]), torso: [-92, -117], feet: { path: still([158, 160]), foot: 4 },
    hands: { path: still([108, 162]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'hip-thrust', thumb: 1, hip: line([118, 138], [121, 112]), torso: [-67, -97], feet: { path: still([152, 160]), foot: 4 },
    hands: { path: line([118, 128], [121, 102]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [...bench(36, 80, 126), { k: 'circle', at: [2, -8], r: 6, on: 'hip', tone: 'move' }] }),
  S({ key: 'souleve-de-terre-jambes-tendues', thumb: 1, zoom: 1.25, hip: line([104, 82], [90, 88]), torso: [0, 74], feet: { path: still([112, 160]), foot: 4 },
    hands: { path: line([116, 80], [116, 116]) }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [...dumbbell] }),
  S({ key: 'montees-de-mollets', thumb: 1, zoom: 1.25, hip: line([116, 66], [119, 56]), torso: [0, 0], feet: { path: line([118, 149], [122, 139]), foot: [-5, -45] },
    hands: { path: still([6, 54]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [frame([112, 152], [152, 152], 8), ...dumbbell] }),
  S({ key: 'step-up-sur-banc', thumb: 1, zoom: 1.25, hip: line([110, 100], [126, 80]), torso: [16, 4], stance: { ankle: [100, 160], foot: 4, bend: -1 },
    feet: { path: still([142, 118]), foot: 4 }, hands: { path: still([6, 54]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [...bench(118, 176, 124), ...dumbbell] }),

  // ---------- Poussée ----------
  S({ key: 'pompes', thumb: 1, hip: { from: PUSH_LOW, to: PUSH_HIGH, pivot: [200, 160] }, torso: [-84, -66], feet: { path: still([200, 160]), foot: 70 },
    hands: { path: still([80, 160]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [] }),
  S({ key: 'developpe-couche-halteres', hip: [130, 124], torso: [-90, -90], feet: { path: still([176, 160]), foot: 4 },
    hands: { path: line([82, 112], [80, 68]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [...bench(50, 150, 132), ...dumbbell] }),
  S({ key: 'developpe-militaire', zoom: 1.3, hip: [100, 82], torso: [-3, -3], feet: { path: still([104, 160]), foot: 4 },
    hands: { path: line([112, 34], [104, -20]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [...dumbbell] }),
  S({ key: 'dips-sur-banc', thumb: 1, hip: line([104, 122], [104, 146]), torso: [-4, -8], feet: { path: still([176, 160]), foot: 4 },
    hands: { path: still([90, 124]) }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [...bench(36, 96, 128)] }),
  S({ key: 'elevations-laterales', thumb: 1, front: true, zoom: 1.3, hip: [120, 76], torso: [0, 0], feet: { path: still([132, 160]), foot: 0 },
    hands: { path: { from: [138, 80], to: [184, 26], pivot: [133, 24] } }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [...dumbbell] }),

  // ---------- Tirage ----------
  S({ key: 'tractions', hip: line([104, 126], [104, 94]), torso: [-6, -6], feet: { path: line([72, 156], [72, 122]), foot: -20 },
    hands: { path: still([110, 18]) }, bend: { knee: 1, elbow: 1 }, effort: 'toB',
    machine: [frame([84, 18], [150, 18], 5), frame([150, 12], [150, 166], 6)] }),
  S({ key: 'rowing-haltere-un-bras', thumb: 1, zoom: 1.25, single: 'arm', hip: [92, 88], torso: [66, 66], stance: { ankle: [70, 160], foot: 4, bend: -1 },
    feet: { path: still([128, 160]), foot: 4 }, hands: { path: line([140, 122], [120, 100]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [...dumbbell] }),
  S({ key: 'rowing-elastique', thumb: 1, zoom: 1.3, hip: [96, 84], torso: [10, 10], stance: { ankle: [70, 160], foot: 4, bend: -1 },
    feet: { path: still([120, 160]), foot: 4 }, hands: { path: line([154, 58], [104, 68]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [...band([206, 60])] }),
  S({ key: 'tirage-face-pull', thumb: 1, zoom: 1.3, hip: [100, 82], torso: [-5, -5], stance: { ankle: [76, 160], foot: 4, bend: -1 }, feet: { path: still([116, 160]), foot: 4 },
    hands: { path: line([150, 32], [112, 24]) }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [...band([206, 30])] }),
  S({ key: 'curl-biceps', thumb: 1, zoom: 1.3, hip: [102, 82], torso: [0, 0], feet: { path: still([108, 160]), foot: 4 },
    hands: { path: { from: [114, 84], to: [116, 40], pivot: [104, 58] } }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [...dumbbell] }),

  // ---------- Gainage ----------
  S({ key: 'planche', hip: [116, 142], torso: [-78, -78], feet: { path: still([200, 160]), foot: 70 },
    hands: { path: still([38, 160]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'planche-laterale', single: 'arm', hip: line([118, 140], [120, 132]), torso: [-74, -72], feet: { path: still([200, 160]), foot: 70 },
    hands: { path: still([42, 160]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'dead-bug', hip: [120, 154], torso: [-90, -90], feet: { path: line([160, 110], [196, 146]), foot: 20 },
    hands: { path: line([70, 96], [20, 146]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'bird-dog', thumb: 1, single: 'arm', hip: [128, 112], torso: [90, 90], feet: { path: line([86, 160], [86, 160]), foot: 0 },
    hands: { path: line([182, 160], [234, 110]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'mountain-climbers', cycle: { far: 0.5, per: 3 }, hip: PUSH_HIGH, torso: [-66, -66],
    feet: { path: { from: [0, 0], to: [0, 0], orbit: { c: [174, 150], rx: 26, ry: 8, start: 0 } }, foot: 60 },
    hands: { path: still([80, 160]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [] }),
  S({ key: 'crunch', thumb: 1, hip: [120, 154], torso: [-92, -60], feet: { path: still([164, 160]), foot: 4 },
    hands: { path: still([-6, -14]), relative: true }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [mat] }),

  // ---------- Corps entier ----------
  S({ key: 'kettlebell-swing', thumb: 1, zoom: 1.25, hip: line([88, 90], [102, 82]), torso: [62, -2], feet: { path: still([116, 160]), foot: 4 },
    hands: { path: line([128, 118], [154, 40]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [...kettlebell] }),
  S({ key: 'burpees', thumb: 1, zoom: 1.3, hip: line([96, 104], [106, 66]), torso: [34, 0], feet: { path: line([114, 160], [112, 144]), foot: [4, -30] },
    hands: { path: line([34, 46], [4, -56]), relative: true }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [] }),
  S({ key: 'thruster', zoom: 1.3, hip: line([104, 80], [84, 120]), torso: [4, 30], feet: { path: still([118, 160]), foot: 4 },
    hands: { path: line([4, -54], [10, -2]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toA', machine: [...dumbbell] }),

  // ---------- Cardio ----------
  S({ key: 'corde-a-sauter', zoom: 1.25, cycle: { far: 0, per: 6 },
    hip: { from: [110, 80], to: [110, 80], orbit: { c: [110, 78], rx: 0, ry: 4, start: 0 } }, torso: [2, 2],
    feet: { path: { from: [0, 0], to: [0, 0], orbit: { c: [114, 154], rx: 0, ry: 6, start: 0 } }, foot: -20 },
    hands: { path: still([22, 46]), relative: true }, bend: { knee: -1, elbow: 1 }, effort: 'toB',
    machine: [{ k: 'cable', from: [96, 166], to: 'hand', w: 1.5, tone: 'cable' }, { k: 'line', a: [96, 166], b: [150, 166], w: 1.5, tone: 'cable' }] }),
  S({ key: 'jumping-jacks', thumb: 1, front: true, zoom: 1.3, hip: line([120, 84], [120, 78]), torso: [0, 0], feet: { path: line([128, 160], [150, 156]), foot: 0 },
    hands: { path: { from: [134, 90], to: [154, -14], pivot: [124, 32] } }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [] }),

  // ---------- Mobilité ----------
  S({ key: 'mobilite-des-hanches-90-90', hip: [116, 156], torso: [12, -8], feet: { path: still([168, 160]), foot: 0 },
    hands: { path: still([104, 158]) }, bend: { knee: -1, elbow: 1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'etirement-des-flechisseurs-de-hanche', zoom: 1.25, hip: line([102, 116], [114, 118]), torso: [0, -8],
    stance: { ankle: [56, 160], foot: 0, bend: 1 }, feet: { path: still([152, 160]), foot: 4 },
    hands: { path: still([14, 40]), relative: true }, bend: { knee: -1, elbow: -1 }, effort: 'toB', machine: [mat] }),
  S({ key: 'chat-vache', hip: line([128, 114], [128, 118]), torso: [82, 98], feet: { path: still([86, 160]), foot: 0 },
    hands: { path: still([180, 160]) }, bend: { knee: 1, elbow: -1 }, effort: 'toB', machine: [mat] }),
];
