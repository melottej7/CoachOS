import type { TemplateLevel } from './library';
import type { Sport } from './sports';

/**
 * Décision 2026-12-09-programmes-coachos-x10 · Le catalogue des programmes CoachOS passe de 19 à plus de 200. Un coach ne
 * cherche pas « un 10 km » mais « un 10 km pour un élève intermédiaire, libre trois jours, course dans 12 semaines ». Chaque
 * programme est donc construit comme le ferait un entraîneur, à partir de règles et non recopié :
 * - les phases s’enchaînent : base, développement, spécifique (allure de l’objectif), puis affûtage avant une course ;
 * - une semaine plus légère toutes les quatre semaines, jamais juste avant l’affûtage ;
 * - un test au départ (VMA, FTP, CSS, WOD de référence) pour régler les zones, et au besoin un second test à la fin ;
 * - les séances d’un rôle (qualité, sortie longue, force…) tournent et montent en difficulté d’une semaine à l’autre.
 * Les identifiants restent stables : ne jamais renommer un programme, les copies des coachs s’y réfèrent.
 */

export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export interface WeekDef { focus: string; days: [Day, string][] }
export interface ProgramDef {
  /** Identifiant stable, sans le préfixe « coachos-prog- ». */
  id: string;
  sport: Sport;
  level: TemplateLevel;
  /** Objectif, pour le filtre de la bibliothèque : « 10 km », « Force », « Premier Hyrox »… */
  goal: string;
  title: string;
  summary: string;
  notes: string;
  weeks: WeekDef[];
}

export const LEGERE = 'Semaine plus légère : moins de séances pour assimiler';
const LUN = 0, MAR = 1, MER = 2, JEU = 3, VEN = 4, SAM = 5, DIM = 6;
type L = 'b' | 'i' | 'a';
const LEVEL: Record<L, TemplateLevel> = { b: 'beginner', i: 'intermediate', a: 'advanced' };
const LEVEL_WORD: Record<L, string> = { b: 'débutant', i: 'intermédiaire', a: 'confirmé' };

// ——— Le moteur ———

type Phase = 'base' | 'build' | 'spec';
/** Une liste qui tourne ; `{ up }` monte d’un cran à chaque semaine et s’arrête au dernier. */
type Pool = string[] | { up: string[] };
type RolePools = Partial<Record<Phase | 'light' | 'taper', Pool>>;
interface Gen {
  id: string; sport: Sport; level: L; goal: string; title: string; summary: string; notes: string;
  weeks: number;
  /** Jours de la semaine courante et rôle de chacun. */
  slots: [Day, string][];
  pools: Record<string, RolePools>;
  focus: { base: string; build: string; spec: string; last?: string };
  /** Part de la base et du développement (le reste est spécifique). */
  split?: [number, number];
  /** Semaine 1 : le test remplace la séance de ce rôle. */
  test?: { role: string; session: string; focus: string };
  /** Dernière semaine : semaine allégée terminée par un test (programmes sans course). */
  endTest?: { role: string; session: string; focus: string };
  /** Rôles retirés des semaines plus légères ; sinon une séance sur deux est gardée. */
  lightDrop?: string[];
  /** Course au bout : semaines d’affûtage avant la semaine de course, et cette dernière semaine. */
  taper?: { weeks: number; drop: string[]; focus: string };
  final?: { focus: string; days: [Day, string][] };
  /** Dernier gros bloc avant l’affûtage : cette séance remplace celle du rôle (simulation de course). */
  lastSwap?: { role: string; session: string };
}

const pick = (pool: Pool, n: number): string => (Array.isArray(pool) ? pool[n % pool.length]! : pool.up[Math.min(n, pool.up.length - 1)]!);
const poolOf = (p: RolePools | undefined, phase: Phase | 'light' | 'taper'): Pool | undefined => {
  if (!p) return undefined;
  const order: (Phase | 'light' | 'taper')[] =
    phase === 'taper' ? ['taper', 'spec', 'build', 'base'] : phase === 'light' ? ['light', 'base'] : phase === 'spec' ? ['spec', 'build', 'base'] : phase === 'build' ? ['build', 'base'] : ['base'];
  for (const k of order) if (p[k]) return p[k];
  return undefined;
};

function generate(g: Gen): ProgramDef {
  const n = g.weeks;
  const finalWeeks = g.final ? 1 : g.endTest ? 1 : 0;
  const taperWeeks = g.taper?.weeks ?? 0;
  const body = n - finalWeeks - taperWeeks; // semaines avant l’affûtage
  const isLight = (w: number) => n >= 7 && (w + 1) % 4 === 0 && w < body - 1 && w > 0;
  const working = [...Array(body).keys()].filter((w) => !isLight(w) && !(g.test && w === 0));
  const [pb, pd] = g.split ?? (n >= 10 ? [0.35, 0.35] : [0.4, 0.35]);
  const phaseOf = (w: number): Phase => {
    const j = working.indexOf(w);
    const k = j < 0 ? Math.max(0, working.filter((x) => x < w).length - 1) : j;
    const f = working.length ? k / working.length : 0;
    return f < pb ? 'base' : f < pb + pd ? 'build' : 'spec';
  };
  // Un compteur par liste : deux rôles qui partagent la même liste (A, B, A puis B, A, B) la suivent dans l’ordre.
  // Une séance déjà prévue dans la semaine cède sa place à la suivante de la liste, si la liste en a une autre.
  const counters = new Map<Pool, number>();
  let used = new Set<string>();
  const take = (role: string, phase: Phase | 'light' | 'taper'): string | null => {
    const pool = poolOf(g.pools[role], phase);
    if (!pool) return null;
    const c = counters.get(pool) ?? 0;
    let sid: string;
    if (Array.isArray(pool)) {
      let t = 0;
      while (t < pool.length && used.has(pick(pool, c + t))) t++;
      if (t === pool.length) t = 0;
      counters.set(pool, c + t + 1);
      sid = pick(pool, c + t);
    } else {
      // Liste qui monte : si le cran du jour est déjà pris, le cran au-dessus, sinon celui d’en dessous.
      const i = Math.min(c, pool.up.length - 1);
      const order = [i, ...pool.up.keys()].filter((k) => k > i).concat([...pool.up.keys()].filter((k) => k < i).reverse());
      sid = pool.up[[i, ...order].find((k) => !used.has(pool.up[k]!)) ?? i]!;
      counters.set(pool, c + 1);
    }
    used.add(sid);
    return sid;
  };
  const weeks: WeekDef[] = [];
  for (let w = 0; w < n; w++) {
    used = new Set();
    if (w >= body + taperWeeks) {
      if (g.final) { weeks.push({ focus: g.final.focus, days: g.final.days }); continue; }
      const e = g.endTest!;
      const kept = g.slots.filter(([, r]) => !(g.lightDrop ?? []).includes(r) || r === e.role);
      const days = (g.lightDrop ? kept : spaced(g.slots, e.role)).map(([d, r]) => [d, r === e.role ? e.session : take(r, 'light')] as [Day, string | null]);
      weeks.push({ focus: e.focus, days: days.filter((x): x is [Day, string] => Boolean(x[1])) });
      continue;
    }
    if (w >= body) {
      const t = g.taper!;
      const days = g.slots.filter(([, r]) => !t.drop.includes(r)).map(([d, r]) => [d, take(r, 'taper')] as [Day, string | null]);
      weeks.push({ focus: t.focus, days: days.filter((x): x is [Day, string] => Boolean(x[1])) });
      continue;
    }
    if (isLight(w)) {
      const kept = g.lightDrop ? g.slots.filter(([, r]) => !g.lightDrop!.includes(r)) : spaced(g.slots);
      const days = kept.map(([d, r]) => [d, take(r, 'light')] as [Day, string | null]);
      weeks.push({ focus: LEGERE, days: days.filter((x): x is [Day, string] => Boolean(x[1])) });
      continue;
    }
    if (g.test && w === 0) {
      const days = g.slots.map(([d, r]) => [d, r === g.test!.role ? g.test!.session : take(r, 'base')] as [Day, string | null]);
      weeks.push({ focus: g.test.focus, days: days.filter((x): x is [Day, string] => Boolean(x[1])) });
      continue;
    }
    const phase = phaseOf(w);
    const isLast = Boolean(g.focus.last) && w === body - 1 && phase === 'spec';
    if (isLast && g.lastSwap) used.add(g.lastSwap.session);
    const days = g.slots.map(([d, r]) => [d, isLast && g.lastSwap?.role === r ? g.lastSwap.session : take(r, phase)] as [Day, string | null]);
    weeks.push({ focus: isLast ? g.focus.last! : g.focus[phase], days: days.filter((x): x is [Day, string] => Boolean(x[1])) });
  }
  return { id: g.id, sport: g.sport, level: LEVEL[g.level], goal: g.goal, title: g.title, summary: g.summary, notes: g.notes, weeks };
}

/** Semaine allégée sans rôle à retirer : une séance sur deux, bien réparties (au moins une ; `keep` toujours gardé). */
function spaced(slots: [Day, string][], keep?: string): [Day, string][] {
  const k = Math.max(1, Math.ceil(slots.length / 2));
  const step = slots.length / k;
  const out = [...Array(k).keys()].map((i) => slots[Math.floor(i * step)]!);
  if (keep && !out.some(([, r]) => r === keep)) {
    const s = slots.find(([, r]) => r === keep)!;
    out[out.length - 1] = s;
  }
  return out.sort((a, b) => a[0] - b[0]);
}

const byLevel = <T,>(l: L, v: Record<L, T>): T => v[l];
const WORDS = ['Zéro', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept'];
/** « Trois séances », en tête de phrase. */
const plural = (n: number, one: string, many: string) => `${WORDS[n] ?? n} ${n > 1 ? many : one}`;

// ——— Course à pied ———

type RunGoal = '5k' | '10k' | 'semi' | 'marathon';
const RUN_GOAL: Record<RunGoal, { label: string; title: string; race: string }> = {
  '5k': { label: '5 km', title: '5 km', race: 'Le 5 km' },
  '10k': { label: '10 km', title: '10 km', race: 'Le 10 km' },
  semi: { label: 'Semi-marathon', title: 'Semi-marathon', race: 'Le semi' },
  marathon: { label: 'Marathon', title: 'Marathon', race: 'Le marathon' },
};
const RUN_SLOTS: Record<number, [Day, string][]> = {
  3: [[MAR, 'q1'], [JEU, 'q2'], [DIM, 'long']],
  4: [[MAR, 'q1'], [JEU, 'easy'], [SAM, 'q2'], [DIM, 'long']],
  5: [[MAR, 'q1'], [MER, 'easy'], [JEU, 'q2'], [SAM, 'recup'], [DIM, 'long']],
  6: [[LUN, 'recup'], [MAR, 'q1'], [MER, 'easy'], [JEU, 'q2'], [SAM, 'easy2'], [DIM, 'long']],
};

function runPools(goal: RunGoal, l: L): Record<string, RolePools> {
  const q1: RolePools = {
    base: byLevel(l, { b: ['course-cotes-d', 'course-gammes-d'], i: ['course-cotes-courtes', 'course-vma-30-30', 'course-fartlek'], a: ['course-cotes-longues', 'course-vma-30-30', 'course-fartlek'] }),
    build: byLevel(l, { b: ['course-vma-30-30', 'course-cotes-d'], i: ['course-vma-400', 'course-vma-30-30', 'course-vma-1000'], a: ['course-vma-400', 'course-vma-pyramide', 'course-vma-45-15', 'course-vma-1000'] }),
    spec: goal === '5k' || goal === '10k'
      ? byLevel(l, { b: ['course-vma-30-30', 'course-cotes-d'], i: ['course-vma-1000', 'course-vma-400'], a: ['course-vma-1000', 'course-vma-pyramide', 'course-vma-45-15'] })
      : byLevel(l, { b: ['course-cotes-d', 'course-vma-30-30'], i: ['course-vma-1000', 'course-cotes-courtes'], a: ['course-vma-pyramide', 'course-cotes-longues', 'course-vma-1000'] }),
    light: byLevel(l, { b: ['course-gammes-d'], i: ['course-fartlek'], a: ['course-fartlek'] }),
    taper: byLevel(l, { b: ['course-tempo-d'], i: ['course-vma-30-30'], a: ['course-vma-30-30'] }),
  };
  const allure: Record<RunGoal, Record<L, string[]>> = {
    '5k': { b: ['course-tempo-d', 'course-vma-30-30'], i: ['course-tempo-20', 'course-seuil-3x8'], a: ['course-seuil-1000', 'course-tempo-20'] },
    '10k': { b: ['course-allure-10k', 'course-tempo-d'], i: ['course-allure-10k', 'course-tempo-20'], a: ['course-allure-10k', 'course-seuil-1000'] },
    semi: { b: ['course-allure-semi', 'course-tempo-d'], i: ['course-allure-semi', 'course-seuil-2x15'], a: ['course-allure-semi', 'course-seuil-2x15', 'course-seuil-1000'] },
    marathon: { b: ['course-allure-marathon', 'course-tempo-d'], i: ['course-allure-marathon', 'course-seuil-2x15'], a: ['course-allure-marathon', 'course-seuil-1000', 'course-allure-marathon', 'course-seuil-2x15'] },
  };
  const q2: RolePools = {
    base: byLevel(l, { b: ['course-tempo-d', 'course-footing-40'], i: ['course-seuil-3x8', 'course-tempo-20'], a: ['course-tempo-20', 'course-seuil-2x15'] }),
    build: byLevel(l, { b: ['course-tempo-d'], i: ['course-seuil-3x8', 'course-tempo-20', 'course-seuil-2x15'], a: ['course-seuil-2x15', 'course-seuil-1000', 'course-tempo-20'] }),
    spec: allure[goal][l],
    taper: [allure[goal][l][0]!],
  };
  const longs: Record<RunGoal, Record<L, RolePools>> = {
    '5k': { b: { base: { up: ['course-footing-40', 'course-sl-1h'] }, light: ['course-footing-40'] }, i: { base: ['course-sl-1h'], build: ['course-sl-1h', 'course-footing-progressif'], light: ['course-footing-40'] }, a: { base: ['course-sl-1h'], build: ['course-sl-1h', 'course-footing-vallonne'], light: ['course-footing-40'] } },
    '10k': { b: { base: ['course-sl-1h'], light: ['course-footing-40'] }, i: { base: ['course-sl-1h'], build: ['course-sl-1h', 'course-footing-progressif'], spec: ['course-sl-1h', 'course-sl-1h30'], light: ['course-footing-40'] }, a: { base: ['course-sl-1h'], build: ['course-sl-1h30', 'course-footing-vallonne'], spec: ['course-sl-1h30', 'course-sl-1h'], light: ['course-sl-1h'] } },
    semi: { b: { base: { up: ['course-sl-1h', 'course-sl-1h30'] }, light: ['course-sl-1h'] }, i: { base: { up: ['course-sl-1h', 'course-sl-1h30'] }, build: ['course-sl-1h30', 'course-footing-progressif'], spec: ['course-sl-1h30', 'course-sl-progressive'], light: ['course-sl-1h'] }, a: { base: ['course-sl-1h30'], build: ['course-sl-progressive', 'course-sl-1h30'], spec: ['course-sl-progressive', 'course-sl-1h30'], light: ['course-sl-1h'] } },
    marathon: {
      b: { base: { up: ['course-sl-1h', 'course-sl-1h30'] }, build: { up: ['course-sl-1h30', 'course-sl-progressive', 'course-sl-2h15'] }, spec: ['course-sl-marathon', 'course-sl-2h15'], light: ['course-sl-1h'], taper: ['course-sl-1h'] },
      i: { base: { up: ['course-sl-1h30', 'course-sl-progressive'] }, build: { up: ['course-sl-progressive', 'course-sl-2h15'] }, spec: ['course-sl-marathon', 'course-sl-2h15', 'course-sl-marathon-long'], light: ['course-sl-1h'], taper: ['course-sl-1h30'] },
      a: { base: ['course-sl-1h30', 'course-sl-progressive'], build: ['course-sl-2h15', 'course-sl-progressive'], spec: ['course-sl-marathon', 'course-sl-marathon-long', 'course-sl-2h15'], light: ['course-sl-1h30'], taper: ['course-sl-1h30'] },
    },
  };
  return {
    q1, q2,
    easy: byLevel<RolePools>(l, { b: { base: ['course-footing-40', 'course-gammes-d'] }, i: { base: ['course-footing-40', 'course-footing-lignes', 'course-gammes-i'] }, a: { base: ['course-footing-vallonne', 'course-footing-lignes', 'course-gammes-i'] } }),
    easy2: { base: ['course-footing-progressif', 'course-footing-40'] },
    recup: { base: ['course-recup'] },
    long: longs[goal][l],
  };
}

function runPlan(goal: RunGoal, l: L, freq: number, weeks: number): Gen {
  const G = RUN_GOAL[goal];
  const marathon = goal === 'marathon';
  const taperWeeks = marathon || (goal === 'semi' && weeks >= 14) ? 1 : 0;
  const finalDays: [Day, string][] = freq <= 3
    ? [[MAR, byLevel(l, { b: 'course-tempo-d', i: 'course-vma-30-30', a: 'course-vma-30-30' })], [SAM, 'course-veille']]
    : [[MAR, byLevel(l, { b: 'course-tempo-d', i: 'course-vma-30-30', a: 'course-seuil-3x8' })], [JEU, 'course-footing-40'], [SAM, 'course-veille']];
  const longMax: Record<RunGoal, Record<L, string>> = {
    '5k': { b: '1 h', i: '1 h', a: '1 h' }, '10k': { b: '1 h', i: '1 h 30', a: '1 h 30' },
    semi: { b: '1 h 30', i: '1 h 40', a: '1 h 40' }, marathon: { b: '2 h 15', i: '2 h 20', a: '2 h 20' },
  };
  const who = byLevel(l, {
    b: goal === '5k' ? 'Pour qui court déjà 30 minutes sans s’arrêter.' : goal === '10k' ? 'Pour qui court déjà 45 minutes, trois fois par semaine.' : goal === 'semi' ? 'Pour qui a déjà couru un 10 km.' : 'Pour qui a déjà couru un semi et court quatre fois par semaine.',
    i: 'Pour un coureur régulier qui veut un chrono.',
    a: 'Pour un coureur entraîné, habitué au fractionné.',
  });
  const summary = `${plural(freq, 'séance', 'séances')} par semaine. ${who} ${l === 'b' ? 'Premiers efforts soutenus' : 'Test de VMA au départ, puis VMA et seuil'}, allure ${G.label === 'Semi-marathon' ? 'semi' : G.label === 'Marathon' ? 'marathon' : G.label} dans la phase spécifique, sortie longue jusqu’à ${longMax[goal][l]}. ${marathon ? 'Deux semaines d’affûtage.' : 'Affûtage la dernière semaine.'}`;
  const notes = [
    l === 'b' ? 'Cours tes footings si lentement que tu pourrais parler.' : 'Le test de la semaine 1 règle tes allures : saisis ta VMA dans « Mes zones ».',
    freq >= 5 ? 'Les footings et la récupération restent faciles : la qualité, c’est mardi et jeudi.' : 'La qualité est en semaine, la sortie longue le dimanche, toujours en aisance.',
    marathon ? 'Teste boisson et gels en sortie longue, jamais de nouveauté le jour J.' : 'Une séance trop dure se refait avant d’avancer.',
    `${G.race} se court le dimanche de la semaine ${weeks}.`,
  ].join(' ');
  return {
    id: `course-${goal}-${l}${freq}-${weeks}`, sport: 'running', level: l, goal: G.label,
    title: `${G.title} en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary, notes, weeks,
    slots: RUN_SLOTS[freq]!, pools: runPools(goal, l),
    focus: { base: 'Construire la base', build: 'Développer la VMA et le seuil', spec: `Allure ${goal === 'semi' ? 'semi' : goal === 'marathon' ? 'marathon' : G.label}`, last: 'Dernier gros bloc' },
    split: goal === '5k' ? [0.3, 0.4] : [0.35, 0.35],
    test: l === 'b' ? undefined : { role: 'q1', session: 'course-test-vma', focus: 'Mesurer sa VMA' },
    lightDrop: ['q2'],
    taper: taperWeeks ? { weeks: taperWeeks, drop: ['easy', 'easy2', 'recup'], focus: 'Affûtage : on réduit le volume' } : undefined,
    final: { focus: marathon ? 'Semaine du marathon' : 'Affûtage : moins de volume, des jambes vives', days: finalDays },
  };
}

function runExtras(): Gen[] {
  return [
    {
      id: 'course-reprise-b3-6', sport: 'running', level: 'b', goal: 'Débuter', weeks: 6,
      title: 'Reprendre la course en 6 semaines', summary: 'Trois séances par semaine après une pause de plusieurs mois : marche-course d’abord, puis footings et premières gammes. On retrouve 40 minutes de footing.',
      notes: 'Trois séances par semaine, jamais deux jours de suite. Reprendre, c’est accepter d’aller lentement : tu dois pouvoir parler. Une douleur qui revient d’une séance à l’autre : arrête et préviens ton coach.',
      slots: [[LUN, 'a'], [MER, 'b'], [SAM, 'c']],
      pools: { a: { base: { up: ['course-marche-course-2', 'course-marche-course-3'] }, build: { up: ['course-marche-course-4', 'course-30-min'] } }, b: { base: { up: ['course-marche-course-3', 'course-marche-course-4'] }, build: ['course-gammes-d'] }, c: { base: { up: ['course-marche-course-4', 'course-30-min'] }, build: { up: ['course-30-min', 'course-footing-40'] } } },
      focus: { base: 'Retrouver le geste', build: 'Courir en continu', spec: 'Courir en continu' },
    },
    {
      id: 'course-1h-b3-10', sport: 'running', level: 'b', goal: 'Débuter', weeks: 10,
      title: 'Courir 1 heure en 10 semaines', summary: 'Trois séances par semaine pour passer de 30 minutes à 1 heure : un footing, une séance de gammes ou de côtes, et une sortie qui s’allonge chaque semaine.',
      notes: 'Pour qui court déjà 30 minutes. Trois séances par semaine ; la sortie du dimanche grandit doucement, jamais plus de 10 minutes d’une semaine à l’autre. Toujours à une allure où tu peux parler.',
      slots: [[MAR, 'easy'], [JEU, 'q'], [DIM, 'long']],
      pools: { easy: { base: ['course-30-min', 'course-footing-40'], build: ['course-footing-40'] }, q: { base: ['course-gammes-d', 'course-cotes-d'], spec: ['course-tempo-d', 'course-gammes-d'] }, long: { base: { up: ['course-30-min', 'course-footing-40'] }, build: { up: ['course-footing-40', 'course-sl-1h'] }, spec: ['course-sl-1h'], light: ['course-footing-40'] } },
      focus: { base: 'Courir plus souvent', build: 'Allonger la sortie', spec: 'Tenir 1 heure' },
    },
    ...(['i', 'a'] as L[]).map((l): Gen => ({
      id: `course-vma-${l}${l === 'i' ? 3 : 4}-6`, sport: 'running', level: l, goal: 'VMA et entretien', weeks: 6,
      title: `Gagner en VMA en 6 semaines · ${LEVEL_WORD[l]}`,
      summary: `${l === 'i' ? 'Trois' : 'Quatre'} séances par semaine, hors période de course : deux séances de VMA courtes puis longues, footings et sortie longue. Test de VMA au départ et à la fin pour mesurer le gain.`,
      notes: 'Le test de la semaine 1 règle tes allures : saisis ta VMA dans « Mes zones ». Récupère bien entre les répétitions, c’est la qualité qui compte. Refais le test en semaine 6 et mets ta VMA à jour.',
      slots: l === 'i' ? [[MAR, 'q1'], [JEU, 'q2'], [DIM, 'long']] : [[MAR, 'q1'], [JEU, 'easy'], [SAM, 'q2'], [DIM, 'long']],
      pools: {
        q1: { base: l === 'i' ? ['course-vma-30-30', 'course-vma-400'] : ['course-vma-45-15', 'course-vma-400'], build: l === 'i' ? ['course-vma-400', 'course-vma-1000'] : ['course-vma-pyramide', 'course-vma-1000'], light: ['course-fartlek'] },
        q2: { base: l === 'i' ? ['course-cotes-courtes', 'course-fartlek'] : ['course-cotes-longues', 'course-vma-30-30'], build: l === 'i' ? ['course-cotes-courtes', 'course-vma-30-30'] : ['course-cotes-longues', 'course-seuil-1000'] },
        easy: { base: ['course-footing-lignes', 'course-gammes-i'] },
        long: { base: ['course-sl-1h'], light: ['course-footing-40'] },
      },
      focus: { base: 'VMA courte', build: 'VMA longue', spec: 'VMA longue' },
      test: { role: 'q1', session: 'course-test-vma', focus: 'Mesurer sa VMA' },
      endTest: { role: 'q1', session: 'course-test-vma', focus: 'Nouveau test de VMA' },
    })),
    ...(['i', 'a'] as L[]).map((l): Gen => ({
      id: `course-entretien-${l}${l === 'i' ? 3 : 4}-8`, sport: 'running', level: l, goal: 'VMA et entretien', weeks: 8,
      title: `Garder la forme hors saison en 8 semaines · ${LEVEL_WORD[l]}`,
      summary: `${l === 'i' ? 'Trois' : 'Quatre'} séances par semaine entre deux objectifs : beaucoup d’endurance, des côtes et du fartlek pour la force, un test 5 km à la fin pour repartir sur de bonnes bases.`,
      notes: 'Une période sans pression : la plupart des séances sont faciles, une seule est soutenue. Varie les terrains. Le 5 km de la dernière semaine sert de repère pour la prochaine préparation.',
      slots: l === 'i' ? [[MAR, 'q1'], [JEU, 'easy'], [DIM, 'long']] : [[MAR, 'q1'], [JEU, 'easy'], [SAM, 'q2'], [DIM, 'long']],
      pools: {
        q1: { base: l === 'i' ? ['course-cotes-courtes', 'course-fartlek'] : ['course-cotes-longues', 'course-fartlek'], build: l === 'i' ? ['course-fartlek', 'course-vma-30-30'] : ['course-vma-45-15', 'course-fartlek'], light: ['course-gammes-i'] },
        q2: { base: ['course-gammes-i', 'course-footing-progressif'] },
        easy: { base: ['course-footing-40', 'course-footing-lignes'] },
        long: { base: l === 'i' ? ['course-sl-1h', 'course-footing-vallonne'] : ['course-sl-1h30', 'course-footing-vallonne'], light: ['course-footing-40'] },
      },
      focus: { base: 'Endurance et force', build: 'Retrouver du rythme', spec: 'Retrouver du rythme' },
      endTest: { role: 'q1', session: 'course-test-5k', focus: 'Test 5 km : ton repère' },
    })),
  ];
}

// ——— Trail ———

type TrailGoal = 'court' | 'moyen' | 'ultra';
const TRAIL_GOAL: Record<TrailGoal, { label: string; title: string }> = {
  court: { label: 'Trail court', title: 'Trail court (jusqu’à 25 km)' },
  moyen: { label: 'Trail 30 à 45 km', title: 'Trail de 30 à 45 km' },
  ultra: { label: 'Ultra-trail', title: 'Ultra-trail (50 km et plus)' },
};
function trailPlan(goal: TrailGoal, l: L, freq: number, weeks: number): Gen {
  const slots: Record<number, [Day, string][]> = {
    3: [[MAR, 'q1'], [JEU, 'easy'], [DIM, 'long']],
    4: [[MAR, 'q1'], [JEU, 'easy'], [SAM, 'q2'], [DIM, 'long']],
    5: goal === 'ultra' ? [[MAR, 'q1'], [MER, 'easy'], [JEU, 'q2'], [SAM, 'long2'], [DIM, 'long']] : [[MAR, 'q1'], [MER, 'easy'], [JEU, 'q2'], [SAM, 'recup'], [DIM, 'long']],
  };
  const long: Record<TrailGoal, RolePools> = {
    court: { base: { up: byLevel(l, { b: ['trail-decouverte', 'trail-rando-course'], i: ['trail-rando-course', 'trail-longue-2h'], a: ['trail-longue-2h'] }) }, spec: byLevel(l, { b: ['trail-rando-course'], i: ['trail-longue-2h', 'trail-rando-course'], a: ['trail-longue-2h'] }), light: ['trail-decouverte'] },
    moyen: { base: { up: ['trail-rando-course', 'trail-longue-2h'] }, build: ['trail-longue-2h'], spec: byLevel(l, { b: ['trail-longue-2h'], i: ['trail-longue-2h', 'trail-longue-3h30'], a: ['trail-longue-3h30', 'trail-longue-2h'] }), light: ['trail-rando-course'], taper: ['trail-rando-course'] },
    ultra: { base: ['trail-longue-2h'], build: ['trail-longue-2h', 'trail-longue-3h30'], spec: ['trail-longue-3h30'], light: ['trail-rando-course'], taper: ['trail-longue-2h'] },
  };
  const pools: Record<string, RolePools> = {
    q1: {
      base: byLevel(l, { b: ['trail-cotes-courtes', 'course-cotes-d'], i: ['trail-cotes-courtes', 'course-vma-30-30', 'course-cotes-courtes'], a: ['trail-cotes-longues', 'course-vma-45-15', 'course-cotes-longues'] }),
      build: byLevel(l, { b: ['trail-cotes-courtes', 'course-vma-30-30'], i: ['trail-cotes-longues', 'course-vma-400', 'trail-seuil-montee'], a: ['trail-montee-batons', 'trail-cotes-longues', 'course-vma-pyramide'] }),
      spec: byLevel(l, { b: ['trail-cotes-courtes', 'trail-seuil-montee'], i: ['trail-seuil-montee', 'trail-cotes-longues'], a: ['trail-montee-batons', 'trail-montee-descente', 'trail-seuil-montee'] }),
      light: ['course-fartlek'], taper: ['trail-cotes-courtes'],
    },
    q2: {
      base: byLevel(l, { b: ['course-tempo-d'], i: ['course-seuil-3x8', 'trail-descente'], a: ['course-seuil-2x15', 'trail-descente'] }),
      build: byLevel(l, { b: ['trail-descente', 'course-tempo-d'], i: ['trail-descente', 'course-tempo-20'], a: ['trail-fartlek', 'trail-montee-descente', 'course-seuil-1000'] }),
      spec: byLevel(l, { b: ['trail-descente'], i: ['trail-descente', 'trail-seuil-montee'], a: ['trail-montee-descente', 'trail-fartlek'] }),
    },
    easy: { base: byLevel(l, { b: ['course-footing-40'], i: ['course-footing-lignes', 'course-footing-vallonne'], a: ['course-footing-vallonne', 'course-footing-progressif'] }) },
    recup: { base: ['course-recup'] },
    long2: { base: ['course-footing-vallonne'], spec: ['trail-rando-course', 'course-footing-vallonne'] },
    long: long[goal],
  };
  const G = TRAIL_GOAL[goal];
  const maxLong = goal === 'court' ? (l === 'b' ? '1 h 15' : '2 h') : goal === 'moyen' ? (l === 'b' ? '2 h' : '3 h 30') : '3 h 30, enchaînée avec une sortie la veille';
  return {
    id: `trail-${goal}-${l}${freq}-${weeks}`, sport: 'trail', level: l, goal: G.label,
    title: `${G.title} en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine : côtes et montées, technique de descente, footings et sortie longue en nature jusqu’à ${maxLong}. ${goal === 'court' ? 'Affûtage la dernière semaine.' : 'Deux semaines d’affûtage.'}`,
    notes: [
      l === 'b' ? 'Marche dans les montées raides : c’est ce que font les meilleurs.' : 'Le test de la semaine 1 règle tes allures de course : saisis ta VMA dans « Mes zones ».',
      goal === 'court' ? 'Prends tes chaussures de trail pour les sorties en nature.' : 'Teste en sortie longue ton sac, tes bâtons, ta boisson et ce que tu manges : rien de nouveau le jour de course.',
      `La course est le dimanche de la semaine ${weeks}.`,
    ].join(' '),
    weeks, slots: slots[freq]!, pools,
    focus: { base: 'Construire l’endurance en nature', build: 'Monter fort, descendre vite', spec: 'Spécifique : le terrain de la course', last: 'Dernier gros bloc' },
    test: l === 'b' ? undefined : { role: 'q1', session: 'course-test-vma', focus: 'Mesurer sa VMA' },
    lightDrop: freq === 3 ? ['easy'] : ['q2', 'long2'],
    taper: goal === 'court' ? undefined : { weeks: 1, drop: ['easy', 'recup', 'long2'], focus: 'Affûtage : on réduit le volume' },
    final: { focus: 'Semaine de course : frais pour le jour J', days: freq <= 3 ? [[MAR, 'trail-cotes-courtes'], [SAM, 'course-veille']] : [[MAR, 'trail-cotes-courtes'], [JEU, 'course-footing-40'], [SAM, 'course-veille']] },
  };
}

// ——— Vélo ———

type BikeGoal = 'debuter' | 'ftp' | 'cyclo';
function bikePlan(goal: BikeGoal, l: L, freq: number, weeks: number): Gen {
  const slots: Record<number, [Day, string][]> = {
    3: [[MAR, 'q1'], [JEU, 'q2'], [DIM, 'long']],
    4: [[MAR, 'q1'], [JEU, 'easy'], [SAM, 'q2'], [DIM, 'long']],
    5: [[MAR, 'q1'], [MER, 'easy'], [JEU, 'q2'], [SAM, 'recup'], [DIM, 'long']],
  };
  const pools: Record<string, RolePools> = {
    q1: {
      base: byLevel(l, { b: ['velo-velocite', 'velo-tempo-d'], i: ['velo-sweet-spot', 'velo-force-cote', 'velo-velocite'], a: ['velo-sweet-spot', 'velo-force-cote', 'velo-sprints'] }),
      build: byLevel(l, { b: ['velo-tempo-d', 'velo-velocite'], i: ['velo-seuil-2x15', 'velo-pma-5x3', 'velo-sweet-spot'], a: ['velo-over-under', 'velo-pma-30-15', 'velo-seuil-2x15'] }),
      spec: goal === 'cyclo'
        ? byLevel(l, { b: ['velo-tempo-d', 'velo-force-cote'], i: ['velo-force-cote', 'velo-seuil-2x15'], a: ['velo-over-under', 'velo-force-cote'] })
        : byLevel(l, { b: ['velo-tempo-d', 'velo-sweet-spot'], i: ['velo-seuil-2x15', 'velo-pma-5x3'], a: ['velo-over-under', 'velo-pma-30-15'] }),
      light: ['velo-velocite'], taper: ['velo-tempo-d'],
    },
    q2: {
      base: byLevel(l, { b: ['velo-ef-1h'], i: ['velo-tempo-d', 'velo-velocite'], a: ['velo-tempo-d', 'velo-sweet-spot'] }),
      build: byLevel(l, { b: ['velo-velocite', 'velo-ef-1h'], i: ['velo-force-cote', 'velo-sweet-spot'], a: ['velo-pma-5x3', 'velo-sweet-spot', 'velo-sprints'] }),
      spec: goal === 'cyclo' ? byLevel(l, { b: ['velo-sweet-spot', 'velo-ef-1h'], i: ['velo-sweet-spot', 'velo-force-cote'], a: ['velo-sweet-spot', 'velo-sprints'] }) : byLevel(l, { b: ['velo-velocite'], i: ['velo-pma-5x3', 'velo-sweet-spot'], a: ['velo-pma-5x3', 'velo-sprints'] }),
    },
    easy: { base: ['velo-ef-1h'] },
    recup: { base: ['velo-recup'] },
    long: {
      base: { up: byLevel(l, { b: ['velo-ef-1h', 'velo-ef-2h'], i: ['velo-ef-2h'], a: ['velo-ef-2h'] }) },
      spec: goal === 'cyclo' && l !== 'b' ? ['velo-longue-tempo', 'velo-ef-2h'] : ['velo-ef-2h'],
      light: ['velo-ef-1h'], taper: ['velo-ef-2h'],
    },
  };
  const titles: Record<BikeGoal, string> = { debuter: 'Débuter le vélo', ftp: 'Gagner en puissance (FTP)', cyclo: 'Préparer une cyclosportive' };
  const labels: Record<BikeGoal, string> = { debuter: 'Débuter', ftp: 'FTP', cyclo: 'Cyclosportive' };
  const base = {
    id: `velo-${goal}-${l}${freq}-${weeks}`, sport: 'cycling' as Sport, level: l, goal: labels[goal],
    title: goal === 'debuter' ? `${titles[goal]} en ${weeks} semaines · ${freq} sorties` : `${titles[goal]} en ${weeks} semaines · ${freq} sorties, ${LEVEL_WORD[l]}`,
    weeks, slots: slots[freq]!, pools, lightDrop: ['q2'],
  };
  if (goal === 'debuter') return {
    ...base, summary: `${plural(freq, 'sortie', 'sorties')} par semaine pour rouler plus longtemps sans s’épuiser : vélocité, premiers blocs tempo et une sortie qui passe d’1 à 2 heures.`,
    notes: 'Roule surtout à une allure où tu peux parler. Mouline : mieux vaut tourner les jambes vite qu’appuyer fort. Casque toujours, et de quoi boire et manger dès que la sortie dépasse une heure.',
    focus: { base: 'Rouler régulièrement', build: 'Premiers efforts soutenus', spec: 'Allonger la sortie' },
  };
  if (goal === 'ftp') return {
    ...base, summary: `${plural(freq, 'sortie', 'sorties')} par semaine, hors période de course : test FTP au départ et à la fin, sweet spot, seuil et PMA, une sortie longue d’endurance le dimanche.`,
    notes: 'Saisis ta FTP dans « Mes zones » après le test : tous les watts en découlent. Environ 80 % du temps reste facile. Le test de la dernière semaine mesure ton progrès : mets ta FTP à jour.',
    focus: { base: 'Tempo et endurance', build: 'Seuil et PMA', spec: 'Seuil et PMA' },
    test: { role: 'q1', session: 'velo-test-ftp', focus: 'Mesurer sa FTP' },
    endTest: { role: 'q1', session: 'velo-test-ftp', focus: 'Nouveau test FTP' },
  };
  return {
    ...base, summary: `${plural(freq, 'sortie', 'sorties')} par semaine pour une cyclosportive en fin de programme : test FTP, force en côte, seuil et sortie longue jusqu’à ${l === 'b' ? '2 h' : '3 h avec blocs tempo'}. Affûtage la dernière semaine.`,
    notes: 'Saisis ta FTP dans « Mes zones » après le test. En sortie longue, mange toutes les 30 à 45 minutes et teste ce que tu prendras le jour J. Dans les cols, monte à ton rythme, jamais au-dessus du seuil au pied.',
    focus: { base: 'Endurance et force', build: 'Seuil et côtes', spec: 'Spécifique : longues montées', last: 'Dernier gros bloc' },
    test: { role: 'q1', session: 'velo-test-ftp', focus: 'Mesurer sa FTP' },
    final: { focus: 'Semaine de la cyclosportive : frais pour le jour J', days: freq <= 3 ? [[MAR, 'velo-tempo-d'], [VEN, 'velo-recup']] : [[MAR, 'velo-tempo-d'], [JEU, 'velo-velocite'], [SAM, 'velo-recup']] },
  };
}

// ——— Natation ———

type SwimGoal = 'crawl' | '1500' | 'vitesse' | 'eau-libre';
function swimPlan(goal: SwimGoal, l: L, freq: number, weeks: number): Gen {
  const slots: Record<number, [Day, string][]> = {
    2: [[MAR, 'q1'], [SAM, 'long']],
    3: [[LUN, 'tech'], [MER, 'q1'], [SAM, 'long']],
    4: [[LUN, 'tech'], [MAR, 'q1'], [JEU, 'q2'], [SAM, 'long']],
  };
  const pools: Record<string, RolePools> = {
    tech: { base: byLevel(l, { b: ['nat-technique-crawl', 'nat-decouverte'], i: ['nat-technique-glisse', 'nat-technique-crawl'], a: ['nat-technique-glisse'] }) },
    q1: {
      base: byLevel(l, { b: ['nat-technique-crawl', 'nat-decouverte'], i: ['nat-pyramide', 'nat-endurance-i'], a: ['nat-css-10x100', 'nat-pyramide'] }),
      build: byLevel(l, { b: ['nat-technique-crawl', 'nat-endurance-d'], i: ['nat-css-10x100', 'nat-pyramide'], a: ['nat-css-200', 'nat-vitesse-100'] }),
      spec: goal === 'eau-libre' ? ['nat-eau-libre', byLevel(l, { b: 'nat-endurance-d', i: 'nat-css-10x100', a: 'nat-css-200' })]
        : goal === 'vitesse' ? byLevel(l, { b: ['nat-endurance-d'], i: ['nat-css-10x100', 'nat-vitesse-50'], a: ['nat-css-200', 'nat-vitesse-100'] })
          : byLevel(l, { b: ['nat-endurance-d', 'nat-technique-crawl'], i: ['nat-endurance-i', 'nat-css-10x100'], a: ['nat-endurance-c', 'nat-css-200'] }),
      light: byLevel(l, { b: ['nat-technique-crawl'], i: ['nat-technique-glisse'], a: ['nat-technique-glisse'] }),
    },
    q2: { base: byLevel(l, { b: ['nat-technique-crawl'], i: ['nat-vitesse-50', 'nat-technique-glisse'], a: ['nat-vitesse-100', 'nat-vitesse-50'] }), spec: goal === 'eau-libre' ? ['nat-eau-libre', 'nat-vitesse-50'] : undefined },
    long: {
      base: { up: byLevel(l, { b: ['nat-decouverte', 'nat-endurance-d'], i: ['nat-endurance-d', 'nat-endurance-i'], a: ['nat-endurance-i', 'nat-endurance-c'] }) },
      spec: byLevel(l, { b: ['nat-endurance-d'], i: goal === '1500' ? ['nat-endurance-i'] : ['nat-endurance-i', 'nat-pyramide'], a: ['nat-endurance-c', 'nat-endurance-i'] }),
      light: byLevel(l, { b: ['nat-decouverte'], i: ['nat-endurance-d'], a: ['nat-endurance-i'] }),
    },
  };
  const T: Record<SwimGoal, [string, string]> = {
    crawl: ['Apprendre le crawl', 'Apprendre à nager le crawl'], '1500': ['Endurance 1 500 m', 'Nager 1 500 m'],
    vitesse: ['Vitesse', 'Nager plus vite'], 'eau-libre': ['Eau libre', 'Préparer l’eau libre'],
  };
  const summaries: Record<SwimGoal, string> = {
    crawl: 'nager sans s’essouffler, puis équilibre, respiration et premières séries de 150 m. Pour qui sait nager mais pas encore le crawl.',
    '1500': 'technique, pyramide et séries au seuil, puis des blocs de 400 m pour tenir 1 500 m sans s’arrêter.',
    vitesse: 'séries au seuil CSS et vitesse courte. Test CSS au départ et à la fin pour mesurer le gain.',
    'eau-libre': 'séries au seuil, nage en ligne droite sans ligne d’eau, départs groupés et visée, pour un triathlon ou une traversée.',
  };
  const test = goal === 'crawl' || l === 'b' ? undefined : { role: 'q1', session: 'nat-test-css', focus: 'Mesurer sa CSS' };
  return {
    id: `nat-${goal}-${l}${freq}-${weeks}`, sport: 'swimming', level: l, goal: T[goal][0],
    title: goal === 'crawl' ? `${T[goal][1]} en ${weeks} semaines · ${freq} séances` : `${T[goal][1]} en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine : ${summaries[goal]}`,
    notes: [
      test ? 'Le test de la semaine 1 donne ta vitesse au seuil : saisis ta CSS dans « Mes zones ».' : 'Prends ton temps : la technique avant la distance.',
      'Pull-buoy, plaquettes et palmes aident à travailler un point précis ; pas plus d’un quart de la séance avec.',
      goal === 'eau-libre' ? 'En eau libre, jamais seul : nage accompagné et avec une bouée de sécurité.' : 'Un essoufflement qui ne passe pas : fais une longueur de dos ou de brasse et repars.',
    ].join(' '),
    weeks, slots: slots[freq]!, pools, lightDrop: ['q2', 'tech'],
    focus: { base: goal === 'crawl' ? 'Être à l’aise dans l’eau' : 'Technique et endurance', build: goal === 'crawl' ? 'Respirer et glisser' : 'Seuil', spec: goal === 'eau-libre' ? 'Spécifique eau libre' : goal === 'crawl' ? 'Nager plus longtemps' : 'Seuil et vitesse' },
    test,
    endTest: goal === 'vitesse' && test ? { role: 'q1', session: 'nat-test-css', focus: 'Nouveau test CSS' } : undefined,
  };
}

// ——— Triathlon et duathlon ———

type TriGoal = 'sprint' | 'olympique' | 'half' | 'ironman';
function triPlan(goal: TriGoal, l: L, freq: number, weeks: number): Gen {
  const slots: Record<number, [Day, string][]> = {
    5: [[MAR, 'swimQ'], [MER, 'runQ'], [JEU, 'bikeQ'], [SAM, 'swimE'], [DIM, 'weekend']],
    6: [[LUN, 'swimE'], [MAR, 'bikeQ'], [MER, 'runQ'], [JEU, 'swimQ'], [SAM, 'bikeLong'], [DIM, 'runLong']],
    7: [[LUN, 'swimE'], [MAR, 'bikeQ'], [MER, 'runQ'], [JEU, 'swimQ'], [VEN, 'runE'], [SAM, 'bikeLong'], [DIM, 'runLong']],
  };
  const brick = byLevel(l, { b: ['tri-enchainement-d'], i: ['tri-enchainement-i', 'tri-enchainements-repetes'], a: ['tri-enchainements-repetes', 'tri-enchainement-i'] });
  const sim: Record<TriGoal, string> = { sprint: 'tri-simulation-sprint', olympique: 'tri-simulation-olympique', half: 'tri-longue', ironman: 'tri-longue' };
  const runAllure: Record<TriGoal, string[]> = {
    sprint: byLevel(l, { b: ['course-tempo-d', 'course-cotes-d'], i: ['course-allure-10k', 'course-vma-400'], a: ['course-seuil-1000', 'course-vma-1000'] }),
    olympique: byLevel(l, { b: ['course-tempo-d'], i: ['course-allure-10k', 'course-seuil-3x8'], a: ['course-allure-10k', 'course-seuil-1000'] }),
    half: ['course-allure-semi', 'course-seuil-2x15'],
    ironman: ['course-allure-marathon', 'course-seuil-2x15'],
  };
  const bikeLongUp: Record<TriGoal, string[]> = { sprint: ['velo-ef-1h', 'velo-ef-2h'], olympique: ['velo-ef-2h'], half: ['velo-ef-2h', 'velo-longue-tempo'], ironman: ['velo-ef-2h', 'velo-longue-tempo'] };
  const runLongUp: Record<TriGoal, string[]> = { sprint: ['course-footing-40', 'course-sl-1h'], olympique: ['course-sl-1h', 'course-sl-1h30'], half: ['course-sl-1h', 'course-sl-1h30', 'course-sl-progressive'], ironman: ['course-sl-1h30', 'course-sl-progressive', 'course-sl-2h15'] };
  const long = goal === 'half' || goal === 'ironman';
  const pools: Record<string, RolePools> = {
    swimQ: {
      base: byLevel(l, { b: ['nat-technique-crawl', 'nat-endurance-d'], i: ['nat-pyramide', 'nat-endurance-i'], a: ['nat-css-10x100', 'nat-endurance-i'] }),
      build: byLevel(l, { b: ['nat-endurance-d', 'nat-technique-crawl'], i: ['nat-css-10x100', 'nat-pyramide'], a: ['nat-css-200', 'nat-css-10x100'] }),
      spec: byLevel(l, { b: ['nat-endurance-d'], i: ['nat-css-10x100', 'nat-eau-libre'], a: ['nat-css-200', 'nat-eau-libre', 'nat-endurance-c'] }),
      light: ['nat-technique-crawl'], taper: ['nat-technique-glisse'],
    },
    swimE: { base: byLevel(l, { b: ['nat-technique-crawl', 'nat-decouverte'], i: ['nat-technique-glisse', 'nat-endurance-i'], a: ['nat-endurance-i', 'nat-technique-glisse'] }), spec: long ? ['nat-eau-libre', byLevel(l, { b: 'nat-endurance-d', i: 'nat-endurance-i', a: 'nat-endurance-c' })] : undefined },
    bikeQ: {
      base: byLevel(l, { b: ['velo-tempo-d', 'velo-velocite'], i: ['velo-sweet-spot', 'velo-force-cote'], a: ['velo-sweet-spot', 'velo-over-under'] }),
      build: byLevel(l, { b: ['velo-tempo-d', 'velo-force-cote'], i: ['velo-seuil-2x15', 'velo-sweet-spot'], a: ['velo-over-under', 'velo-pma-5x3'] }),
      spec: long ? ['velo-sweet-spot', 'velo-seuil-2x15'] : byLevel(l, { b: ['velo-tempo-d'], i: ['velo-seuil-2x15', 'velo-pma-5x3'], a: ['velo-over-under', 'velo-pma-30-15'] }),
      light: ['velo-velocite'], taper: ['velo-velocite'],
    },
    runQ: {
      base: byLevel(l, { b: ['course-tempo-d', 'course-cotes-d'], i: ['course-seuil-3x8', 'course-cotes-courtes'], a: ['course-tempo-20', 'course-cotes-longues'] }),
      build: byLevel(l, { b: ['course-tempo-d', 'course-vma-30-30'], i: ['course-vma-400', 'course-seuil-3x8'], a: ['course-seuil-2x15', 'course-vma-1000'] }),
      spec: runAllure[goal], light: ['course-footing-40'], taper: [runAllure[goal][0]!],
    },
    runE: { base: ['course-footing-lignes', 'course-recup'] },
    bikeLong: { base: { up: bikeLongUp[goal] }, build: [bikeLongUp[goal].at(-1)!, brick[0]!], spec: [...brick, bikeLongUp[goal].at(-1)!], light: ['velo-ef-1h'], taper: ['velo-ef-1h'] },
    runLong: { base: { up: runLongUp[goal] }, build: [runLongUp[goal].at(-1)!], spec: [runLongUp[goal].at(-1)!, runLongUp[goal].at(-2) ?? runLongUp[goal][0]!], light: ['course-footing-40'], taper: ['course-footing-40'] },
    weekend: { base: { up: bikeLongUp[goal] }, build: [...brick, bikeLongUp[goal].at(-1)!], spec: [brick[0]!, sim[goal], bikeLongUp[goal].at(-1)!], light: ['velo-ef-1h'], taper: [brick[0]!] },
  };
  const T: Record<TriGoal, { label: string; title: string; format: string }> = {
    sprint: { label: 'Sprint (S)', title: 'Triathlon sprint', format: 'Format S : 750 m de natation, 20 km de vélo, 5 km de course.' },
    olympique: { label: 'Olympique (M)', title: 'Triathlon olympique', format: 'Format M : 1,5 km de natation, 40 km de vélo, 10 km de course.' },
    half: { label: 'Half (L)', title: 'Half Ironman (70.3)', format: 'Format L : 1,9 km de natation, 90 km de vélo, 21 km de course.' },
    ironman: { label: 'Ironman (XL)', title: 'Ironman', format: 'Format XL : 3,8 km de natation, 180 km de vélo, 42 km de course.' },
  };
  const G = T[goal];
  return {
    id: `tri-${goal}-${l}${freq}-${weeks}`, sport: 'triathlon', level: l, goal: G.label,
    title: `${G.title} en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine dans les trois sports : ${l === 'b' ? 'technique de nage, premiers efforts soutenus' : 'tests de CSS, FTP et VMA au départ, seuil dans chaque sport'}, enchaînements vélo-course${long ? ', sortie longue à vélo avec blocs tempo' : ''} et ${goal === 'sprint' || goal === 'olympique' ? 'une simulation' : 'une longue journée enchaînée'} avant l’affûtage.`,
    notes: [
      G.format,
      l === 'b' ? 'La natation demande le plus de temps : ne saute pas ces séances.' : 'Saisis ta CSS, ta FTP et ta VMA dans « Mes zones » après les tests de la semaine 1.',
      long ? 'En sortie longue, entraîne ton estomac : mange et bois comme le jour J.' : 'Les enchaînements apprennent aux jambes à courir après le vélo.',
      `La course se fait le dimanche de la semaine ${weeks}.`,
    ].join(' '),
    weeks, slots: slots[freq]!, pools,
    focus: { base: 'Construire l’endurance dans les trois sports', build: 'Seuil et enchaînements', spec: 'Spécifique : l’allure de course', last: 'Dernier gros bloc' },
    test: l === 'b' ? undefined : { role: 'runQ', session: 'course-test-vma', focus: 'Semaine des tests' },
    lightDrop: freq === 5 ? ['bikeQ', 'swimE'] : ['bikeQ', 'swimE', 'runE'],
    taper: long ? { weeks: 1, drop: ['swimE', 'runE'], focus: 'Affûtage : on réduit le volume' } : undefined,
    lastSwap: { role: freq === 5 ? 'weekend' : 'bikeLong', session: sim[goal] },
    final: { focus: 'Semaine de course : transitions et fraîcheur', days: [[MAR, 'nat-technique-glisse'], [MER, 'course-footing-40'], [JEU, 'tri-transitions'], [SAM, 'course-veille']] },
  };
}
/** En semaine de tests, le vélo et la natation testent aussi : FTP le jeudi ou mardi, CSS le samedi ou jeudi. */
function withTriTests(d: ProgramDef, l: L): ProgramDef {
  if (l === 'b') return d;
  const w0 = d.weeks[0]!;
  const bike = w0.days.findIndex(([, s]) => s.startsWith('velo-'));
  const swim = w0.days.findIndex(([, s]) => s.startsWith('nat-'));
  const days = w0.days.map(([day, sid], k): [Day, string] => [day, k === bike ? 'velo-test-ftp' : k === swim ? 'nat-test-css' : sid]);
  return { ...d, weeks: [{ ...w0, days }, ...d.weeks.slice(1)] };
}

function duPlan(l: L, freq: number, weeks: number): Gen {
  const slots: Record<number, [Day, string][]> = {
    4: [[MAR, 'runQ'], [JEU, 'bikeQ'], [SAM, 'runE'], [DIM, 'weekend']],
    5: [[MAR, 'runQ'], [MER, 'bikeE'], [JEU, 'bikeQ'], [SAM, 'runE'], [DIM, 'weekend']],
  };
  const du = byLevel(l, { b: 'du-decouverte', i: 'du-seuil', a: 'du-seuil' });
  return {
    id: `du-s-${l}${freq}-${weeks}`, sport: 'duathlon', level: l, goal: 'Duathlon S',
    title: `Duathlon S en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine : VMA et seuil en course, seuil à vélo, et chaque dimanche une sortie longue ou un enchaînement course-vélo-course. Simulation avant l’affûtage.`,
    notes: 'Format S : 5 km de course, 20 km de vélo, 2,5 km de course. La seconde course se gagne à l’entraînement : les enchaînements apprennent aux jambes à courir après le vélo. Course le dimanche de la dernière semaine.',
    weeks, slots: slots[freq]!,
    pools: {
      runQ: {
        base: byLevel(l, { b: ['course-cotes-d', 'course-tempo-d'], i: ['course-vma-30-30', 'course-seuil-3x8'], a: ['course-vma-45-15', 'course-tempo-20'] }),
        build: byLevel(l, { b: ['course-vma-30-30', 'course-tempo-d'], i: ['course-vma-400', 'course-allure-10k'], a: ['course-vma-1000', 'course-seuil-1000'] }),
        light: ['course-footing-40'], taper: ['course-vma-30-30'],
      },
      bikeQ: { base: byLevel(l, { b: ['velo-tempo-d', 'velo-velocite'], i: ['velo-sweet-spot', 'velo-force-cote'], a: ['velo-sweet-spot', 'velo-over-under'] }), build: byLevel(l, { b: ['velo-tempo-d'], i: ['velo-seuil-2x15', 'velo-pma-5x3'], a: ['velo-over-under', 'velo-pma-30-15'] }), light: ['velo-velocite'] },
      bikeE: { base: ['velo-ef-1h', 'velo-recup'] },
      runE: { base: byLevel(l, { b: ['course-footing-40'], i: ['course-footing-lignes', 'course-footing-40'], a: ['course-footing-lignes', 'course-footing-progressif'] }) },
      weekend: { base: ['velo-ef-2h', du], build: [du, 'velo-ef-2h'], spec: [du, l === 'b' ? 'du-decouverte' : 'du-simulation'], light: ['velo-ef-1h'] },
    },
    focus: { base: 'Construire la base', build: 'Seuil et enchaînements', spec: 'Spécifique : enchaîner vite', last: 'Simulation et dernier bloc' },
    test: l === 'b' ? undefined : { role: 'runQ', session: 'course-test-vma', focus: 'Mesurer sa VMA' },
    lightDrop: ['bikeQ', 'bikeE'],
    lastSwap: { role: 'weekend', session: l === 'b' ? 'du-decouverte' : 'du-simulation' },
    final: { focus: 'Semaine de course : frais pour le jour J', days: [[MAR, 'course-vma-30-30'], [JEU, 'velo-velocite'], [SAM, 'course-veille']] },
  };
}

// ——— Musculation, remise en forme, Hyrox et CrossFit : des séances qui s’enchaînent dans l’ordre ———

const GYM_DAYS: Record<number, Day[]> = { 2: [MAR, VEN], 3: [LUN, MER, VEN], 4: [LUN, MAR, JEU, VEN], 5: [LUN, MAR, MER, VEN, SAM], 6: [LUN, MAR, MER, JEU, VEN, SAM] };
interface Cycle {
  id: string; sport: Sport; level: L; goal: string; title: string; summary: string; notes: string; weeks: number; freq: number;
  /** Séances enchaînées dans l’ordre d’un jour à l’autre, par phase ; `light` pour les semaines plus légères. */
  seq: RolePools;
  focus: { base: string; build: string; spec: string };
  test?: { session: string; focus: string };
  endTest?: { session: string; focus: string };
  final?: { focus: string; days: [Day, string][] };
}
function cycle(c: Cycle): Gen {
  const slots = GYM_DAYS[c.freq]!.map((d, k): [Day, string] => [d, c.test && k === GYM_DAYS[c.freq]!.length - 1 ? 'last' : 'w']);
  // Une liste de semaine plus légère trop courte pour ses jours répéterait la même séance : on garde alors l’ordre habituel.
  const seq = Array.isArray(c.seq.light) && c.seq.light.length < Math.ceil(c.freq / 2) ? { ...c.seq, light: undefined } : c.seq;
  const pools: Record<string, RolePools> = { w: seq, last: seq };
  return {
    id: c.id, sport: c.sport, level: c.level, goal: c.goal, title: c.title, summary: c.summary, notes: c.notes, weeks: c.weeks,
    slots, pools, focus: c.focus, split: c.weeks >= 10 ? [0.34, 0.33] : [0.5, 0.5],
    test: c.test ? { role: 'last', session: c.test.session, focus: c.test.focus } : undefined,
    endTest: c.endTest ? { role: 'last', session: c.endTest.session, focus: c.endTest.focus } : undefined,
    final: c.final,
  };
}

const strengthNotes = {
  b: 'Un jour de repos entre deux séances. Note tes charges : quand toutes les séries passent avec 2 à 3 répétitions en réserve, ajoute un peu de poids. Une douleur articulaire : arrête l’exercice et préviens ton coach.',
  i: 'Finis chaque série à 1 ou 2 répétitions de l’échec et note tes charges : on monte quand le haut de la fourchette passe partout. Échauffe-toi par paliers sur le premier exercice.',
  a: 'Effort 8 à 9 sur 10 sur les séries de travail, technique irréprochable. Note tes charges. Grosse fatigue qui s’installe : fais la semaine plus légère plus tôt.',
};
function strengthPlans(): Gen[] {
  const S = 'strength' as Sport;
  const mk = (id: string, l: L, goal: string, title: string, freq: number, weeks: number, summary: string, seq: RolePools, focus: Cycle['focus'], notes = strengthNotes[l]): Gen =>
    cycle({ id, sport: S, level: l, goal, title, summary, notes, freq, weeks, seq, focus });
  const F = { base: 'Installer les séances', build: 'Plus de charge', spec: 'Battre ses charges de départ' };
  return [
    mk('muscu-fb-b2-8', 'b', 'Débuter', 'Débuter la musculation · 2 séances en 8 semaines', 2, 8, 'Deux séances full body par semaine, pour qui a peu de temps : machines guidées, puis haltères et initiation à la force.', { base: ['fb-machines-a', 'fb-machines-b'], build: ['fb-halteres', 'force-initiation'], light: ['fb-machines-a'] }, { base: 'Apprendre les mouvements', build: 'Passer aux haltères', spec: 'Passer aux haltères' }),
    mk('muscu-fb-b3-12', 'b', 'Débuter', 'Débuter la musculation en 12 semaines', 3, 12, 'Trois séances full body par semaine sur un trimestre : machines, puis haltères et force, puis les séances intermédiaires. Deux semaines plus légères.', { base: ['fb-machines-a', 'fb-machines-b'], build: ['fb-halteres', 'fb-machines-a', 'force-initiation', 'fb-machines-b'], spec: ['fb-inter-a', 'fb-inter-b', 'force-initiation'], light: ['fb-machines-b'] }, { base: 'Apprendre les mouvements', build: 'Passer aux haltères', spec: 'Monter d’un cran' }),
    mk('muscu-hb-b4-8', 'b', 'Débuter', 'Haut et bas du corps débutant en 8 semaines', 4, 8, 'Quatre séances courtes par semaine : haut du corps et bas du corps en alternance, puis une séance fessiers et jambes.', { base: ['hb-haut-d', 'hb-bas-d'], build: ['hb-haut-d', 'hb-bas-d', 'hb-haut-d', 'hyp-fessiers-d'], light: ['hb-haut-d', 'hb-bas-d'] }, F),
    mk('muscu-maison-b3-6', 'b', 'À la maison', 'Musculation à la maison en 6 semaines', 3, 6, 'Trois séances sans matériel : full body au poids du corps, circuit et gainage. Pour s’entraîner chez soi ou en déplacement.', { base: ['fb-maison', 'core-bases', 'circuit-decouverte'], build: ['fb-maison', 'circuit-decouverte', 'core-dos'] }, { base: 'Apprendre les mouvements', build: 'Enchaîner plus vite', spec: 'Enchaîner plus vite' }, 'Trois séances par semaine, un tapis suffit. Quand une série devient facile, ralentis la descente ou ajoute des répétitions. Une douleur articulaire : arrête l’exercice et préviens ton coach.'),
    mk('muscu-maison-b2-8', 'b', 'À la maison', 'Musculation à la maison · 2 séances en 8 semaines', 2, 8, 'Deux séances sans matériel par semaine : full body au poids du corps et gainage, puis circuit.', { base: ['fb-maison', 'core-bases'], build: ['fb-maison', 'circuit-decouverte'], light: ['fb-maison'] }, { base: 'Apprendre les mouvements', build: 'Enchaîner plus vite', spec: 'Enchaîner plus vite' }, 'Deux séances par semaine, un tapis suffit. Quand une série devient facile, ralentis la descente ou ajoute des répétitions. Une douleur articulaire : arrête l’exercice et préviens ton coach.'),
    mk('muscu-reprise-b2-6', 'b', 'Débuter', 'Reprise en douceur en 6 semaines', 2, 6, 'Deux séances par semaine après une longue pause ou une blessure guérie : full body léger, gainage pour le dos, puis machines.', { base: ['fb-reprise', 'core-dos'], build: ['fb-reprise', 'fb-machines-a'] }, { base: 'Reprendre doucement', build: 'Retrouver la charge', spec: 'Retrouver la charge' }, 'Deux séances par semaine, charges légères. Le but est de finir chaque séance en forme, pas épuisé. Une douleur qui revient : arrête l’exercice et préviens ton coach.'),
    mk('muscu-fb-i3-8', 'i', 'Prise de muscle', 'Full body intermédiaire en 8 semaines', 3, 8, 'Trois séances full body par semaine en alternant A et B : chaque muscle travaille trois fois, sans y passer ses soirées.', { base: ['fb-inter-a', 'fb-inter-b'], light: ['fb-inter-a'] }, F),
    mk('muscu-fb-i3-12', 'i', 'Force', 'Full body et force en 12 semaines', 3, 12, 'Trois séances par semaine : full body A et B, puis la force en 5 × 5 au milieu du programme. Deux semaines plus légères.', { base: ['fb-inter-a', 'fb-inter-b'], build: ['fb-inter-a', 'force-5x5-a', 'fb-inter-b', 'force-5x5-b'], spec: ['force-5x5-a', 'fb-inter-b', 'force-5x5-b', 'fb-inter-a'], light: ['fb-inter-b'] }, { base: 'Installer les séances', build: 'Ajouter la force', spec: 'Battre ses charges de départ' }),
    mk('muscu-fb-a3-8', 'a', 'Force', 'Full body confirmé en 8 semaines', 3, 8, 'Trois séances lourdes par semaine : full body force et volume, puis force lourde squat-développé et tirage-épaules.', { base: ['fb-confirme', 'force-lourd-a', 'force-lourd-b'], light: ['fb-confirme'] }, F),
    mk('muscu-hb-i4-12', 'i', 'Prise de muscle', 'Haut et bas du corps en 12 semaines', 4, 12, 'Quatre séances par semaine : haut et bas, puis supersets et fessiers en volume. Chaque muscle travaille deux fois par semaine.', { base: ['hb-haut-i', 'hb-bas-i'], build: ['hb-haut-i', 'hb-bas-i', 'hyp-supersets', 'hyp-fessiers-i'], light: ['hb-haut-i', 'hb-bas-i'] }, F),
    mk('muscu-hb-a4-8', 'a', 'Prise de muscle', 'Haut et bas du corps confirmé en 8 semaines', 4, 8, 'Quatre séances lourdes par semaine : haut et bas confirmés, puis pyramide du haut du corps.', { base: ['hb-haut-c', 'hb-bas-c'], build: ['hb-haut-c', 'hb-bas-c', 'hyp-pyramide', 'hb-bas-c'], light: ['hb-haut-c', 'hb-bas-c'] }, F),
    mk('muscu-hb-a4-12', 'a', 'Force', 'Haut, bas et force en 12 semaines', 4, 12, 'Quatre séances par semaine : haut et bas confirmés, puis un bloc de force lourde, puis pyramide et volume.', { base: ['hb-haut-c', 'hb-bas-c'], build: ['force-lourd-a', 'hb-haut-c', 'force-lourd-b', 'hb-bas-c'], spec: ['hyp-pyramide', 'hb-bas-c', 'hb-haut-c', 'force-lourd-a'], light: ['hb-haut-c', 'hb-bas-c'] }, { base: 'Volume', build: 'Force lourde', spec: 'Volume et records' }),
    mk('muscu-ppl-i3-8', 'i', 'Prise de muscle', 'Push-pull-legs · 3 séances en 8 semaines', 3, 8, 'Trois séances par semaine : poussée, tirage, jambes. Chaque muscle une fois, à fond.', { base: ['ppl-push-i', 'ppl-pull-i', 'ppl-legs-i'], light: ['ppl-push-i', 'ppl-legs-i'] }, F),
    mk('muscu-ppl-i6-8', 'i', 'Prise de muscle', 'Push-pull-legs · 6 séances en 8 semaines', 6, 8, 'Six séances par semaine pour progresser vite : poussée, tirage, jambes, deux fois. Une semaine plus légère à trois séances.', { base: ['ppl-push-i', 'ppl-pull-i', 'ppl-legs-i'] }, F),
    mk('muscu-ppl-a3-8', 'a', 'Prise de muscle', 'Push-pull-legs confirmé · 3 séances en 8 semaines', 3, 8, 'Trois grosses séances par semaine pour les pratiquants avancés qui ont peu de jours : poussée, tirage, jambes.', { base: ['ppl-push-c', 'ppl-pull-c', 'ppl-legs-c'], light: ['ppl-push-c', 'ppl-legs-c'] }, F),
    mk('muscu-ppl-a6-12', 'a', 'Prise de muscle', 'Push-pull-legs confirmé en 12 semaines', 6, 12, 'Six séances par semaine sur un trimestre : poussée, tirage, jambes, deux fois, avec deux semaines plus légères.', { base: ['ppl-push-c', 'ppl-pull-c', 'ppl-legs-c'] }, F),
    mk('muscu-split-a4-8', 'a', 'Prise de muscle', 'Split 4 jours en 8 semaines', 4, 8, 'Quatre séances par semaine, un groupe musculaire par jour : pectoraux-triceps, dos-biceps, jambes, épaules-abdos.', { base: ['split-pecs-triceps', 'split-dos-biceps', 'split-jambes', 'split-epaules-abdos'], light: ['split-pecs-triceps', 'split-jambes'] }, F),
    mk('muscu-split-a4-12', 'a', 'Prise de muscle', 'Split 4 jours en 12 semaines', 4, 12, 'Quatre séances par semaine sur un trimestre : split classique, puis un bloc plus lourd avec la pyramide et la force.', { base: ['split-pecs-triceps', 'split-dos-biceps', 'split-jambes', 'split-epaules-abdos'], build: ['hyp-pyramide', 'split-dos-biceps', 'force-lourd-a', 'split-epaules-abdos'], light: ['split-pecs-triceps', 'split-jambes'] }, F),
    mk('muscu-split-a5-8', 'a', 'Prise de muscle', 'Split 5 jours en 8 semaines', 5, 8, 'Cinq séances par semaine : le split en quatre jours plus une séance fessiers et ischios en volume.', { base: ['split-pecs-triceps', 'split-dos-biceps', 'split-jambes', 'split-epaules-abdos', 'hyp-fessiers-i'], light: ['split-pecs-triceps', 'split-jambes'] }, F),
    mk('muscu-force-i3-12', 'i', 'Force', 'Force 5 × 5 en 12 semaines', 3, 12, 'Trois séances par semaine en alternant A et B, sur un trimestre : de quoi ajouter 20 à 30 kg au squat pour un pratiquant régulier.', { base: ['force-5x5-a', 'force-5x5-b'], light: ['force-5x5-b'] }, { base: 'Trouver ses charges de départ', build: 'Monter de 2,5 kg par séance', spec: 'Charges plus lourdes' }, 'Même charge sur les cinq séries ; quand les 5 × 5 passent, ajoute 2,5 kg la séance suivante. Deux séances ratées de suite : baisse de 10 % et remonte.'),
    mk('muscu-force-a3-8', 'a', 'Force', 'Force lourde en 8 semaines', 3, 8, 'Trois séances par semaine sur les grands mouvements : squat et développé, tirage et épaules, plus une séance full body de volume.', { base: ['force-lourd-a', 'force-lourd-b', 'fb-confirme'], light: ['force-lourd-a'] }, F),
    mk('muscu-force-a3-12', 'a', 'Force', 'Force lourde en 12 semaines', 3, 12, 'Trois séances par semaine : volume d’abord, puis force lourde, puis consolidation. Deux semaines plus légères.', { base: ['fb-confirme', 'force-lourd-a', 'force-lourd-b'], build: ['force-lourd-a', 'force-lourd-b'], light: ['fb-confirme'] }, { base: 'Volume', build: 'Force lourde', spec: 'Consolider ses nouvelles charges' }),
    mk('muscu-force-a4-8', 'a', 'Force', 'Force et volume · 4 séances en 8 semaines', 4, 8, 'Quatre séances par semaine : deux séances de force lourde et deux de volume pour le haut et le bas du corps.', { base: ['force-lourd-a', 'hyp-pyramide', 'force-lourd-b', 'hb-bas-c'], light: ['force-lourd-a', 'force-lourd-b'] }, F),
    mk('muscu-hyp-i3-8', 'i', 'Prise de muscle', 'Prise de muscle · 3 séances en 8 semaines', 3, 8, 'Trois séances par semaine : haut du corps en supersets, fessiers et ischios en volume, full body.', { base: ['hyp-supersets', 'hyp-fessiers-i', 'fb-inter-a'], light: ['hyp-supersets'] }, F),
    mk('muscu-hyp-a4-8', 'a', 'Prise de muscle', 'Prise de muscle confirmé en 8 semaines', 4, 8, 'Quatre séances par semaine : pyramide du haut du corps, bas confirmé, haut confirmé, fessiers en volume.', { base: ['hyp-pyramide', 'hb-bas-c', 'hb-haut-c', 'hyp-fessiers-i'], light: ['hyp-pyramide', 'hb-bas-c'] }, F),
    mk('muscu-fessiers-b3-8', 'b', 'Fessiers et jambes', 'Fessiers et jambes débutant en 8 semaines', 3, 8, 'Trois séances par semaine, deux pour les fessiers et les jambes, une pour le haut du corps.', { base: ['hyp-fessiers-d', 'hb-haut-d', 'hyp-fessiers-d'], build: ['hyp-fessiers-d', 'hb-haut-d', 'hb-bas-d'], light: ['hyp-fessiers-d'] }, F),
    mk('muscu-fessiers-i3-8', 'i', 'Fessiers et jambes', 'Fessiers et jambes en 8 semaines', 3, 8, 'Trois séances par semaine : fessiers et ischios en volume, bas du corps, et un haut du corps pour l’équilibre.', { base: ['hyp-fessiers-i', 'hb-haut-i', 'hb-bas-i'], light: ['hyp-fessiers-i'] }, F),
    mk('muscu-circuit-b3-6', 'b', 'Circuit et condition', 'Circuits découverte en 6 semaines', 3, 6, 'Trois séances par semaine en circuit : poids du corps, machines, gainage. Le cœur monte, les muscles travaillent.', { base: ['circuit-decouverte', 'circuit-machines', 'core-bases'] }, { base: 'Découvrir les circuits', build: 'Enchaîner plus vite', spec: 'Enchaîner plus vite' }),
    mk('muscu-circuit-i3-6', 'i', 'Circuit et condition', 'Circuits métaboliques en 6 semaines', 3, 6, 'Trois séances par semaine : circuit haltères, métabolique 30/30 et gainage dynamique. Pour affiner et gagner en condition.', { base: ['circuit-halteres', 'circuit-30-30', 'core-dynamique'] }, { base: 'Installer les circuits', build: 'Plus de tours', spec: 'Plus de tours' }),
    mk('muscu-circuit-a4-6', 'a', 'Circuit et condition', 'Force-endurance en 6 semaines', 4, 6, 'Quatre séances par semaine : kettlebell, force-endurance et Tabata, une séance de force lourde et du gainage avancé.', { base: ['circuit-kettlebell', 'circuit-force-endurance', 'force-lourd-a', 'core-avance'] }, { base: 'Installer les circuits', build: 'Plus de tours', spec: 'Plus de tours' }),
    mk('muscu-gainage-b2-6', 'b', 'Gainage et dos', 'Gainage et dos solide en 6 semaines', 2, 6, 'Deux séances courtes par semaine pour un dos solide et une sangle abdominale forte. À ajouter à n’importe quel sport.', { base: ['core-bases', 'core-dos'] }, { base: 'Les bases', build: 'Tenir plus longtemps', spec: 'Tenir plus longtemps' }, 'Deux séances par semaine, 20 à 30 minutes. Respire pendant les gainages, ne bloque pas. Une douleur dans le dos : arrête l’exercice et préviens ton coach.'),
    mk('muscu-gainage-i3-6', 'i', 'Gainage et dos', 'Gainage dynamique en 6 semaines', 3, 6, 'Trois séances par semaine : gainage dynamique, abdos et obliques, et une séance pour le dos.', { base: ['core-dynamique', 'core-abdos', 'core-dos'] }, { base: 'Installer les séances', build: 'Plus de contrôle', spec: 'Plus de contrôle' }),
    mk('muscu-gainage-a3-6', 'a', 'Gainage et dos', 'Gainage avancé en 6 semaines', 3, 6, 'Trois séances par semaine : gainage avancé, abdos et obliques, gainage dynamique.', { base: ['core-avance', 'core-abdos', 'core-dynamique'] }, { base: 'Installer les séances', build: 'Plus de contrôle', spec: 'Plus de contrôle' }),
    mk('muscu-coureur-i2-8', 'i', 'Sportif d’endurance', 'Force du coureur en 8 semaines', 2, 8, 'Deux séances par semaine à côté de la course : force en salle et pliométrie pour une foulée plus économique.', { base: ['run-force', 'run-prevention'], build: ['run-force', 'run-pliometrie'], light: ['run-prevention'] }, { base: 'Force et prévention', build: 'Ajouter les sauts', spec: 'Ajouter les sauts' }, 'Deux séances par semaine, jamais la veille d’une séance de course dure. Charges lourdes, peu de répétitions, mouvements explosifs. Une douleur au tendon : arrête et préviens ton coach.'),
    mk('muscu-coureur-a2-8', 'a', 'Sportif d’endurance', 'Force lourde du coureur en 8 semaines', 2, 8, 'Deux séances par semaine pour coureurs confirmés : force lourde, pliométrie avancée et gainage.', { base: ['run-force-lourde', 'run-force'], build: ['run-force-lourde', 'run-pliometrie-avancee'], light: ['run-prevention'] }, { base: 'Force lourde', build: 'Force et sauts', spec: 'Force et sauts' }, 'Deux séances par semaine, jamais la veille d’une séance de course dure. Hors période de course de préférence. Une douleur au tendon : arrête et préviens ton coach.'),
    mk('muscu-coureur-b2-12', 'b', 'Sportif d’endurance', 'Renforcement du sportif d’endurance en 12 semaines', 2, 12, 'Deux séances par semaine pour coureurs, cyclistes et triathlètes : fondations et prévention, gainage, puis force et sauts.', { base: ['run-bases', 'run-prevention'], build: ['run-bases', 'core-dos', 'run-prevention'], spec: ['run-force', 'run-pliometrie'], light: ['run-prevention'] }, { base: 'Les fondations', build: 'Gainage et prévention', spec: 'La force en salle' }, 'Deux séances par semaine, un jour de sport facile ou de repos, jamais la veille d’une séance dure. Mouvements lents et propres. Une douleur au tendon ou au genou : arrête et préviens ton coach.'),
  ];
}

function fitnessPlans(): Gen[] {
  const S = 'fitness' as Sport;
  const N = {
    b: 'Jamais deux jours de suite au début. Tu dois pouvoir parler pendant le cardio. Une douleur qui dure, un essoufflement inhabituel ou un malaise : arrête et préviens ton coach.',
    i: 'Un jour de repos après deux séances de suite. Note tes charges et tes tours : on monte quand tout passe facilement. Dors et mange bien, c’est là que le corps change.',
    a: 'Séances intenses : échauffe-toi bien et garde une technique propre même fatigué. Note tes tours et tes charges. Grosse fatigue qui s’installe : fais la semaine plus légère plus tôt.',
  };
  const mk = (id: string, l: L, goal: string, title: string, freq: number, weeks: number, summary: string, seq: RolePools, focus: Cycle['focus'], extra?: Partial<Cycle>): Gen =>
    cycle({ id, sport: S, level: l, goal, title, summary, notes: extra?.notes ?? N[l], freq, weeks, seq, focus, ...extra });
  return [
    mk('rf-reprise-b2-6', 'b', 'Reprise', 'Reprise · 2 séances en 6 semaines', 2, 6, 'Deux séances par semaine pour reprendre en douceur : marche et premiers renforcements, puis cardio sur machines et jambes.', { base: ['rf-reprise-marche', 'rf-reprise-renfo'], build: ['rf-cardio-machines', 'rf-renfo-jambes'] }, { base: 'Reprendre le rythme', build: 'Renforcer', spec: 'Renforcer' }),
    mk('rf-reprise-b3-12', 'b', 'Reprise', 'Reprise complète en 12 semaines', 3, 12, 'Trois séances par semaine sur un trimestre : marche et renforcement, puis course alternée et circuits, puis marche active et fractionné doux.', { base: ['rf-reprise-marche', 'rf-reprise-renfo', 'rf-cardio-machines'], build: ['rf-cardio-marche-course', 'rf-renfo-jambes', 'rf-circuit-decouverte', 'rf-renfo-haut'], spec: ['rf-reprise-marche-active', 'rf-renfo-supersets', 'rf-cardio-30-30'], light: ['rf-reprise-marche', 'rf-reprise-renfo'] }, { base: 'Reprendre le rythme', build: 'Renforcer tout le corps', spec: 'Monter d’un cran' }),
    mk('rf-affiner-b3-8', 'b', 'Affiner sa silhouette', 'Affiner sa silhouette en 8 semaines', 3, 8, 'Trois séances par semaine qui mêlent cardio doux et renforcement de tout le corps. À associer à une alimentation équilibrée.', { base: ['rf-cardio-machines', 'rf-renfo-jambes', 'rf-circuit-decouverte', 'rf-renfo-haut'], light: ['rf-cardio-machines', 'rf-renfo-jambes'] }, { base: 'Installer les séances', build: 'Un peu plus intense', spec: 'Un peu plus intense' }),
    mk('rf-affiner-b3-12', 'b', 'Affiner sa silhouette', 'Affiner sa silhouette en 12 semaines', 3, 12, 'Trois séances par semaine sur un trimestre : cardio doux et renforcement, puis marche-course et circuits, puis fractionné et supersets.', { base: ['rf-cardio-machines', 'rf-renfo-jambes', 'rf-renfo-haut'], build: ['rf-cardio-marche-course', 'rf-circuit-decouverte', 'rf-renfo-jambes', 'rf-renfo-haut'], spec: ['rf-cardio-30-30', 'rf-renfo-supersets', 'rf-circuit-halteres'], light: ['rf-cardio-machines', 'rf-renfo-jambes'] }, { base: 'Installer les séances', build: 'Plus de cardio', spec: 'Intensifier' }),
    mk('rf-affiner-i4-8', 'i', 'Affiner sa silhouette', 'Brûler et tonifier en 8 semaines', 4, 8, 'Quatre séances par semaine : fractionné vélo et rameur, supersets, circuit haltères et cardio-gainage à la maison.', { base: ['rf-cardio-30-30', 'rf-renfo-supersets', 'rf-circuit-halteres', 'rf-maison-cardio'], light: ['rf-renfo-supersets', 'rf-reprise-marche-active'] }, { base: 'Installer les quatre séances', build: 'Intensifier', spec: 'Intensifier' }),
    mk('rf-affiner-a4-8', 'a', 'Affiner sa silhouette', 'Sèche intense en 8 semaines', 4, 8, 'Quatre séances intenses par semaine : HIIT, complexe haltères, circuit de 20 minutes et fractionné. Pour pratiquants en forme.', { base: ['rf-cardio-hiit', 'rf-renfo-complexe', 'rf-circuit-intense', 'rf-cardio-30-30'], light: ['rf-renfo-complexe', 'rf-cardio-30-30'] }, { base: 'Installer les séances', build: 'Intensifier', spec: 'Intensifier' }),
    mk('rf-maison-b3-6', 'b', 'À la maison', 'Remise en forme à la maison en 6 semaines', 3, 6, 'Trois séances de 20 à 30 minutes chez soi : circuit maison, premiers renforcements, circuit découverte.', { base: ['rf-maison-20', 'rf-reprise-renfo', 'rf-circuit-decouverte'] }, { base: 'Installer les séances', build: 'Enchaîner plus vite', spec: 'Enchaîner plus vite' }),
    mk('rf-maison-i3-6', 'i', 'À la maison', 'Cardio et gainage à la maison en 6 semaines', 3, 6, 'Trois séances par semaine chez soi : cardio et gainage, circuit de 20 minutes, puis le défi aller-retour en dernière semaine.', { base: ['rf-maison-cardio', 'rf-maison-20'] }, { base: 'Installer les séances', build: 'Plus de tours', spec: 'Plus de tours' }, { final: { focus: 'Le défi de fin', days: [[LUN, 'rf-maison-cardio'], [MER, 'rf-maison-20'], [SAM, 'rf-maison-defi']] } }),
    mk('rf-maison-a4-6', 'a', 'À la maison', 'Défi maison intense en 6 semaines', 4, 6, 'Quatre séances par semaine chez soi : défi aller-retour, cardio-gainage, HIIT Tabata et circuit intense.', { base: ['rf-maison-defi', 'rf-maison-cardio', 'rf-cardio-hiit', 'rf-circuit-intense'] }, { base: 'Installer les séances', build: 'Battre ses tours', spec: 'Battre ses tours' }),
    mk('rf-tonique-i3-8', 'i', 'Tonique', 'Tonique · 3 séances en 8 semaines', 3, 8, 'Trois séances par semaine : renforcement en supersets, circuit haltères et fractionné. Défi en dernière semaine.', { base: ['rf-renfo-supersets', 'rf-circuit-halteres', 'rf-cardio-30-30'], light: ['rf-renfo-supersets'] }, { base: 'Installer les séances', build: 'Plus de charge', spec: 'Plus de charge' }, { final: { focus: 'Le défi de fin', days: [[LUN, 'rf-renfo-supersets'], [MER, 'rf-cardio-30-30'], [SAM, 'rf-maison-defi']] } }),
    mk('rf-tonique-a4-6', 'a', 'Tonique', 'Tonique confirmé en 6 semaines', 4, 6, 'Quatre séances par semaine : complexe haltères, HIIT, circuit intense et supersets.', { base: ['rf-renfo-complexe', 'rf-cardio-hiit', 'rf-renfo-supersets', 'rf-circuit-intense'] }, { base: 'Installer les séances', build: 'Intensifier', spec: 'Intensifier' }),
    mk('rf-autonomie-b2-8', 'b', 'Autonomie', 'Équilibre et autonomie · 2 séances en 8 semaines', 2, 8, 'Deux séances par semaine pour les plus de 65 ans : équilibre et force des jambes, marche, puis se relever et porter.', { base: ['rf-autonomie-equilibre', 'rf-reprise-marche'], build: ['rf-autonomie-equilibre', 'rf-autonomie-porter'], light: ['rf-autonomie-equilibre'] }, { base: 'Trouver ses appuis', build: 'Se relever et porter', spec: 'Se relever et porter' }, { notes: 'Une chaise ou un mur toujours à portée de main. Les autres jours, marche un peu. Un vertige, une douleur ou une chute : arrête et préviens ton coach.' }),
    mk('rf-autonomie-b3-12', 'b', 'Autonomie', 'Équilibre et autonomie en 12 semaines', 3, 12, 'Trois séances par semaine sur un trimestre (repère de l’OMS pour les plus de 65 ans) : équilibre, marche, renforcement, puis se relever et porter.', { base: ['rf-autonomie-equilibre', 'rf-reprise-marche', 'rf-reprise-renfo'], build: ['rf-autonomie-equilibre', 'rf-reprise-marche', 'rf-autonomie-porter'], spec: ['rf-autonomie-porter', 'rf-reprise-marche-active', 'rf-autonomie-equilibre'], light: ['rf-autonomie-equilibre', 'rf-reprise-marche'] }, { base: 'Trouver ses appuis', build: 'Se relever et porter', spec: 'Gagner en assurance' }, { notes: 'Une chaise ou un mur toujours à portée de main. Les autres jours, marche un peu. Un vertige, une douleur ou une chute : arrête et préviens ton coach.' }),
    mk('rf-cardio-b3-8', 'b', 'Cardio', 'Cardio en douceur en 8 semaines', 3, 8, 'Trois séances par semaine pour le souffle et le cœur : machines cardio, marche et course alternées, marche active.', { base: ['rf-cardio-machines', 'rf-reprise-marche'], build: ['rf-cardio-machines', 'rf-cardio-marche-course', 'rf-reprise-marche-active'], light: ['rf-cardio-machines'] }, { base: 'Installer le souffle', build: 'Plus longtemps', spec: 'Plus longtemps' }),
    mk('rf-cardio-i3-8', 'i', 'Cardio', 'Cardio et fractionné en 8 semaines', 3, 8, 'Trois séances par semaine : fractionné 30-30 vélo et rameur, marche active en montée, cardio continu.', { base: ['rf-cardio-30-30', 'rf-reprise-marche-active', 'rf-cardio-machines'], build: ['rf-cardio-30-30', 'rf-reprise-marche-active', 'rf-cardio-hiit'], light: ['rf-cardio-machines'] }, { base: 'Installer le fractionné', build: 'Intensifier', spec: 'Intensifier' }),
  ];
}

function hyroxPlans(): Gen[] {
  const H = 'hyrox' as Sport;
  const pools = (l: L): Record<string, RolePools> => ({
    run: {
      base: byLevel(l, { b: ['hyrox-allure-base'], i: ['hyrox-allure-base', 'hyrox-allure-tempo'], a: ['hyrox-allure-tempo', 'hyrox-allure-ergos'] }),
      build: byLevel(l, { b: ['hyrox-allure-base', 'hyrox-allure-kilometres'], i: ['hyrox-allure-kilometres', 'hyrox-allure-tempo'], a: ['hyrox-allure-kilometres', 'hyrox-allure-ergos', 'hyrox-allure-tempo'] }),
      spec: byLevel(l, { b: ['hyrox-allure-kilometres', 'hyrox-allure-base'], i: ['hyrox-allure-kilometres', 'hyrox-allure-tempo'], a: ['hyrox-allure-kilometres', 'hyrox-allure-ergos'] }),
      light: ['hyrox-allure-base'], taper: ['hyrox-allure-base'],
    },
    easy: { base: ['hyrox-allure-base'] },
    stations: { base: byLevel(l, { b: ['hyrox-ateliers-1-4', 'hyrox-ateliers-5-8'], i: ['hyrox-ateliers-mi-volume'], a: ['hyrox-ateliers-mi-volume'] }), build: ['hyrox-ateliers-mi-volume'], light: ['hyrox-ateliers-mi-volume'] },
    fatigue: {
      base: byLevel(l, { b: ['hyrox-fatigue-premiere'], i: ['hyrox-fatigue-traineaux', 'hyrox-fatigue-premiere'], a: ['hyrox-fatigue-traineaux', 'hyrox-fatigue-fin-de-course'] }),
      build: byLevel(l, { b: ['hyrox-fatigue-premiere', 'hyrox-fatigue-traineaux'], i: ['hyrox-fatigue-traineaux', 'hyrox-fatigue-fin-de-course'], a: ['hyrox-fatigue-6-tours', 'hyrox-fatigue-fin-de-course'] }),
      spec: byLevel(l, { b: ['hyrox-fatigue-traineaux', 'hyrox-fatigue-fin-de-course'], i: ['hyrox-fatigue-fin-de-course', 'hyrox-fatigue-6-tours'], a: ['hyrox-fatigue-6-tours'] }),
      light: ['hyrox-fatigue-premiere'], taper: ['hyrox-fatigue-premiere'],
    },
    force: { base: byLevel(l, { b: ['hyrox-force-bases'], i: ['hyrox-force-traineaux', 'hyrox-force-bases'], a: ['hyrox-force-lourde', 'hyrox-force-traineaux'] }), build: byLevel(l, { b: ['hyrox-force-bases', 'hyrox-force-traineaux'], i: ['hyrox-force-traineaux'], a: ['hyrox-force-lourde'] }) },
    key: {
      base: byLevel(l, { b: ['hyrox-ateliers-5-8', 'hyrox-ateliers-1-4'], i: ['hyrox-ateliers-mi-volume', 'hyrox-allure-kilometres'], a: ['hyrox-fatigue-6-tours', 'hyrox-allure-ergos'] }),
      build: byLevel(l, { b: ['hyrox-ateliers-mi-volume'], i: ['hyrox-fatigue-6-tours', 'hyrox-ateliers-mi-volume'], a: ['hyrox-fatigue-6-tours', 'hyrox-allure-ergos'] }),
      spec: byLevel(l, { b: ['hyrox-simulation-premiere-moitie', 'hyrox-simulation-seconde-moitie'], i: ['hyrox-simulation-premiere-moitie', 'hyrox-simulation-seconde-moitie', 'hyrox-fatigue-6-tours'], a: ['hyrox-simulation-complete', 'hyrox-fatigue-6-tours', 'hyrox-simulation-premiere-moitie'] }),
      light: byLevel(l, { b: ['hyrox-ateliers-5-8'], i: ['hyrox-ateliers-mi-volume'], a: ['hyrox-allure-kilometres'] }),
    },
  });
  const slots: Record<number, [Day, string][]> = {
    3: [[MAR, 'fatigue'], [JEU, 'force'], [SAM, 'key']],
    4: [[LUN, 'run'], [MAR, 'fatigue'], [JEU, 'force'], [SAM, 'key']],
    5: [[LUN, 'run'], [MAR, 'force'], [MER, 'easy'], [JEU, 'fatigue'], [SAM, 'key']],
    6: [[LUN, 'run'], [MAR, 'force'], [MER, 'easy'], [JEU, 'fatigue'], [VEN, 'stations'], [SAM, 'key']],
  };
  const race = (l: L, freq: number, weeks: number): Gen => ({
    id: `hyrox-${l === 'b' ? 'premier' : 'chrono'}-${l}${freq}-${weeks}`, sport: H, level: l, goal: l === 'b' ? 'Premier Hyrox' : 'Battre son temps',
    title: l === 'b' ? `Premier Hyrox en ${weeks} semaines · ${freq} séances` : `Hyrox chrono en ${weeks} semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine : course sous fatigue, force pour les traîneaux, allure Hyrox et ${l === 'a' ? 'une simulation complète' : 'deux demi-simulations'} dans la phase spécifique. Affûtage la dernière semaine.`,
    notes: l === 'b'
      ? `Pour qui court déjà 20 à 30 minutes. À commencer ${weeks} semaines avant ta course. Les semaines plus légères servent à assimiler : ne les remplis pas. Course le samedi ou le dimanche de la semaine ${weeks}.`
      : `Les simulations donnent tes repères : temps de chaque kilomètre et de chaque atelier, note-les dans ton retour. Les kilomètres « compromis » se courent à l’allure du jour J, pas plus vite. Course en fin de semaine ${weeks}.`,
    weeks, slots: slots[freq]!, pools: pools(l),
    focus: { base: l === 'b' ? 'Découvrir les ateliers' : 'Construire le moteur', build: 'Course sous fatigue', spec: 'Simuler la course', last: 'Dernier gros bloc' },
    lightDrop: freq >= 5 ? ['force', 'stations', 'easy'] : ['force'],
    lastSwap: { role: 'key', session: l === 'a' ? 'hyrox-simulation-complete' : 'hyrox-simulation-seconde-moitie' },
    final: { focus: 'Affûtage : frais pour le jour J', days: [[LUN, 'hyrox-allure-base'], [MER, 'hyrox-fatigue-premiere']] },
  });
  const off = (l: L, freq: number): Gen => ({
    id: `hyrox-base-${l}${freq}-6`, sport: H, level: l, goal: 'Hors saison',
    title: `Hyrox hors saison en 6 semaines · ${freq} séances, ${LEVEL_WORD[l]}`,
    summary: `${plural(freq, 'séance', 'séances')} par semaine entre deux courses : endurance course et ergomètres, force lourde, ateliers à mi-volume. On construit le moteur pour la prochaine préparation.`,
    notes: 'Une période pour progresser sur ses points faibles : note dans tes retours l’atelier qui te coûte le plus, ton coach ajustera. La plupart des séances restent en aisance, seule la force est lourde.',
    weeks: 6, slots: slots[freq]!, pools: { ...pools(l), key: { base: ['hyrox-allure-ergos', 'hyrox-ateliers-mi-volume'] }, fatigue: { base: ['hyrox-fatigue-traineaux', 'hyrox-allure-tempo'] } },
    focus: { base: 'Endurance et force', build: 'Points faibles', spec: 'Points faibles' },
  });
  return [race('b', 3, 8), race('b', 3, 12), race('b', 4, 12), race('i', 4, 10), race('i', 4, 12), race('i', 5, 12), race('a', 5, 10), race('a', 5, 12), race('a', 6, 12), off('i', 4), off('a', 5)];
}

function crossfitPlans(): Gen[] {
  const C = 'crossfit' as Sport;
  const N = {
    b: 'Un jour de repos entre deux séances. Charges légères et mouvements adaptés (élastique, box basse) : c’est prévu. Le WOD de référence se refait en fin de programme avec la même version pour comparer.',
    i: 'Monte le squat d’une semaine à l’autre si les séries passent. Même version du WOD de référence au début et à la fin : compare ton score dans ton retour.',
    a: 'À fond sur les WOD, propre sur l’haltérophilie. Le WOD de référence au début et à la fin se fait avec la même charge : compare ton temps. Respecte la semaine plus légère.',
  };
  const halt = 'Technique avant la charge : filme-toi ou demande un retour à ton coach. Monte la barre par petits paliers et note la meilleure série propre de chaque séance. Une douleur au poignet, à l’épaule ou au dos : arrête et préviens ton coach.';
  const mk = (id: string, l: L, goal: string, title: string, freq: number, weeks: number, summary: string, seq: RolePools, bench: string | null, focus: Cycle['focus']): Gen =>
    cycle({ id, sport: C, level: l, goal, title, summary, notes: bench ? N[l] : halt, freq, weeks, seq, focus,
      test: bench ? { session: bench, focus: 'Tester son niveau' } : undefined,
      endTest: bench ? { session: bench, focus: 'Re-tester : même WOD de référence' } : undefined });
  const B = ['cf-fond-squats', 'cf-fond-developpes', 'cf-fond-souleves'];
  const BW = ['cf-wod-couplet', 'cf-fond-squats', 'cf-gym-traction', 'cf-wod-triplet', 'cf-engine-base', 'cf-fond-developpes'];
  const I = ['cf-force-squat', 'cf-wod-chipper', 'cf-gym-kipping', 'cf-halt-epaule', 'cf-engine-intervalles', 'cf-wod-e2mom', 'cf-halt-arrache', 'cf-wod-haltere'];
  const A = ['cf-force-souleve', 'cf-wod-lourd', 'cf-gym-avance', 'cf-halt-complexe', 'cf-engine-e4mom', 'cf-wod-long', 'cf-force-squat'];
  return [
    mk('cf-debuter-b3-8', 'b', 'Débuter', 'Débuter le CrossFit en 8 semaines', 3, 8, 'Trois séances par semaine : fondamentaux, puis premiers WOD, traction et engine. Cindy au départ et à la fin.', { base: B, build: BW, light: ['cf-fond-squats', 'cf-engine-base'] }, 'cf-ref-cindy', { base: 'Les fondamentaux', build: 'Premiers WOD', spec: 'Premiers WOD' }),
    mk('cf-debuter-b3-12', 'b', 'Débuter', 'Débuter le CrossFit en 12 semaines', 3, 12, 'Trois séances par semaine sur un trimestre : fondamentaux, premiers WOD, puis premières séances intermédiaires. Cindy au départ et à la fin.', { base: B, build: BW, spec: ['cf-wod-haltere', 'cf-gym-traction', 'cf-force-squat', 'cf-wod-triplet', 'cf-engine-base'], light: ['cf-fond-squats', 'cf-engine-base'] }, 'cf-ref-cindy', { base: 'Les fondamentaux', build: 'Premiers WOD', spec: 'Monter d’un cran' }),
    mk('cf-complet-i3-8', 'i', 'Complet', 'CrossFit complet · 3 séances en 8 semaines', 3, 8, 'Trois séances par semaine qui couvrent tout : force, WOD, gymnastique, haltérophilie et engine. Helen au départ et à la fin.', { base: I, light: ['cf-engine-base', 'cf-gym-kipping'] }, 'cf-ref-helen', { base: 'Force et technique', build: 'Intensifier', spec: 'Intensifier' }),
    mk('cf-complet-i4-8', 'i', 'Complet', 'CrossFit complet · 4 séances en 8 semaines', 4, 8, 'Quatre séances par semaine : force, WOD, gymnastique, haltérophilie et engine en rotation. Cindy au départ et à la fin.', { base: I, light: ['cf-engine-base', 'cf-gym-kipping'] }, 'cf-ref-cindy', { base: 'Force et technique', build: 'Intensifier', spec: 'Intensifier' }),
    mk('cf-complet-i4-12', 'i', 'Complet', 'CrossFit complet en 12 semaines', 4, 12, 'Quatre séances par semaine sur un trimestre, avec Karen à mi-parcours. Cindy au départ et à la fin.', { base: I, spec: ['cf-ref-karen', ...I], light: ['cf-engine-base', 'cf-gym-kipping'] }, 'cf-ref-cindy', { base: 'Force et technique', build: 'Intensifier', spec: 'Dernier bloc' }),
    mk('cf-complet-i5-12', 'i', 'Complet', 'CrossFit complet · 5 séances en 12 semaines', 5, 12, 'Cinq séances par semaine sur un trimestre : toutes les qualités du CrossFit, deux semaines plus légères. Helen au départ et à la fin.', { base: I, light: ['cf-engine-base', 'cf-gym-kipping', 'cf-wod-haltere'] }, 'cf-ref-helen', { base: 'Force et technique', build: 'Volume et engine', spec: 'Intensifier' }),
    mk('cf-confirme-a4-8', 'a', 'Compétiteur', 'CrossFit confirmé · 4 séances en 8 semaines', 4, 8, 'Quatre séances par semaine : force lourde, haltérophilie en complexe, gymnastique avancée, WOD longs et lourds. Jackie au départ et à la fin.', { base: A, light: ['cf-engine-intervalles', 'cf-gym-kipping'] }, 'cf-ref-jackie', { base: 'Volume et engine', build: 'Intensifier', spec: 'Intensifier' }),
    mk('cf-confirme-a5-10', 'a', 'Compétiteur', 'CrossFit compétiteur en 10 semaines', 5, 10, 'Cinq séances par semaine pour préparer une compétition : force, haltérophilie, gymnastique avancée, engine long. Fran au départ et à la fin.', { base: A, light: ['cf-engine-intervalles', 'cf-gym-kipping', 'cf-wod-haltere'] }, 'cf-ref-fran', { base: 'Volume et engine', build: 'Force et intensité', spec: 'Spécifique compétition' }),
    mk('cf-engine-i4-6', 'i', 'Engine', 'Engine : le cardio du CrossFit en 6 semaines', 4, 6, 'Quatre séances par semaine centrées sur le moteur : intervalles sur ergomètres, aérobie, chipper, avec une séance de force pour garder ses charges. Helen au départ et à la fin.', { base: ['cf-engine-intervalles', 'cf-force-squat', 'cf-engine-base', 'cf-wod-chipper'] }, 'cf-ref-helen', { base: 'Aérobie', build: 'Intervalles', spec: 'Intervalles' }),
    mk('cf-engine-a4-6', 'a', 'Engine', 'Engine confirmé en 6 semaines', 4, 6, 'Quatre séances par semaine : E4MOM de 32 minutes, AMRAP de 30 minutes, intervalles et force lourde. Jackie au départ et à la fin.', { base: ['cf-engine-e4mom', 'cf-force-souleve', 'cf-engine-intervalles', 'cf-wod-long'] }, 'cf-ref-jackie', { base: 'Aérobie', build: 'Intervalles', spec: 'Intervalles' }),
    mk('cf-gym-i3-6', 'i', 'Gymnastique', 'Gymnastique CrossFit en 6 semaines', 3, 6, 'Trois séances par semaine pour débloquer tractions, kipping et toes-to-bar, avec un WOD haltère. Cindy au départ et à la fin.', { base: ['cf-gym-kipping', 'cf-gym-traction', 'cf-wod-haltere'] }, 'cf-ref-cindy', { base: 'Les bases', build: 'Enchaîner', spec: 'Enchaîner' }),
    mk('cf-gym-a3-6', 'a', 'Gymnastique', 'Gymnastique avancée en 6 semaines', 3, 6, 'Trois séances par semaine : pompes en équilibre, muscle-up, kipping, et un WOD lourd. Fran au départ et à la fin.', { base: ['cf-gym-avance', 'cf-gym-kipping', 'cf-wod-lourd'] }, 'cf-ref-fran', { base: 'Les bases', build: 'Enchaîner', spec: 'Enchaîner' }),
    mk('cf-halt-i3-6', 'i', 'Haltérophilie', 'Haltérophilie CrossFit en 6 semaines', 3, 6, 'Trois séances par semaine pour l’épaulé et l’arraché en puissance, avec le squat pour la base. Charges notées à chaque séance.', { base: ['cf-halt-epaule', 'cf-halt-arrache', 'cf-force-squat'] }, null, { base: 'Technique', build: 'Charges plus lourdes', spec: 'Charges plus lourdes' }),
    mk('cf-halt-a3-6', 'a', 'Haltérophilie', 'Haltérophilie avancée en 6 semaines', 3, 6, 'Trois séances par semaine : complexes et jeté, arraché en puissance, soulevé de terre et développé lourds.', { base: ['cf-halt-complexe', 'cf-halt-arrache', 'cf-force-souleve'] }, null, { base: 'Technique', build: 'Charges plus lourdes', spec: 'Charges plus lourdes' }),
  ];
}

// ——— Le catalogue ———

/** Combinaisons déjà écrites à la main (coachos-programs.ts) : pas de doublon. */
const HANDMADE = new Set(['course-10k-i4-8', 'course-semi-i4-10', 'course-marathon-a5-12']);

export function generatedProgramDefs(): ProgramDef[] {
  const gens: Gen[] = [];
  const run: [RunGoal, [L, number][], number[]][] = [
    ['5k', [['b', 3], ['b', 4], ['i', 3], ['i', 4], ['a', 4], ['a', 5]], [6, 8]],
    ['10k', [['b', 3], ['b', 4], ['i', 3], ['i', 4], ['i', 5], ['a', 4], ['a', 5]], [8, 10, 12]],
    ['semi', [['b', 3], ['b', 4], ['i', 3], ['i', 4], ['i', 5], ['a', 4], ['a', 5]], [10, 12, 14]],
    ['marathon', [['b', 4], ['i', 4], ['i', 5], ['a', 5], ['a', 6]], [12, 16, 18]],
  ];
  // Débuter d’abord, puis les distances, puis la VMA et l’entretien : c’est l’ordre des objectifs dans la bibliothèque.
  const extras = runExtras();
  gens.push(...extras.filter((g) => g.goal === 'Débuter'));
  for (const [goal, combos, durations] of run) for (const [l, f] of combos) for (const w of durations) gens.push(runPlan(goal, l, f, w));
  gens.push(...extras.filter((g) => g.goal !== 'Débuter'));
  const trail: [TrailGoal, [L, number][], number[]][] = [
    ['court', [['b', 3], ['i', 3], ['i', 4]], [8, 10]],
    ['moyen', [['i', 3], ['i', 4], ['a', 4], ['a', 5]], [12, 16]],
    ['ultra', [['a', 4], ['a', 5]], [16, 20]],
  ];
  for (const [goal, combos, durations] of trail) for (const [l, f] of combos) for (const w of durations) gens.push(trailPlan(goal, l, f, w));
  gens.push(bikePlan('debuter', 'b', 3, 6), bikePlan('debuter', 'b', 3, 8), bikePlan('debuter', 'b', 4, 8));
  for (const [l, f] of [['i', 3], ['i', 4], ['a', 4], ['a', 5]] as [L, number][]) for (const w of [8, 12]) {
    if (!(l === 'i' && f === 4 && w === 8)) gens.push(bikePlan('ftp', l, f, w));
    gens.push(bikePlan('cyclo', l, f, w + 4));
  }
  gens.push(bikePlan('cyclo', 'b', 3, 12));
  gens.push(swimPlan('crawl', 'b', 2, 8), swimPlan('crawl', 'b', 3, 6), swimPlan('crawl', 'b', 3, 10),
    swimPlan('1500', 'b', 3, 10), swimPlan('1500', 'i', 2, 8), swimPlan('1500', 'i', 3, 8), swimPlan('1500', 'i', 3, 12),
    swimPlan('vitesse', 'i', 3, 8), swimPlan('vitesse', 'a', 3, 8), swimPlan('vitesse', 'a', 4, 8),
    swimPlan('eau-libre', 'i', 3, 8), swimPlan('eau-libre', 'a', 4, 8));
  const tri: [TriGoal, [L, number][], number[]][] = [
    ['sprint', [['b', 5], ['i', 5], ['i', 6]], [8, 12]],
    ['olympique', [['b', 5], ['i', 6], ['a', 6], ['a', 7]], [12, 16]],
    ['half', [['i', 6], ['a', 7]], [16, 20]],
    ['ironman', [['a', 6], ['a', 7]], [20, 24]],
  ];
  const triDefs: ProgramDef[] = [];
  for (const [goal, combos, durations] of tri) for (const [l, f] of combos) for (const w of durations) triDefs.push(withTriTests(generate(triPlan(goal, l, f, w)), l));
  for (const [l, f] of [['b', 4], ['i', 4], ['i', 5], ['a', 5]] as [L, number][]) for (const w of [8, 12]) gens.push(duPlan(l, f, w));
  gens.push(...strengthPlans(), ...fitnessPlans(), ...hyroxPlans(), ...crossfitPlans());
  return [...gens.filter((g) => !HANDMADE.has(g.id)).map(generate), ...triDefs];
}
