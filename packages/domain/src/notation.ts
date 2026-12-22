import { stepLevel } from './session-profile';
import type { Sport } from './sports';
import { cardioName, ZONE_WORDS, type Block, type Cardio, type Intensity, type Machine, type Measure, type Phase, type Stage, type Step, type WodFormat, type Zone } from './structure';
import { isStrength } from './sports';

// CE-B-09 (D-041) : saisie rapide d’une séance en notation texte, comme sur papier, et l’inverse.
//   « 15' Z1 + 8×(400m Z5 + R200m) + 10' Z1 »
// Durées : 15'  1'30  45"  1h  1h30 · Distances : 400m  10km  1,5km · Bloc libre : libre
// Intensités : Z1…Z7 · @4'30/km  @4'30-4'15/km  @1'45/100m · effort 7/10 · 95%FTP  250W · 150bpm  85%FC
// D-233 : les zones s’écrivent aussi en mots (très facile, facile, modéré, soutenu, dur, très dur, vite) ; l’ancienne
// écriture « RPE7 » reste lue, jamais écrite. « R1' marche », « 2' trot » : la marche et le trot sans guillemets.
// Phases : R200m = récupération ; « échauffement », « calme », « repos » en tête d’étape (sinon déduites) ;
// sport en multisport : « vélo 1h Z2 + course 20' Z3 » ; note entre guillemets « ».

export interface NotationError { item: string; message: string }
export interface NotationResult { blocks: Block[]; errors: NotationError[] }

const SPORT_WORDS: [RegExp, Sport][] = [
  [/^(?:vélo|velo)(?![a-zà-ÿ])/i, 'cycling'],
  [/^(?:course|cap)(?![a-zà-ÿ])/i, 'running'],
  [/^trail(?![a-zà-ÿ])/i, 'trail'],
  [/^(?:natation|nat)(?![a-zà-ÿ])/i, 'swimming'],
  // D-102 : renforcement dans une séance d’endurance (séance mixte).
  [/^(?:renfo|renforcement|muscu|musculation)(?![a-zà-ÿ])/i, 'strength'],
];
const SPORT_WORD: Partial<Record<Sport, string>> = { cycling: 'vélo', running: 'course', trail: 'trail', swimming: 'natation', strength: 'renfo' };
const PHASE_WORDS: [RegExp, Phase][] = [
  [/^(?:échauffement|echauffement|échauf|echauf)(?![a-zà-ÿ])/i, 'warmup'],
  [/^(?:retour au calme|calme|rac)(?![a-zà-ÿ])/i, 'cooldown'],
  [/^(?:récupération|recuperation|récup|recup)(?![a-zà-ÿ])/i, 'recovery'],
  [/^repos(?![a-zà-ÿ])/i, 'rest'],
  [/^(?:effort)(?![a-zà-ÿ])/i, 'work'],
];
const PHASE_WORD: Record<Phase, string> = { warmup: 'échauffement', cooldown: 'calme', recovery: 'récup', rest: 'repos', work: 'effort', other: 'effort' };

const mmss = (m: string, s: string) => Number(m) * 60 + Number(s);

/** Découpe au premier niveau sur « + », en respectant les parenthèses. */
function splitTop(text: string): string[] | null {
  const out: string[] = [];
  let depth = 0, cur = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    // Une consigne « … » se lit d’un bloc : son « + » (« 250 m D+ ») ou ses parenthèses ne coupent pas l’étape.
    if (ch === '«' && !quoted && text.indexOf('»', i) > 0) quoted = true;
    else if (ch === '»') quoted = false;
    if (quoted) { cur += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth < 0) return null;
    if (ch === '+' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (depth !== 0) return null;
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseMeasure(t: string): { measure: Measure; rest: string } | null {
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^libre\b/i))) return { measure: { kind: 'open' }, rest: t.slice(m[0].length) };
  // D-214 : « h » seul (1h, 1h30, 2 h) ; « 3×10 Hip thrust » ou « Hack squat » restent des noms d’exercice.
  if ((m = t.match(/^(\d+)\s*h(?![a-zà-ÿ])\s*(\d{1,2})?(?:\s*(?:min|mn|'|’))?/i))) {
    return { measure: { kind: 'time', seconds: Number(m[1]) * 3600 + Number(m[2] ?? 0) * 60 }, rest: t.slice(m[0].length) };
  }
  if ((m = t.match(/^(\d+(?:[.,]\d+)?)\s*(km|m)(?![a-zà-ÿ])/i))) {
    const v = Number(m[1]!.replace(',', '.'));
    return { measure: { kind: 'distance', meters: Math.round(m[2]!.toLowerCase() === 'km' ? v * 1000 : v) }, rest: t.slice(m[0].length) };
  }
  if ((m = t.match(/^(\d+)\s*(?:'|’|min|mn)(?:(\d{1,2})(?![\d.,]*\s*k?m\b)|\s+(\d{1,2})(?=\s*["”]))?\s*(?:"|”|s\b)?/i))) {
    return { measure: { kind: 'time', seconds: mmss(m[1]!, m[2] ?? m[3] ?? '0') }, rest: t.slice(m[0].length) };
  }
  if ((m = t.match(/^(\d+)\s*(?:"|”|s(?![a-zà-ÿ])|sec(?![a-zà-ÿ]))/i))) return { measure: { kind: 'time', seconds: Number(m[1]) }, rest: t.slice(m[0].length) };
  return null;
}

/** D-233 : effort ressenti sur 10, « effort 7/10 » (et l’ancien « RPE7 ») ; « effort 10 km » n’en est pas un. */
const EFFORT = String.raw`\b(?:rpe|effort)\s*(10|[1-9])(?:\s*[-–]\s*(10|[1-9]))?(?!\d)(?:\s*\/\s*10(?!\d))?(?![.,]?\d|\s*[-–]\s*\d|\s*(?:['’"”%×*]|(?:k?m|min|mn|sec|s|h|w|bpm|x|r[ée]p)(?![a-zà-ÿ])))`;
/** D-233 : les mots d’une zone, du plus long au plus court (« très dur » avant « dur »). */
const WORD_ZONES: [RegExp, Zone][] = [
  [/(?<![a-zà-ÿ])tr[èe]s\s+facile(?![a-zà-ÿ])/i, 1], [/(?<![a-zà-ÿ])facile(?![a-zà-ÿ])/i, 2],
  [/(?<![a-zà-ÿ])mod[ée]r[ée]e?(?![a-zà-ÿ])/i, 3], [/(?<![a-zà-ÿ])soutenue?(?![a-zà-ÿ])/i, 4],
  [/(?<![a-zà-ÿ])tr[èe]s\s+dure?(?![a-zà-ÿ])/i, 6], [/(?<![a-zà-ÿ])dure?(?![a-zà-ÿ])/i, 5],
  [/(?<![a-zà-ÿ])vite(?:(?:\s+et|\s+mais|\s*,)?\s+rel[âa]ch[ée]e?)?(?![a-zà-ÿ])/i, 7],
];
/** D-233 : marche ou trot, lus sans guillemets hors musculation (en salle, la marche est le tapis). */
const GAIT = String.raw`(?:en\s+)?(?:marche(?:\s+(?:active|rapide|lente|tranquille|facile|souple))?|marchant|trot(?:\s+(?:léger|leger|lent|facile|souple|tranquille))?|trottin(?:ant|é))`;
const GAIT_AFTER = new RegExp(String.raw`(?<![a-zà-ÿ])(${GAIT})(?![a-zà-ÿ])`, 'i');
const GAIT_FIRST = new RegExp(String.raw`^(${GAIT})\s*(?::\s*)?(?=\d)`, 'i');
const GAIT_ONLY = new RegExp(String.raw`^${GAIT}$`, 'i');

function parseIntensity(t: string, words = false): { intensity: Intensity; rest: string } {
  const take = (m: RegExpMatchArray, intensity: Intensity) => ({ intensity, rest: t.replace(m[0], ' ') });
  let m: RegExpMatchArray | null;
  if ((m = t.match(/\bz\s*([1-7])\b/i))) return take(m, { kind: 'zone', zone: Number(m[1]) });
  if ((m = t.match(/@\s*(\d{1,2})['’:](\d{2})(?:\s*[-–à]\s*(\d{1,2})['’:](\d{2}))?\s*(?:\/\s*(km|100\s*m))?/i))) {
    const a = mmss(m[1]!, m[2]!), b = m[3] ? mmss(m[3], m[4]!) : null;
    return take(m, { kind: 'pace', unit: m[5] && m[5].replace(/\s/g, '').toLowerCase() === '100m' ? 'per_100m' : 'per_km', min: b === null ? a : Math.min(a, b), max: b === null ? null : Math.max(a, b) });
  }
  if ((m = t.match(new RegExp(EFFORT, 'i')))) return take(m, { kind: 'rpe', min: Number(m[1]), max: m[2] ? Number(m[2]) : null });
  // D-096 : charge en kg (« 40kg », « @40 kg », « 20-24kg »), arrondie au demi-kilo.
  if ((m = t.match(/@?\s*(\d{1,3}(?:[.,]\d)?)(?:\s*[-–]\s*(\d{1,3}(?:[.,]\d)?))?\s*kg\b/i))) {
    const kg = (x: string) => Math.round(Number(x.replace(',', '.')) * 2) / 2;
    return take(m, { kind: 'load', min: kg(m[1]!), max: m[2] ? kg(m[2]) : null });
  }
  if ((m = t.match(/(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?\s*%\s*ftp\b/i))) return take(m, { kind: 'power', unit: 'pct_ftp', min: Number(m[1]), max: m[2] ? Number(m[2]) : null });
  if ((m = t.match(/(\d{2,4})(?:\s*[-–]\s*(\d{2,4}))?\s*w\b/i))) return take(m, { kind: 'power', unit: 'w', min: Number(m[1]), max: m[2] ? Number(m[2]) : null });
  if ((m = t.match(/(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?\s*bpm\b/i))) return take(m, { kind: 'hr', unit: 'bpm', min: Number(m[1]), max: m[2] ? Number(m[2]) : null });
  if ((m = t.match(/(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?\s*%\s*(?:fc\s*max|fcm|fc)\b/i))) return take(m, { kind: 'hr', unit: 'pct_max', min: Number(m[1]), max: m[2] ? Number(m[2]) : null });
  if (words) for (const [re, zone] of WORD_ZONES) if ((m = t.match(re))) return take(m, { kind: 'zone', zone });
  return { intensity: { kind: 'none' }, rest: t };
}

/** Lecture tolérante : « 1:30 » vaut aussi une durée en tête d’étape. */
function parseMeasureLenient(t: string): { measure: Measure; rest: string } | null {
  const m = t.match(/^(\d{1,2}):(\d{2})(?![\d:])/);
  if (m) return { measure: { kind: 'time', seconds: mmss(m[1]!, m[2]!) }, rest: t.slice(m[0].length) };
  const r = parseMeasure(t);
  if (r) return r;
  // « 15 Z1 » : un nombre sans unité suivi d’une zone ou d’une allure vaut des minutes.
  const b = t.match(/^(\d{1,3})(?=\s+(?:z\s*\d|@)|\s*$)/i);
  return b ? { measure: { kind: 'time', seconds: Number(b[1]) * 60 }, rest: t.slice(b[0].length) } : null;
}

/** Lecture tolérante : la première durée ou distance de l’étape, avec les mots qui la précèdent. */
function findMeasure(t: string): { prefix: string; measure: Measure; rest: string } | null {
  const direct = parseMeasureLenient(t);
  if (direct) return { prefix: '', ...direct };
  const re = /(^|[\s(/])(?=\d)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const at = m.index + m[1]!.length;
    const r = parseMeasureLenient(t.slice(at));
    if (r) return { prefix: t.slice(0, at), ...r };
    re.lastIndex = at + 1;
  }
  return null;
}

/** Mots sans valeur dans une étape (« de footing », « ok ») ; ceux qui disent l’intensité facile. */
const EASY_WORDS = /\b(?:footing|endurance|sortie longue|sl)\b/i;
const FILLER = /(?<!allure\s)\b(?:de\s+|d')?(?:course|run|footing|endurance|sortie longue|ok)\b|^\s*(?:de|d'|du|à|en|:)\s+/gi;

type ParsedStep = Step & { implicit: boolean; walk?: boolean; recup?: boolean; lists?: { reps: number[] | null; kg: number[] | null } };
/** Lecture tolérante : texte sans durée ni distance (« lignes droites », « renfo »), rattaché à l’étape voisine. */
type LooseText = { type: 'text'; text: string };

/** Une étape ; `phase` est null quand elle doit être déduite de sa place. */
/** D-096 : « 10 squats », « 12 rép », « 8x pompes » : des répétitions, avec le nom de l’exercice. */
function parseReps(t: string): { measure: Measure; name: string | null; rest: string } | null {
  const m = t.match(/^(\d{1,3})\s*(?:[x×]\s*)?(?:(r[ée]p(?:[ée]titions?)?|reps?)(?![a-zà-ÿ]))?\s*(.*)$/i);
  if (!m) return null;
  const tail = m[3] ?? '';
  if (!m[2] && !/^[a-zà-ÿ]/i.test(tail)) return null;
  return { measure: { kind: 'reps', reps: Number(m[1]) }, name: null, rest: tail };
}

const KG = String.raw`\d{1,3}(?:[.,]\d{1,2})?\s*kg\b`;
const REPS_WORD = String.raw`(?:r[ée]p[ée]titions?|reps?|r[ée]p\.?)(?![a-zà-ÿ])`;
/** Ajoute une consigne à la fin d’une étape (« … » ou à la suite de celle qui y est déjà). */
function withNote(part: string, text: string): string {
  const q = part.match(/«\s*([^»]*?)\s*»\s*$/);
  return q ? `${part.slice(0, q.index).trimEnd()} « ${[q[1], text].filter(Boolean).join(' · ')} »` : `${part} « ${text} »`;
}

/**
 * D-210 · Le nom d’un exercice ne porte ni les répétitions ni les kilos : ils vont dans leurs champs. Une écriture de salle
 * courante est remise dans l’ordre de la notation avant lecture : « Presse 4x10 60kg R2' », « Développé couché 3 x 8 @ 40kg »,
 * « leg curl : 3×12, 25 kg », « 3 séries de 10 leg extension », « 4×8-10 presse 60kg », « presse (60 kg) », « 2×12kg » (paire).
 */
export function tidyStrengthPart(part: string): string {
  let t = part.trim();
  t = t.replace(new RegExp(String.raw`\(\s*(${KG})\s*\)`, 'gi'), '$1');
  t = t.replace(new RegExp(String.raw`(\S)\s+2\s*[x×*]\s*(${KG})`, 'gi'), '$1 $2');
  t = t.replace(new RegExp(String.raw`(^|\s)(?:à|@|avec|charge(?:\s+de)?)\s*(?=${KG})`, 'gi'), '$1');
  t = t.replace(new RegExp(String.raw`\b(\d{1,2})\s*s[ée]ries?\s*(?:de|x|×)\s*(\d{1,3})(?:\s*${REPS_WORD})?`, 'i'), '$1×$2');
  t = t.replace(new RegExp(String.raw`(\d{1,2}\s*[x×*]\s*\d{1,3})\s*${REPS_WORD}`, 'i'), '$1');
  // Une fourchette de répétitions : la première est l’objectif, la fourchette reste en consigne.
  const range = t.match(/(\d{1,2}\s*[x×*]\s*)(\d{1,3})\s*(?:-|–|à)\s*(\d{1,3})(?!\s*(?:kg|['"′″]|k?m\b|%))/i);
  if (range) t = withNote(t.replace(range[0], `${range[1]}${range[2]}`), `${range[2]} à ${range[3]} répétitions`);
  // Le nom d’abord : « Presse 4x10 60kg » → « 4x10 Presse 60kg » ; « Presse 10 reps 60kg » → « 10 Presse 60kg ».
  const head = t.match(/^([a-zà-ÿ][^\d«"()+]*?)\s*[:,–-]?\s*(\d{1,2}\s*[x×*]\s*\d{1,3})(?![\d'"′″]|[.,]\d|\s*(?:km|m)\b)[\s,]*(.*)$/i);
  if (head && !PHASE_WORDS.some(([re]) => re.test(head[1]!))) t = `${head[2]} ${head[1]!.trim()} ${head[3]}`.trim();
  else {
    const reps = t.match(new RegExp(String.raw`^([a-zà-ÿ][^\d«"()+]*?)\s*[:,–-]?\s*(\d{1,3})\s*${REPS_WORD}[\s,]*(.*)$`, 'i'));
    if (reps) t = `${reps[2]} ${reps[1]!.trim()} ${reps[3]}`.trim();
  }
  return t.replace(/\s+/g, ' ');
}

/** D-210 : des répétitions, des séries ou des kilos restés dans un nom d’exercice. */
export const NAME_HAS_DOSE = new RegExp(String.raw`\d\s*kg\b|\d\s*[x×*]\s*\d|\b\d+\s*${REPS_WORD}|\bs[ée]ries?\b`, 'i');

/** D-210 · Ce qu’un nom tapé avec sa dose (« Presse 4x10 60kg R1'30 ») range dans les champs ; null s’il n’y a rien à ranger. */
export interface NameSplit { name: string; sets: number | null; reps: number | null; kg: number | null; restSeconds: number | null; note: string | null }
export function splitExerciseName(text: string): NameSplit | null {
  if (!NAME_HAS_DOSE.test(text)) return null;
  const r = parseNotation(text, 'strength');
  const b = r.blocks[0];
  if (r.errors.length || r.blocks.length !== 1 || !b) {
    // Les kilos seuls (« Leg curl 25kg ») : pas de répétitions à lire, la charge sort du nom.
    const k = tidyStrengthPart(text).match(new RegExp(String.raw`^(.*?)\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*kg\b\s*(.*)$`, 'i'));
    const name = k ? exerciseName(`${k[1]} ${k[3]}`) : null;
    return k && name && !NAME_HAS_DOSE.test(name) ? { name, sets: null, reps: null, kg: Math.round(decimal(k[2]!) * 2) / 2, restSeconds: null, note: null } : null;
  }
  const [work, rest] = b.type === 'repeat' ? b.steps : [b];
  if (!work || work.type !== 'step' || !work.exercise || (b.type === 'repeat' && b.steps.length > 2)) return null;
  return {
    name: work.exercise.name,
    sets: b.type === 'repeat' ? b.times : null,
    reps: work.measure.kind === 'reps' ? work.measure.reps : null,
    kg: work.intensity.kind === 'load' ? work.intensity.min : null,
    restSeconds: rest?.type === 'step' && rest.measure.kind === 'time' ? rest.measure.seconds : null,
    note: work.note,
  };
}

/** D-096 : ce qui reste d’une étape de musculation, une fois la charge lue, est le nom de l’exercice. */
const exerciseName = (words: string) => {
  const w = words.replace(/[\s,;·]+/g, ' ').replace(/^[\s:–-]+|[\s:–-]+$/g, '').trim().slice(0, 80);
  return w ? w[0]!.toUpperCase() + w.slice(1) : null;
};

/**
 * D-196 · Cardio sur machine en salle : dans une séance de musculation, une durée suivie du seul nom d’une machine
 * (et de ses réglages) est une étape de cardio, plus un exercice : « échauffement 10' vélo effort 3/10 », « 10' tapis 6km/h 5% »,
 * « 12' rameur 2'10/500m ». « Marche », « marche rapide » : le tapis. Un nom d’exercice (« crunch vélo ») reste un exercice.
 * Décision 2026-12-08-seances-hybrides : en remise en forme (`outdoorWalk`), la marche sans machine nommée reste l’exercice
 * « Marche rapide » (dehors) ; « marche sur tapis » reste le tapis.
 */
const MACHINE_WORDS: [RegExp, Machine][] = [
  [/^(?:tapis(?: de course| roulant)?|treadmill)$/, 'treadmill'],
  [/^(?:velo )?elliptique$/, 'elliptical'],
  [/^(?:velo(?: d'appartement| stationnaire| assis| droit)?|bike|spinning|assault bike|air bike|home trainer)$/, 'bike'],
  [/^(?:rameur|aviron|rower)$/, 'rower'],
  [/^(?:stepper|escaliers?|escalier ou stepper|stairmaster|simulateur d'escalier)$/, 'stairs'],
  [/^(?:ski ?-?erg)$/, 'skierg'],
  [/^autre machine$/, 'other'],
];
const plain = (w: string) => w.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[’‘´`]/g, "'").toLowerCase().replace(/[\s,;·:–-]+/g, ' ').trim();
/** La machine nommée par ces mots, et ce qui décrit l’allure (« marche rapide ») ; null si ce n’est pas que cela. */
export function machineOf(words: string, outdoorWalk = false): { machine: Machine; how: string | null } | null {
  let w = plain(words).replace(/^(?:sur|au|en) (?:le |la |l')?/, '');
  const act = w.match(/^(marche|course|footing|jogging)(?: (rapide|inclinee|active|lente|tranquille|douce))?(?:$| (?:sur|au|en) (?:le |la |l')?)/);
  let how: string | null = null;
  if (act) {
    how = words.trim().split(/\s+/).slice(0, act[2] ? 2 : 1).join(' ');
    w = w.slice(act[0].length).trim();
    if (!w) return act[1] === 'marche' && !outdoorWalk ? { machine: 'treadmill', how: act[2] ? how : null } : null;
  }
  const hit = MACHINE_WORDS.find(([re]) => re.test(w));
  return hit ? { machine: hit[1], how } : null;
}
const decimal = (x: string) => Number(x.replace(',', '.'));
/** Réglages d’un palier écrits après la machine ; le reste doit nommer la machine. */
function cardioFrom(body: string, seconds: number, outdoorWalk = false): { cardio: Cardio; note: string | null } | null {
  if (seconds < 5 || seconds > 14_400) return null;
  const st: Stage = { seconds, level: null, speedKmh: null, inclinePct: null, cadence: null, watts: null, split500: null, rpe: null, note: null };
  const notes: string[] = [];
  let t = ` ${body} `;
  const take = (re: RegExp, set: (m: RegExpMatchArray) => boolean) => {
    const m = t.match(re);
    if (m && set(m)) t = t.replace(m[0], ' ');
  };
  const within = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
  take(/@?\s*(\d)\s*['′:](\d{2})\s*\/\s*500\s*m\b/i, (m) => { const v = mmss(m[1]!, m[2]!); return within(v, 60, 600) && ((st.split500 = v), true); });
  take(/(\d{1,2}(?:[.,]\d{1,2})?)\s*km\s*\/\s*h\b/i, (m) => { const v = decimal(m[1]!); return within(v, 0.5, 40) && ((st.speedKmh = v), true); });
  take(/(?:pente|inclinaison)\s*(?:de\s*)?(-?\d{1,2}(?:[.,]\d)?)\s*%|(-?\d{1,2}(?:[.,]\d)?)\s*%(?!\s*(?:ftp|fc|vma))(?:\s*(?:de\s+)?(?:pente|inclinaison))?/i,
    (m) => { const v = decimal(m[1] ?? m[2]!); return within(v, -10, 40) && ((st.inclinePct = v), true); });
  take(/\b(?:niveau|niv\.?|level|r[ée]sistance)\s*(\d{1,2})\b/i, (m) => { const v = Number(m[1]); return within(v, 1, 40) && ((st.level = v), true); });
  take(/(\d{2,3})\s*(?:rpm|tr\s*\/\s*min|tours?\s*\/\s*min|coups?\s*\/\s*min|spm|pas\s*\/\s*min)(?![a-zà-ÿ])/i, (m) => { const v = Number(m[1]); return within(v, 10, 250) && ((st.cadence = v), true); });
  take(/(\d{2,4})\s*w(?:atts?)?\b/i, (m) => { const v = Number(m[1]); return within(v, 1, 2500) && ((st.watts = v), true); });
  take(new RegExp(EFFORT, 'i'), (m) => { const v = Number(m[1]); return within(v, 1, 10) && ((st.rpe = v), true); });
  take(/\bz\s*([1-7])(?:\s*[-–]\s*z?\s*[1-7])?\b/i, (m) => (notes.push(m[0].replace(/\s+/g, '').toUpperCase()), true));
  const named = machineOf(t.replace(/[\s,;·]+/g, ' ').trim(), outdoorWalk);
  if (!named) return null;
  if (named.how) notes.unshift(named.how);
  return { cardio: { machine: named.machine, stages: [st] }, note: notes.join(' · ') || null };
}

function parseStep(raw: string, errors: NotationError[], lenient = false, inRepeat = false, strength = false, outdoorWalk = false): ParsedStep | LooseText | null {
  let t = raw.trim();
  let note: string | null = null;
  // D-214 : une note « … » d’abord, sinon "…" ; le guillemet des secondes (30" Planche « par côté ») n’ouvre pas la note.
  const q = t.match(/«\s*([^»]*?)\s*»\s*$/) ?? t.match(/"\s*([^"«»]*?)\s*"\s*$/);
  if (q && !(lenient && /\d\s*"\s*$/.test(t))) { note = q[1]!.slice(0, 200) || null; t = t.slice(0, q.index).trim(); }
  let sport: Sport | null = null;
  const gym = strength;
  // D-196 : en salle, « vélo » est la machine, pas une étape de vélo.
  for (const [re, s] of SPORT_WORDS) { const m = t.match(re); if (m && !(gym && s === 'cycling')) { sport = s; t = t.slice(m[0].length).replace(/^\s*:?\s*/, ''); break; } }
  // Une étape marquée « renfo » se lit comme de la musculation (répétitions, exercice), même dans une séance de course.
  if (isStrength(sport)) strength = true;
  let phase: Phase | null = null;
  for (const [re, p] of PHASE_WORDS) { const m = t.match(re); if (m) { phase = p; t = t.slice(m[0].length).replace(/^\s*:?\s*/, ''); break; } }
  if (!phase && /^r\s*(?=\d)/i.test(t)) { phase = 'recovery'; t = t.replace(/^r\s*/i, ''); }
  if (lenient && !phase && /^r\b\s*/i.test(t)) { phase = 'recovery'; t = t.replace(/^r\b\s*/i, ''); }
  // D-196 : « vélo 10' effort 3/10 », « rameur 12' » : la machine en tête passe après la durée.
  if (gym) { const h = t.match(/^([a-zà-ÿ'’ -]+?)\s*(?=\d)/i); if (h && machineOf(h[1]!, outdoorWalk)) t = `${t.slice(h[0].length)} ${h[1]!.trim()}`; }
  // D-233 : « marche 5' », « trot 200m » : le mot en tête passe après la durée.
  // La marche et le trot sans guillemets valent aussi pour une récupération ou une étape d’endurance (« course 2' Z2 »)
  // glissées dans une séance de salle : « 5×(2' Z2 + R2' marche) » se lit partout pareil.
  const free = !lenient && (!strength || phase === 'recovery' || phase === 'rest' || (sport !== null && !isStrength(sport)));
  if (free) { const h = t.match(GAIT_FIRST); if (h) t = `${t.slice(h[0].length)} ${h[1]!.trim()}`; }
  // D-184 : séries différentes, « 12/10/8 Tirage 10/12/14kg » : la première se lit comme d’habitude, la liste suit la carte.
  let lists: { reps: number[] | null; kg: number[] | null } | null = null;
  if (strength) {
    const rl = t.match(/^(\d{1,3}(?:\s*\/\s*\d{1,3})+)(?=\s)/);
    const reps = rl ? rl[1]!.split('/').map((x) => Number(x.trim())) : null;
    if (rl && reps) t = `${reps[0]}${t.slice(rl[0].length)}`;
    const kl = t.match(/(\d{1,3}(?:[.,]\d)?(?:\s*\/\s*\d{1,3}(?:[.,]\d)?)+)\s*kg\b/i);
    const kg = kl ? kl[1]!.split('/').map((x) => Math.round(Number(x.trim().replace(',', '.')) * 2) / 2) : null;
    if (kl && kg) t = t.replace(kl[0], `${kg[0]}kg`);
    if (reps || kg) lists = { reps, kg };
  }
  let found = lenient ? findMeasure(t) : (() => { const r = parseMeasure(t); return r ? { prefix: '', ...r } : null; })();
  if (!found && strength) { const r = parseReps(t); if (r) found = { prefix: '', measure: r.measure, rest: r.rest }; }
  if (!found) {
    // Lecture tolérante : « R descente en trottinant » = récupération libre, la consigne en note.
    if (lenient && phase === 'recovery') {
      return { type: 'step', phase, implicit: false, sport, measure: { kind: 'open' }, intensity: { kind: 'none' }, cadence: null, note: [t, note].filter(Boolean).join(' · ').slice(0, 200) || null };
    }
    // Dans une répétition : effort libre avec sa consigne (« montée up ») ; ailleurs : note de l’étape voisine.
    if (lenient && t) {
      if (inRepeat) return { type: 'step', phase: phase ?? 'work', implicit: phase === null, sport, measure: { kind: 'open' }, intensity: { kind: 'none' }, cadence: null, note: [t, note].filter(Boolean).join(' · ').slice(0, 200) };
      return { type: 'text', text: [t, note].filter(Boolean).join(' · ') };
    }
    errors.push({ item: raw, message: `« ${raw || '…'} » : durée ou distance attendue au début (ex. 15', 1h30, 400m, 10km)` });
    return null;
  }
  const meas = found;
  let body = `${meas.prefix} ${meas.rest}`;
  if (strength && meas.measure.kind === 'time' && phase !== 'recovery' && phase !== 'rest' && !lists) {
    const c = cardioFrom(body, meas.measure.seconds, outdoorWalk);
    if (c) return { type: 'step', phase: phase ?? 'work', implicit: phase === null, sport: null, measure: meas.measure, intensity: { kind: 'none' }, cadence: null, cardio: c.cardio, note: [c.note, note].filter(Boolean).join(' · ').slice(0, 200) || null };
  }
  // D-084 : un plafond cardiaque (« < 160 bpm ») reste une consigne écrite, pas une intensité enregistrée.
  const cap = lenient ? body.match(/(?:<|sous|max\.?|moins de)\s*(\d{2,3})\s*bpm/i) : null;
  if (cap) { body = body.replace(cap[0], ' '); note = [`sous ${cap[1]} bpm`, note].filter(Boolean).join(' · '); }
  let walk = false, recup = false;
  // D-233 : la marche et le trot sans guillemets deviennent la consigne de l’étape (« R1' marche » = « R1' « marche » »).
  const gait = free ? body.match(GAIT_AFTER) : null;
  if (gait) { body = body.replace(gait[0], ' '); note = [gait[1]!.toLowerCase().replace(/\s+/g, ' '), note].filter(Boolean).join(' · ').slice(0, 200); }
  let { intensity, rest } = parseIntensity(body, free);
  if (gait) { walk = /march/i.test(gait[0]); recup = !walk && intensity.kind === 'none'; }
  if (lenient) {
    // Les mots restants deviennent la note de l’étape : rien n’est perdu, rien n’est refusé.
    walk = /\bmarche\b/i.test(rest);
    recup = /\br[ée]cup/i.test(rest);
    if (intensity.kind === 'none' && EASY_WORDS.test(rest)) intensity = { kind: 'zone', zone: 2 };
    if (intensity.kind === 'none' && /\br[ée]cup/i.test(rest)) intensity = { kind: 'zone', zone: 1 };
    let words = rest.replace(FILLER, ' ').replace(/[\s,;·]+/g, ' ').replace(/^[\s:–-]+|[\s:–-]+$/g, '').trim();
    if (/^(?:(?:en|de|à|du|d'|et|avec|ou|la|le|les|au)\s*)+$/i.test(words)) words = '';
    if (words) note = [words, note].filter(Boolean).join(' · ').slice(0, 200);
    rest = '';
  }
  let left = rest.replace(/[\s,;·]+/g, ' ').trim();
  // D-096 : en musculation, les mots restants nomment l’exercice (« 10 squats », « 30" planche »).
  let exercise: Step['exercise'] = null;
  if (strength && left && phase !== 'recovery' && phase !== 'rest') {
    const n = exerciseName(left);
    // D-210 : un nom qui garde des répétitions ou des kilos (« Développé puis 3×8 22kg ») est à réécrire, jamais enregistré tel quel.
    if (n && !lenient && NAME_HAS_DOSE.test(n)) errors.push({ item: raw, message: `« ${n} » : répétitions ou kilos dans le nom de l’exercice ; écris-les à part, par exemple 3×10 presse 60kg` });
    if (n) exercise = { id: null, name: n };
    left = '';
  }
  if (left) errors.push({ item: raw, message: `« ${left} » non compris dans « ${raw} » (une note s’écrit entre guillemets : « … » ou "…")` });
  if (meas.measure.kind === 'time' && (meas.measure.seconds < 1 || meas.measure.seconds > 86400)) errors.push({ item: raw, message: `« ${raw} » : durée hors limites` });
  if (meas.measure.kind === 'distance' && (meas.measure.meters < 1 || meas.measure.meters > 1_000_000)) errors.push({ item: raw, message: `« ${raw} » : distance hors limites` });
  return { type: 'step', phase: phase ?? 'work', implicit: phase === null, ...(walk ? { walk } : {}), ...(recup ? { recup } : {}), ...(lists ? { lists } : {}), sport, measure: meas.measure, intensity, cadence: null, ...(exercise ? { exercise } : {}), note };
}

type Parsed = ParsedStep | { type: 'repeat'; times: number; steps: Parsed[]; format?: WodFormat };

/**
 * Décision 2026-12-08-formats-wod · « AMRAP 12'(…) », « EMOM 10'(…) », « E2MOM 20'(…) », « For time (…) »,
 * « For time 3×(…) », « For time cap 15' 3×(…) » : un bloc chronométré, en tête de ligne seulement.
 */
function wodHead(part: string): { format: WodFormat; times: number | null; body: string } | null {
  const a = part.match(/^amrap\s*(\d+)\s*(?:'|′|min)?\s*(\([\s\S]*\))$/i);
  if (a) return { format: { kind: 'amrap', minutes: Number(a[1]) }, times: 1, body: a[2]! };
  const e = part.match(/^e(\d*)mom\s*(\d+)\s*(?:'|′|min)?\s*(\([\s\S]*\))$/i);
  if (e) {
    const every = e[1] ? Number(e[1]) : 1;
    return { format: { kind: 'emom', everyMinutes: every }, times: Math.max(1, Math.round(Number(e[2]) / every)), body: e[3]! };
  }
  const f = part.match(/^for\s*time(?:\s*cap\s*(\d+)\s*(?:'|′|min)?)?\s*(?:(\d+)\s*[x×*]\s*)?(\([\s\S]*\))$/i);
  if (f) return { format: { kind: 'fortime', capMinutes: f[1] ? Number(f[1]) : null }, times: f[2] ? Number(f[2]) : 1, body: f[3]! };
  return null;
}

function parseSeq(text: string, depth: number, errors: NotationError[], lenient = false, strength = false, outdoorWalk = false): Parsed[] {
  const top = splitTop(text);
  if (!top) { errors.push({ item: text, message: 'Parenthèses mal fermées' }); return []; }
  // D-210 : en salle, une écriture courante (« Presse 4x10 60kg ») est remise dans l’ordre de la notation avant lecture.
  const parts = strength ? top.map((p) => (p.startsWith('(') ? p : tidyStrengthPart(p))) : top;
  const out: Parsed[] = [];
  const loose: { at: number; text: string }[] = [];
  for (let part of parts) {
    if (!part) {
      if (lenient) continue;
      errors.push({ item: text, message: 'Étape vide : un « + » en trop ?' }); continue;
    }
    // Tabata : 8 fois 20" d’effort et 10" de repos ; deux mouvements ou plus s’alternent (4 × A puis B).
    const tab = depth === 0 ? part.match(/^tabata\s*\(([\s\S]+)\)$/i) : null;
    if (tab) {
      const moves = (splitTop(tab[1]!) ?? [tab[1]!]).map((m) => m.replace(/^\d+\s*(?:"|″|s)\s*/i, '').trim()).filter(Boolean);
      const rounds = moves.length > 1 && 8 % moves.length === 0 ? 8 / moves.length : 8;
      const one = (moves.length > 1 && 8 % moves.length === 0 ? moves : moves.slice(0, 1)).map((m) => `20" ${m} + repos 10"`).join(' + ');
      part = `${rounds}×(${one})`;
    }
    const wod = depth === 0 ? wodHead(part) : null;
    if (wod) {
      const f = wod.format;
      if (f.kind === 'amrap' && (f.minutes < 1 || f.minutes > 60)) errors.push({ item: part, message: 'AMRAP : de 1 à 60 minutes' });
      if (f.kind === 'emom' && (f.everyMinutes > 10 || (wod.times ?? 1) > 50)) errors.push({ item: part, message: 'EMOM : un tour toutes les 1 à 10 minutes, 50 tours au plus' });
      if (f.kind === 'fortime' && f.capMinutes !== null && (f.capMinutes < 1 || f.capMinutes > 120)) errors.push({ item: part, message: 'For time : limite de 1 à 120 minutes' });
      if ((wod.times ?? 1) > 50) errors.push({ item: part, message: `« ${part} » : 50 tours au plus` });
      const steps = parseSeq(wod.body.slice(1, -1), depth + 1, errors, lenient, strength, outdoorWalk);
      const fixed: WodFormat = f.kind === 'amrap' ? { kind: 'amrap', minutes: Math.max(1, Math.min(60, f.minutes)) }
        : f.kind === 'emom' ? { kind: 'emom', everyMinutes: Math.max(1, Math.min(10, f.everyMinutes)) }
          : { kind: 'fortime', capMinutes: f.capMinutes === null ? null : Math.max(1, Math.min(120, f.capMinutes)) };
      if (steps.length) out.push({ type: 'repeat', times: Math.max(1, Math.min(50, wod.times ?? 1)), steps, format: fixed });
      continue;
    }
    // Lecture tolérante : « à la fin, 4×(20" + R40") » → la répétition, sans les mots devant.
    if (lenient) { const pre = part.match(/^[^\d()]*?(?=\d+\s*[x×*]\s*[\d(])/i); if (pre && pre[0]) part = part.slice(pre[0].length); }
    // « renfo 3×45" gainage » : le mot « renfo » devant la répétition vaut pour chacune de ses étapes.
    const rf = strength ? null : part.match(/^(?:renfo|renforcement|muscu|musculation)\s*:?\s*(?=\d+\s*[x×*])/i);
    if (rf) part = part.slice(rf[0].length);
    const r = part.match(/^(\d+)\s*[x×*]\s*([\s\S]+)$/i);
    if (r) {
      const times = Number(r[1]);
      if (times < 2 || times > 50) errors.push({ item: part, message: `« ${part} » : de 2 à 50 répétitions` });
      if (depth >= 2) { errors.push({ item: part, message: 'Une répétition peut en contenir une autre, pas davantage' }); continue; }
      let inner = r[2]!.trim();
      // D-242 : « 2×(20' Z3 + R5' Z2) « allure marathon » » : la consigne après la parenthèse va aux étapes d’effort.
      let groupNote: string | null = null;
      if (inner.startsWith('(')) {
        let dep = 0, close = -1;
        for (let k = 0; k < inner.length; k++) { if (inner[k] === '(') dep++; if (inner[k] === ')' && --dep === 0) { close = k; break; } }
        const q = close > 0 ? inner.slice(close + 1).match(/^\s*«\s*([^»]*?)\s*»\s*$/) : null;
        if (q) { groupNote = q[1] || null; inner = inner.slice(0, close + 1); }
      }
      // Lecture tolérante : « 8×(20" + R40") à la fin » → la répétition, les mots qui suivent en note.
      if (lenient && inner.startsWith('(')) {
        let dep = 0, close = -1;
        for (let k = 0; k < inner.length; k++) { if (inner[k] === '(') dep++; if (inner[k] === ')' && --dep === 0) { close = k; break; } }
        const tail = close > 0 ? inner.slice(close + 1).replace(/^[\s.,;]+/, '').trim() : '';
        if (close > 0 && tail) { loose.push({ at: out.length + 1, text: tail }); inner = inner.slice(0, close + 1); }
      }
      if (inner.startsWith('(') && inner.endsWith(')') && splitTop(inner.slice(1, -1)) !== null) inner = inner.slice(1, -1);
      // D-179 : en musculation, « 4×10 presse 60kg R2' » = 4 séries de 10 à 60 kg, 2' de récupération entre les séries.
      // D-242 : de même en endurance, « 3×10' Z4 R2' » = « 3×(10' Z4 + R2') ».
      else if (splitTop(inner)?.length === 1) {
        // D-208 : une consigne en fin de ligne (« 3×10 presse R1'30 « charge à choisir » ») reste avec l’exercice, la récupération en sort.
        const tail = inner.match(/\s*(«[^»]*»|"[^"]*")\s*$/);
        const head = tail ? inner.slice(0, tail.index) : inner;
        const rec = head.match(/^(.*\S)\s+((?:r|repos|r[ée]cup(?:[ée]ration)?)\s*\d[\d'"′″:]*(?:\s*(?:min|s|sec))?)$/i);
        if (rec) inner = `${rec[1]}${tail ? ` ${tail[1]}` : ''} + ${rec[2]}`;
      }
      if (rf) inner = (splitTop(inner) ?? [inner]).map((x) => (x.startsWith('(') || SPORT_WORDS.some(([re]) => re.test(x)) ? x : `renfo ${x}`)).join(' + ');
      const steps = parseSeq(inner, depth + 1, errors, lenient, strength, outdoorWalk);
      if (groupNote) {
        const work = steps.filter((x): x is ParsedStep => x.type === 'step' && x.phase !== 'recovery' && x.phase !== 'rest');
        for (const x of work.length ? work : steps.filter((y): y is ParsedStep => y.type === 'step')) x.note = [x.note, groupNote].filter(Boolean).join(' · ').slice(0, 200);
      }
      const n = Math.max(2, Math.min(50, times));
      // D-184 : une liste par série (« 12/10/8 », « 10/12/14kg ») devient le réglage de chaque série de la carte.
      for (const s of steps) {
        if (s.type !== 'step' || !s.lists) continue;
        const { reps, kg } = s.lists;
        s.perSet = Array.from({ length: n }, (_, k) => ({
          reps: s.measure.kind === 'reps' ? (reps?.[k] ?? reps?.[reps.length - 1] ?? s.measure.reps) : null,
          kg: s.intensity.kind === 'load' ? (kg?.[k] ?? kg?.[kg.length - 1] ?? s.intensity.min) : null,
        }));
      }
      if (steps.length) out.push({ type: 'repeat', times: n, steps });
      continue;
    }
    if (part.startsWith('(') && part.endsWith(')')) { out.push(...parseSeq(part.slice(1, -1), depth, errors, lenient, strength, outdoorWalk)); continue; }
    const s = parseStep(part, errors, lenient, depth > 0, strength, outdoorWalk);
    if (s?.type === 'text') { loose.push({ at: out.length, text: s.text }); continue; }
    if (s) out.push(s);
  }
  // Textes sans durée : en note de l’étape précédente (ou suivante en tête).
  for (const l of loose) {
    const target = out[l.at - 1] ?? out[l.at];
    if (target && target.type === 'step') target.note = [target.note, l.text].filter(Boolean).join(' + ').slice(0, 200);
    else if (target && target.type === 'repeat') {
      const st = target.steps[target.steps.length - 1];
      if (st && st.type === 'step') st.note = [st.note, l.text].filter(Boolean).join(' + ').slice(0, 200);
    } else errors.push({ item: l.text, message: `« ${l.text} » : durée ou distance attendue (ex. 15', 1h30, 400m, 10km)` });
  }
  return out;
}

const levelOf = (b: Parsed, sport: Sport): number =>
  b.type === 'repeat' ? Math.max(0, ...b.steps.map((x) => levelOf(x, sport))) : b.intensity.kind === 'none' ? 0 : stepLevel(b, sport).level;

/** Phases déduites : en tête, l’étape moins intense que la suite = échauffement ; en fin, = retour au calme. */
function settle(items: Parsed[], sport: Sport, inRepeat: boolean): Block[] {
  return items.map((b, i) => {
    if (b.type === 'repeat') return { type: 'repeat', times: b.times, steps: settle(b.steps, sport, true), ...(b.format ? { format: b.format } : {}) };
    const { implicit, walk, recup, lists, ...step } = b;
    if (implicit && recup && inRepeat) return { ...step, phase: 'recovery' };
    // Lecture tolérante : la marche est un échauffement en tête, un retour au calme en fin, sinon une récupération.
    if (implicit && walk && (inRepeat || items.length > 1)) return { ...step, phase: inRepeat ? 'recovery' : i === 0 ? 'warmup' : i === items.length - 1 ? 'cooldown' : 'recovery' };
    // D-196 : en salle, le cardio en tête de séance est l’échauffement ; en fin et facile, le retour au calme.
    if (implicit && step.cardio && !inRepeat && items.length > 1) {
      if (i === 0) return { ...step, phase: 'warmup' };
      if (i === items.length - 1 && step.cardio.stages.every((x) => x.rpe === null || x.rpe <= 4)) return { ...step, phase: 'cooldown' };
      return step;
    }
    if (!implicit || inRepeat || items.length < 2 || step.exercise) return step;
    const me = levelOf(b, sport);
    if (i === 0 && Math.max(...items.slice(1).map((x) => levelOf(x, sport))) > me) return { ...step, phase: 'warmup' };
    if (i === items.length - 1 && Math.max(...items.slice(0, -1).map((x) => levelOf(x, sport))) > me) return { ...step, phase: 'cooldown' };
    return step;
  });
}

export interface NotationOptions {
  /**
   * Lecture tolérante (D-085) : l’écriture libre d’un coach (« Footing 45' Z1-2 », « 3*(2km 4'40 + 400m Z1) »,
   * « 6x800m à 4:30/km (récup 1'30) »). Les mots non compris deviennent des notes au lieu d’erreurs.
   * Réservée à l’import ; l’éditeur reste strict.
   */
  lenient?: boolean;
  /** D-087 : zones écrites dans l’échelle des documents du fondateur (un cran plus bas que CoachOS). */
  shiftedZones?: boolean;
}

/** D-087 : « Z1-2 » ou « Z1-Z2 » dans un texte = l’échelle des documents du fondateur. */
export function detectShiftedZones(text: string): boolean {
  return /\bZ\s*1\s*-\s*Z?\s*2\b/i.test(text);
}

/** Texte → blocs, avec les erreurs à corriger (aucune perte silencieuse). */
/**
 * D-251 · Les guillemets du clavier valent ceux de l’IA : une note "…", “…”, „…“ ou mêlée (« …", "… ») devient « … ».
 * Le guillemet collé à un nombre reste celui des secondes (30" Z6 "30/30" : seul le second est une note). Un guillemet
 * seul laissé après une note fermée (« retour au calme » ") est retiré.
 */
export function normalizeQuotes(text: string): string {
  return text
    .replace(/[“„‟]\s*([^“„‟”«»"+()]*?)\s*[”“"»]/g, (_m, note: string) => `« ${note} »`)
    .replace(/[“„‟]/g, '"')
    .replace(/(^|[^\d\s])\s*”/g, (m) => m.replace('”', '"'))
    .replace(/(^|[\s(+])"\s*([^"«»+()]*?)\s*["»]/g, (_m, pre: string, note: string) => `${pre}« ${note} »`)
    .replace(/«\s*([^"«»+()]*?)\s*"/g, (_m, note: string) => `« ${note} »`)
    .replace(/»\s*["«»](?=\s*(?:$|[+)]))/g, '»');
}

export function parseNotation(text: string, sport: Sport, opts: NotationOptions = {}): NotationResult {
  const errors: NotationError[] = [];
  const lenient = Boolean(opts.lenient);
  const clean = normalizeQuotes(lenient ? normalizeCoachWriting(text, { shiftedZones: opts.shiftedZones }) : text).replace(/\s+/g, ' ').trim();
  if (!clean) return { blocks: [], errors };
  const parsed = parseSeq(clean, 0, errors, lenient, isStrength(sport), sport === 'fitness');
  return { blocks: settle(parsed, sport, false), errors };
}

const p2 = (n: number) => String(n).padStart(2, '0');
/** « 4'40 » ou « 4'15-4'25 » (la seconde minute peut manquer : « 4:15-25 »). */
function paceText(a: string, b: string, c?: string, d?: string): string {
  return `@${Number(a)}'${b}${d ? `-${Number(c ?? a)}'${d}` : ''}/km`;
}

/**
 * D-085 : écriture libre d’un coach → notation de l’éditeur. Chaque règle vient de programmes réels du fondateur.
 * Ce qui reste incompris est gardé en note par la lecture tolérante.
 */
export function normalizeCoachWriting(text: string, opts: { shiftedZones?: boolean } = {}): string {
  let s = ` ${text} `
    .replace(/[’‘´`]/g, "'").replace(/[”“]/g, '"').replace(/''/g, '"').replace(/\t/g, ' ').replace(/\u00a0/g, ' ');
  // Pyramide : « 1' – 2' – 3' – 2' – 1' Z4 avec R1' entre chaque ».
  s = s.replace(/((?:\d+'\d*\s*[-–—]\s*){2,}\d+'\d*)\s*(Z\s*\d(?:\s*-\s*Z?\d)?)?\s*(?:avec\s+)?(R\s*[\d'"]+(?:k?m)?)\s*entre\s+chaque/gi,
    (_m, list: string, z: string | undefined, r: string) => list.split(/\s*[-–—]\s*/).map((d, i, a) => `${d}${z ? ` ${z}` : ''}${i < a.length - 1 ? ` + ${r}` : ''}`).join(' + '));
  s = s.replace(/[–—]/g, '-');
  // « 2ou3*( » : la première valeur ; « 25' min » → 25'.
  s = s.replace(/(\d+)\s*ou\s*\d+\s*([x×*])/gi, '$1$2').replace(/'\s*mins?\b/gi, "'");
  // « 15'' Z1 + … + 10'' Z1 » en tête ou en fin de séance construite : des minutes (coquille fréquente).
  s = s.replace(/^([^\d+]*?)(\d{2})"\s*(z\s*[12])(?=\s*\+)/i, "$1$2' $3").replace(/(\+\s*)(\d{2})"\s*(z\s*[12])\s*$/i, "$1$2' $3");
  // Séance d’une seule étape « Footing 45'' Z1 » : des minutes.
  if (!/[+×*]/.test(s)) s = s.replace(/(^|\s)([1-9]\d)"(?=\s*(?:z\s*\d|[a-zà-ÿ]|$))/i, "$1$2'");
  // Allure entre parenthèses : « (8:30-9:00) ».
  s = s.replace(/\(\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*(?:\/\s*km)?\s*\)/g, (_m, a, b, c, d) => paceText(a, b, c, d));
  // Estimations et totaux entre parenthèses : « (~7 km) », « (≈ 45') », « (20') », « (1h04) ».
  s = s.replace(/\(\s*[~≈][^()]*\)/g, ' ').replace(/\(\s*\d+\s*(?:'|min|h\d*)\s*\)/gi, ' ');
  // Séparateurs écrits en toutes lettres.
  s = s.replace(/,?\s+puis\s+/gi, ' + ');
  // Distances : « 1k » → 1km, « 2km5 » → 2,5km.
  s = s.replace(/(\d)\s*k(?![a-zà-ÿ])/gi, '$1km').replace(/(\d+)km(\d)(?![\d'":,.])/gi, '$1,$2km');
  // Zones en fourchette : « Z1-2 », « Z1-Z2 » → la plus haute ; « EF » = endurance fondamentale (Z2).
  // D-087 : dans l’échelle des documents du fondateur, « Z1-2 » et « Z1 » = Z2 (endurance), puis un cran plus haut.
  s = s.replace(/\bZ\s*(\d)(?:\s*-\s*Z?\s*(\d))?\b/gi, (_m, a: string, b?: string) => {
    const top = Number(b ?? a);
    if (!opts.shiftedZones) return `Z${top}`;
    return `Z${Math.min(7, top <= 2 && Number(a) === 1 ? 2 : top + 1)}`;
  })
    .replace(/(?<![a-zà-ÿ])(?:ef|e\.f\.?)\s+(?=[^+]*?\bZ\s*\d)/gi, '').replace(/(?<![a-zà-ÿ])(?:ef|e\.f\.?)(?![a-zà-ÿ])/gi, 'Z2');
  // Durée en fourchette « 30-35' » : la plus courte, l’autre en note.
  s = s.replace(/(?<![\d':])(\d+)\s*-\s*(\d+)\s*'(?!\d)/g, "$1' jusqu'à $2'");
  // Allures écrites « 4:50/km », « à 7:45-8:00/km », « à 4:50 ».
  s = s.replace(/(?:(?<![a-zà-ÿ])à\s*|@\s*)?(\d{1,2})[:'](\d{2})(?:\s*-\s*(?:(\d{1,2})[:'])?(\d{2}))?\s*(?:min)?\s*\/\s*km/gi, (_m, a, b, c, d) => paceText(a, b, c, d));
  s = s.replace(/(?<![a-zà-ÿ])à\s*(\d{1,2})[:'](\d{2})(?:\s*-\s*(?:(\d{1,2})[:'])?(\d{2}))?(?![\d\/])/gi, (_m, a, b, c, d) => paceText(a, b, c, d));
  // Distance suivie d’un temps : allure (« 2km 4'40 ») ou temps de passage d’une fraction courte (« 400m 1'25" »).
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*(km|m)((?:\s+(?:up|down|en\s+côte|côte|montée))?)\s+(\d{1,2})[:'](\d{2})"?(?:\s*-\s*(?:(\d{1,2})[:'])?(\d{2}))?(?![\d'"])/gi,
    (_m, v: string, u: string, w: string, a: string, b: string, c?: string, d?: string) => {
      const meters = u.toLowerCase() === 'km' ? Number(v.replace(',', '.')) * 1000 : Number(v);
      const t1 = Number(a) * 60 + Number(b);
      if (meters > 0 && meters < 1000 && t1 < 150) {
        const per = Math.round((t1 * 1000) / meters);
        return `${v}${u}${w} @${Math.floor(per / 60)}'${p2(per % 60)}/km`;
      }
      return `${v}${u}${w} ${paceText(a, b, c, d)}`;
    });
  // Durée suivie d’une allure : « 12' 4:55 ».
  s = s.replace(/(\d+\s*(?:'|"|min|h\d*))\s+(\d{1,2}):(\d{2})(?:\s*-\s*(?:(\d{1,2}):)?(\d{2}))?(?![\d'"\/])/gi, (_m, t, a, b, c, d) => `${t} ${paceText(a, b, c, d)}`);
  // Récupération en fin de répétition : « 6x800m @… (récup 1'30) », « 2×30' séparés par R2' », « 4*1500m @… R2' ».
  s = s.replace(/(\d+)\s*[x×*]\s*([^()+]+?)\s*\(\s*(?:récup(?:ération)?|recup|r)\s*:?\s*([^()]+?)\s*\)/gi, '$1×($2 + R$3)');
  s = s.replace(/(\d+)\s*[x×*]\s*([^()+]+?)\s+séparée?s?\s+par\s+(R\s*[\d'",.]+(?:k?m)?)/gi, '$1×($2 + $3)');
  s = s.replace(/(\d+)\s*[x×*]\s*(\d[^()+]*?)\s+(R\s*\d[\d'",.]*(?:k?m)?)(?=\s*(?:\+|\)|$))/gi, '$1×($2 + $3)');
  // Récupération collée à l’effort : « (4km @… R500m) » → « (4km @… + R500m) ».
  s = s.replace(/([^+(\s])\s+(R\s*\d[\d'",.]*(?:k?m)?)(?=\s*(?:\)|$))/g, '$1 + $2');
  // Répétition collée à l’étape précédente : « 15' Z2 4*1500m » → « 15' Z2 + 4*1500m ».
  s = s.replace(/([^\s+(,])\s+(\d+\s*[x×*]\s*[\d(])/g, '$1 + $2');
  // « R1 » sans unité = minutes.
  s = s.replace(/\bR\s*(\d+)(?=\s*(?:\+|\)|$))/g, "R$1'");
  // Marques de suivi et jours en fin de ligne : « ok », « Mardi ».
  for (let i = 0; i < 2; i++) s = s.replace(/[\s.!?]+(?:ok|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)[\s.!?]*$/i, ' ');
  return s.replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '');
}

// ---------- Blocs → texte ----------

const pad = (n: number) => String(n).padStart(2, '0');
function fmtTime(s: number): string {
  if (s < 60) return `${s}"`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h && !sec) return `${h}h${m ? pad(m) : ''}`;
  if (!h && !sec) return `${m}'`;
  return `${h * 60 + m}'${pad(sec)}`;
}
const fmtPace = (s: number) => `${Math.floor(s / 60)}'${pad(s % 60)}`;
const rng = (a: number, b: number | null, unit: string) => `${a}${b !== null && b !== a ? `-${b}` : ''}${unit}`;

function fmtMeasure(m: Measure): string {
  if (m.kind === 'time') return fmtTime(m.seconds);
  if (m.kind === 'distance') return m.meters >= 1000 && m.meters % 100 === 0 ? `${String(m.meters / 1000).replace('.', ',')}km` : `${m.meters}m`;
  if (m.kind === 'reps') return `${m.reps} rép`;
  return 'libre';
}
function fmtIntensity(i: Intensity, words = false): string {
  switch (i.kind) {
    case 'zone': return words ? ZONE_WORDS[i.zone as Zone] : `Z${i.zone}`;
    case 'pace': {
      // Allure : la plus lente d’abord, comme on la lit (« 4'30-4'15 »).
      const slow = i.max ?? i.min, fast = i.min;
      return `@${fmtPace(slow)}${slow !== fast ? `-${fmtPace(fast)}` : ''}/${i.unit === 'per_100m' ? '100m' : 'km'}`;
    }
    case 'rpe': return `effort ${rng(i.min, i.max, '')}/10`;
    case 'power': return i.unit === 'pct_ftp' ? rng(i.min, i.max, '%FTP') : rng(i.min, i.max, 'W');
    case 'hr': return i.unit === 'bpm' ? rng(i.min, i.max, 'bpm') : rng(i.min, i.max, '%FC');
    case 'load': return rng(i.min, i.max, 'kg').replace(/\./g, ',');
    default: return '';
  }
}

/** D-196 · Réglages d’un cardio à un seul palier, relus par cardioFrom. */
function fmtStage(x: Stage): string {
  const n = (v: number) => String(v).replace('.', ',');
  return [
    x.level !== null ? `niveau ${x.level}` : '', x.speedKmh !== null ? `${n(x.speedKmh)}km/h` : '', x.inclinePct !== null ? `${n(x.inclinePct)}%` : '',
    x.cadence !== null ? `${x.cadence}rpm` : '', x.watts !== null ? `${x.watts}W` : '',
    x.split500 !== null ? `${Math.floor(x.split500 / 60)}'${String(x.split500 % 60).padStart(2, '0')}/500m` : '', x.rpe !== null ? `effort ${x.rpe}/10` : '',
  ].filter(Boolean).map((v) => ` ${v}`).join('');
}

function fmtStep(s: Step, sport: Sport, inRepeat: boolean, explicit: boolean, words: boolean): string {
  const sp = s.sport && s.sport !== sport ? `${SPORT_WORD[s.sport] ?? ''} ` : '';
  let ph = '';
  if (s.phase === 'recovery') ph = 'R';
  else if (s.phase === 'rest') ph = 'repos ';
  else if (explicit || (inRepeat && s.phase !== 'work') || s.phase === 'other') ph = `${PHASE_WORD[s.phase]} `;
  const gym = isStrength(sport) || isStrength(s.sport);
  const intensity = fmtIntensity(s.intensity, words && !gym);
  // D-096 : « 10 Squat 40kg », « 30" Planche ».
  // D-164 : un cardio en paliers s’écrit par sa durée et son nom ; ses paliers ne passent pas par la notation rapide.
  // D-184 : séries différentes, « 12/10/8 Tirage 10/12/14kg ».
  const each = inRepeat && s.perSet ? s.perSet : null;
  const reps = s.measure.kind === 'reps' ? (each ? each.map((p) => p.reps ?? (s.measure as { reps: number }).reps).join('/') : String(s.measure.reps)) : null;
  const load = each && s.intensity.kind === 'load' ? `${each.map((p) => String(p.kg ?? (s.intensity as { min: number }).min).replace('.', ',')).join('/')}kg` : intensity;
  const measure = s.cardio ? `${fmtMeasure(s.measure)} ${cardioName(s)}${s.cardio.stages.length === 1 ? fmtStage(s.cardio.stages[0]!) : ''}` : s.exercise ? (reps !== null ? `${reps} ${s.exercise.name}` : `${fmtMeasure(s.measure)} ${s.exercise.name}`) : fmtMeasure(s.measure);
  return `${sp}${ph}${measure}${load ? ` ${load}` : ''}${!s.note ? '' : !gym && GAIT_ONLY.test(s.note) ? ` ${s.note}` : ` « ${s.note} »`}`;
}

function fmtSeq(blocks: Block[], sport: Sport, inRepeat: boolean, explicit: Set<string>, path: string, words: boolean): string {
  return blocks.map((b, i) => {
    const p = `${path}${i}`;
    if (b.type === 'repeat') {
      const inner = fmtSeq(b.steps, sport, true, explicit, `${p}.`, words);
      const f = b.format;
      if (f?.kind === 'amrap') return `AMRAP ${f.minutes}'(${inner})`;
      if (f?.kind === 'emom') return `${f.everyMinutes === 1 ? 'EMOM' : `E${f.everyMinutes}MOM`} ${b.times * f.everyMinutes}'(${inner})`;
      if (f?.kind === 'fortime') return `For time ${f.capMinutes ? `cap ${f.capMinutes}' ` : ''}${b.times > 1 ? `${b.times}×` : ''}(${inner})`;
      return b.steps.length === 1 && b.steps[0]!.type === 'step' ? `${b.times}×${inner}` : `${b.times}×(${inner})`;
    }
    return fmtStep(b, sport, inRepeat, explicit.has(p), words);
  }).join(' + ');
}

function phasesDiffer(a: Block[], b: Block[], path: string, out: Set<string>) {
  a.forEach((x, i) => {
    const y = b[i];
    const p = `${path}${i}`;
    if (!y) return;
    if (x.type === 'repeat' && y.type === 'repeat') phasesDiffer(x.steps, y.steps, `${p}.`, out);
    else if (x.type === 'step' && y.type === 'step' && x.phase !== y.phase) out.add(p);
  });
}

/**
 * Blocs → texte relisible par `parseNotation` (phases écrites seulement quand elles ne se déduisent pas).
 * D-233 : `words` écrit les zones en mots, pour un élève débutant ; la musculation garde l’effort sur 10.
 */
export function toNotation(blocks: Block[], sport: Sport, opts: { words?: boolean } = {}): string {
  const explicit = new Set<string>(), words = Boolean(opts.words);
  const first = fmtSeq(blocks, sport, false, explicit, '', words);
  phasesDiffer(blocks, parseNotation(first, sport).blocks, '', explicit);
  return explicit.size ? fmtSeq(blocks, sport, false, explicit, '', words) : first;
}

/** D-233 : les débutants s’entraînent au ressenti (mots), les autres par zones. */
export const writesInWords = (level: string | null | undefined): boolean => level === 'beginner';

const zoned = (b: Block, sport: Sport): Block => {
  if (b.type === 'repeat') return { ...b, steps: b.steps.map((x) => zoned(x, sport)) };
  if (b.intensity.kind !== 'rpe' || isStrength(sport) || isStrength(b.sport)) return b;
  return { ...b, intensity: { kind: 'zone', zone: stepLevel(b, sport).level } };
};
/** D-233 : en endurance, un effort sur 10 écrit par l’IA devient la zone de même niveau (même barème que le profil de séance). */
export const effortToZones = (blocks: Block[], sport: Sport): Block[] => blocks.map((b) => zoned(b, sport));
