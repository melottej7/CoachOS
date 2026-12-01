import { catalogKeyOf } from './coachos-sessions';
import { CATALOG_EXERCISES, catalogExercise } from './exercise-catalog';
import { foldText } from './exercise-picker';
import type { Muscle } from './exercises';
import { MACHINE_EXERCISES, machineExercise } from './gym-machines';
import type { Block } from './structure';

/**
 * Audit d’usage (T4) · Un exercice écrit en texte (« 4×10 presse 60kg ») retrouve l’exercice du coach, ou à défaut
 * celui du catalogue CoachOS (exercices et machines), pour que l’élève ait le dessin et les conseils de position.
 * Ordre : nom exact (sans accents, sans majuscules, singulier accepté) chez le coach ; clé du catalogue chez le coach ;
 * synonyme usuel ; début de nom unique (« presse » → « Presse à cuisses » s’il n’y a qu’une presse).
 */

/** Raccourcis courants des coachs → nom du catalogue. */
const SYNONYMS: Record<string, string> = {
  presse: 'Presse à cuisses', 'presse cuisses': 'Presse à cuisses', 'presse a cuisse': 'Presse à cuisses', 'leg press': 'Presse à cuisses',
  tirage: 'Tirage vertical', 'tirage poitrine': 'Tirage vertical', 'lat pulldown': 'Tirage vertical',
  rowing: 'Rowing assis', 'tirage horizontal': 'Rowing assis',
  dc: 'Développé couché', 'developpe couche': 'Développé couché', 'bench press': 'Développé couché', bench: 'Développé couché',
  gainage: 'Planche', 'planche ventrale': 'Planche', plank: 'Planche',
  pompe: 'Pompes', 'push up': 'Pompes', pushup: 'Pompes', pushups: 'Pompes',
  squat: 'Squat', squats: 'Squat', 'air squat': 'Squat',
  traction: 'Tractions', 'pull up': 'Tractions', pullup: 'Tractions',
  fente: 'Fentes', lunges: 'Fentes', lunge: 'Fentes',
  abdos: 'Crunch', crunchs: 'Crunch', 'leg extension': 'Leg extension', 'leg ext': 'Leg extension',
};

export interface MineExercise { id: string; name: string; starterKey?: string | null }
export interface ExerciseMatch {
  /** L’exercice du coach, s’il existe : le bloc le reçoit tel quel. */
  mine?: MineExercise;
  /** Sinon, l’exercice du catalogue CoachOS reconnu : à ranger dans la bibliothèque du coach pour le relier. */
  catalog?: { key: string; name: string; muscle: Muscle };
}

const singular = (n: string) => n.replace(/s$/, '');

function catalogByName(name: string): { key: string; name: string; muscle: Muscle } | null {
  const key = catalogKeyOf(name) ?? catalogKeyOf(singular(name));
  if (!key) return null;
  const c = catalogExercise(key) ?? machineExercise(key);
  return c ? { key, name: c.name, muscle: c.muscle } : null;
}

/** Les noms du catalogue (exercices puis machines) qui commencent par ce texte. */
function catalogStarts(n: string): { key: string; name: string; muscle: Muscle }[] {
  const all = [...CATALOG_EXERCISES.map((e) => ({ key: e.key, name: e.name, muscle: e.muscle })), ...MACHINE_EXERCISES.map((e) => ({ key: e.key, name: e.name, muscle: e.muscle }))];
  const seen = new Set<string>();
  return all.filter((e) => { const f = foldText(e.name); const ok = (f.startsWith(`${n} `) || f === n) && !seen.has(f); if (ok) seen.add(f); return ok; });
}

/** Retrouve, pour un nom écrit, l’exercice du coach ou celui du catalogue. */
export function matchExercise(written: string, mine: readonly MineExercise[]): ExerciseMatch {
  const raw = written.trim();
  if (!raw) return {};
  const n = foldText(raw);
  const candidates = [n, singular(n), SYNONYMS[n] ? foldText(SYNONYMS[n]!) : null, SYNONYMS[singular(n)] ? foldText(SYNONYMS[singular(n)]!) : null].filter((x): x is string => Boolean(x));
  const byName = new Map(mine.map((x) => [foldText(x.name), x]));
  const byKey = new Map(mine.flatMap((x) => (x.starterKey ? [[x.starterKey, x] as const] : [])));
  for (const c of candidates) {
    const hit = byName.get(c);
    if (hit) return { mine: hit };
  }
  for (const c of candidates) {
    const key = catalogKeyOf(c);
    const hit = key ? byKey.get(key) : undefined;
    if (hit) return { mine: hit };
  }
  // Début de nom unique chez le coach : « presse » → « Presse à cuisses ».
  const starts = mine.filter((x) => { const f = foldText(x.name); return f.startsWith(`${n} `) || f.startsWith(`${singular(n)} `); });
  if (starts.length === 1) return { mine: starts[0]! };
  if (starts.length > 1) return {};
  for (const c of candidates) {
    const cat = catalogByName(c);
    if (cat) return { catalog: cat };
  }
  const catStarts = catalogStarts(n).length ? catalogStarts(n) : catalogStarts(singular(n));
  if (catStarts.length === 1) return { catalog: catStarts[0]! };
  return {};
}

/** Relie les exercices d’une structure à ceux du coach (nom du coach gardé) ; les autres ne bougent pas. */
export function linkExercisesToMine(blocks: Block[], mine: readonly MineExercise[]): Block[] {
  if (!mine.length) return blocks;
  const fix = (b: Block): Block => {
    if (b.type === 'repeat') return { ...b, steps: b.steps.map(fix) };
    if (!b.exercise || b.exercise.id) return b;
    const m = matchExercise(b.exercise.name, mine).mine;
    return m ? { ...b, exercise: { id: m.id, name: m.name } } : b;
  };
  return blocks.map(fix);
}

/** Les exercices écrits qui restent sans équivalent chez le coach mais que CoachOS connaît : à ranger, sans doublon. */
export function catalogToShelve(blocks: Block[], mine: readonly MineExercise[]): { written: string; key: string; name: string; muscle: Muscle }[] {
  const out = new Map<string, { written: string; key: string; name: string; muscle: Muscle }>();
  const walk = (b: Block) => {
    if (b.type === 'repeat') { b.steps.forEach(walk); return; }
    if (!b.exercise || b.exercise.id) return;
    const m = matchExercise(b.exercise.name, mine);
    if (!m.mine && m.catalog && !out.has(m.catalog.key)) out.set(m.catalog.key, { written: b.exercise.name, ...m.catalog });
  };
  blocks.forEach(walk);
  return [...out.values()];
}
