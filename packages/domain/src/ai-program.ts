import { z } from 'zod';
import { addDays, isLocalDate, weekStart, type LocalDate } from './dates';
import { checkDictation, type DictationLine } from './ai-dictation';
import type { ProgramRisk } from './program';
import { METHOD_PHASE_LABELS, METHOD_PROMPT, type MethodSkeleton } from './program-method';
import type { Sport } from './sports';
import { structureTotals, type Block } from './structure';
import { SPORTS } from './workout';
import { isStrength } from './sports';

/**
 * IA-3 (D-191) · Un programme rédigé par l’agent. Le coach écrit sa demande pour un élève ou un groupe ; l’agent lit nos
 * données (groupe, niveaux, repères, charges réalisées, bibliothèque, machines, séances déjà prévues, méthode) et rend
 * un brouillon : semaines, intention, séances en notation CoachOS. Le serveur relit chaque séance (parseNotation) et
 * contrôle les bornes et la progression ; ce qui échoue est montré, jamais corrigé en silence (D-233 : seule l’écriture
 * suit le niveau, zones ou mots). Rien n’est publié : « Enregistrer en brouillon » crée des séances non publiées.
 */

export const AI_PROGRAM_PROMPT_VERSION = 'program-v10'; // v10 (décision 2026-12-08-programmes-coachos) : règles de remise en forme, Hyrox et CrossFit ; v9 (D-261) : méthode CoachOS tirée de Foulée et squelette calculé ; v8 (D-250) : programme long écrit par tranches ; v2 (D-196) : échauffement sur machine cardio en salle ; v3 (D-210) : nom d’exercice sans dose ; v4 (D-233) : zones ou mots, jamais RPE ; v5 (D-239) : demande longue lue en entier, titre de 60 caractères ; v6 (D-240) : modification d’un programme proposé ; v7 (D-242) : étape d’endurance qui commence par sa durée
/** D-250 : jusqu’à un an. Au-delà de AI_PROGRAM_CHUNK_WEEKS, l’IA écrit le programme par tranches enchaînées. */
export const AI_PROGRAM_MAX_WEEKS = 52;
/** D-250 : semaines écrites par appel (un appel tient en deux minutes). */
export const AI_PROGRAM_CHUNK_WEEKS = 12;
/** Séances au plus d’un programme complet (enregistrement en une fois). */
export const AI_PROGRAM_MAX_SESSIONS = AI_PROGRAM_MAX_WEEKS * 6;
/** D-239 : la demande du coach peut être longue et détaillée (objectif, chrono, volume actuel, jours, contraintes…). */
export const AI_PROGRAM_REQUEST_MAX = 10_000;
/** D-240 : modifications successives d’un même programme, et longueur totale de la demande et des modifications. */
export const AI_PROGRAM_MAX_REVISIONS = 10;
export const AI_PROGRAM_HISTORY_MAX = 40_000;
const MAX_PER_WEEK = 6;
const MAX_SESSION_SECONDS = 4 * 3600;

export const programRequestSchema = z.object({
  text: z.string().trim().min(3, { message: 'Écris ta demande' }).max(AI_PROGRAM_REQUEST_MAX, { message: '10 000 caractères au plus' }),
  weeks: z.number().int().min(1, { message: '1 semaine au moins' }).max(AI_PROGRAM_MAX_WEEKS, { message: `${AI_PROGRAM_MAX_WEEKS} semaines au plus` }),
  startMonday: z.string().refine(isLocalDate, { message: 'Date invalide' }).refine((d) => isLocalDate(d) && weekStart(d) === d, { message: 'Choisis un lundi' }),
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('athlete'), id: z.string().uuid() }).strict(),
    z.object({ kind: z.literal('team'), id: z.string().uuid() }).strict(),
  ]),
}).strict();
export type ProgramRequest = z.output<typeof programRequestSchema>;

/**
 * D-240 · Modifier un programme proposé : ce que le coach ajoute ou veut changer, et ses retouches de séances
 * (semaine, rang de la séance dans la semaine relue, notation) pour que l’IA reparte de ce qu’il a sous les yeux.
 */
export const programRevisionSchema = z.object({
  suggestionId: z.string().uuid(),
  text: z.string().trim().min(3, { message: 'Écris ce que tu veux changer ou ajouter' }).max(AI_PROGRAM_REQUEST_MAX, { message: '10 000 caractères au plus' }),
  edits: z.array(z.object({
    semaine: z.number().int().min(1).max(AI_PROGRAM_MAX_WEEKS),
    index: z.number().int().min(0).max(20),
    notation: z.string().trim().max(700, { message: '700 caractères au plus' }),
  }).strict()).max(120).default([]),
}).strict();
export type ProgramRevision = z.output<typeof programRevisionSchema>;
/** D-250 · Écrire la tranche suivante d’un programme long. */
export const programContinueSchema = z.object({ suggestionId: z.string().uuid() }).strict();
export type ProgramEdit = ProgramRevision['edits'][number];

/**
 * Sortie de l’IA. D-239 : le format envoyé au modèle ne porte pas de longueur ; des bornes serrées ici rejetaient tout
 * le programme pour une remarque ou une intention un peu longue. Les bornes ne sont plus que des garde-fous larges ;
 * ce qui sort du cadre (semaine en trop, séances en trop, titre long) devient un risque lu par checkProgramDraft.
 */
const TITLE_MAX = 120;
/** checkDictation lit 30 lignes au plus : au-delà, la séance est signalée plutôt que tronquée en silence. */
const SESSION_MAX_LINES = 30;
const sessionOut = z.object({ jour: z.number().int().min(1).max(7), sport: z.enum(SPORTS), titre: z.string().max(1000), lignes: z.array(z.string().max(2000)).max(60) }).strict();
export const programDraftSchema = z.object({
  status: z.enum(['ready', 'abstain']),
  intention: z.string().max(8000),
  semaines: z.array(z.object({ numero: z.number().int().min(1).max(2 * AI_PROGRAM_MAX_WEEKS), intention: z.string().max(4000), seances: z.array(sessionOut).max(21) }).strict()).max(2 * AI_PROGRAM_MAX_WEEKS),
  remarque: z.string().max(8000),
}).strict();
export type ProgramDraft = z.output<typeof programDraftSchema>;

export const AI_PROGRAM_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'intention', 'semaines', 'remarque'],
  properties: {
    status: { type: 'string', enum: ['ready', 'abstain'] },
    intention: { type: 'string' },
    semaines: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['numero', 'intention', 'seances'],
        properties: {
          numero: { type: 'integer' },
          intention: { type: 'string' },
          seances: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false, required: ['jour', 'sport', 'titre', 'lignes'],
              properties: { jour: { type: 'integer', enum: [1, 2, 3, 4, 5, 6, 7] }, sport: { type: 'string', enum: [...SPORTS] }, titre: { type: 'string' }, lignes: { type: 'array', items: { type: 'string' } } },
            },
          },
        },
      },
    },
    remarque: { type: 'string' },
  },
} as const;

/**
 * Décision 2026-12-08-programmes-coachos · L’IA du programme connaît chaque spécialité hybride comme un spécialiste :
 * mêmes repères que les séances et programmes CoachOS (OMS, ordre de la course Hyrox, WOD de référence).
 */
const HYBRID_RULES = [
  'Remise en forme, Hyrox et CrossFit (sport fitness, hyrox ou crossfit) : séances par exercices, comme la musculation, avec les formats chronométrés de la notation : AMRAP 12\'(10 wall ball + 15 burpees), EMOM 10\'(5 tractions + 10 pompes), E2MOM 20\'(…), For time cap 15\' 3×(…), Tabata(burpees). Un seul format par bloc ; un EMOM laisse au moins 15 s de repos par minute.',
  'Remise en forme : repères de l’OMS (150 à 300 min d’activité modérée par semaine, renforcement de tous les grands muscles au moins 2 jours ; après 65 ans, équilibre et force au moins 3 jours). Débutant : marche, gestes du quotidien (assis-debout) et renforcement léger, effort 6/10 au plus, jamais deux jours de suite. Dehors, la marche s’écrit 20\' marche rapide effort 4/10.',
  'Hyrox : la course compte 8 × 1 km, chacun suivi d’un atelier, dans cet ordre : 1km SkiErg, 50m traîneau poussé, 50m traîneau tiré, 80m burpee broad jump, 1km rameur, 200m marche du fermier, 100m fentes avec sandbag, 100 wall ball. Chaque semaine : course facile, course sous fatigue (un kilomètre puis un atelier), force (squat, soulevé de terre, fentes, portés), technique des ateliers. Une demi-simulation toutes les 3 à 4 semaines, la simulation complète au plus une fois, 3 à 6 semaines avant la course ; affûtage la dernière semaine.',
  'CrossFit : le débutant apprend squat, développé et soulevé de terre à vide puis chargés avant l’intensité, avec des mouvements adaptés (tractions avec élastique, box basse) ; pas de kipping sans 5 tractions strictes. Chaque semaine : force, haltérophilie, gymnastique, WOD courts et un travail cardio long. Un WOD de référence (Cindy, Helen, Karen, Fran…) au début et à la fin d’un cycle, même version, pour mesurer le progrès.',
];

export const AI_PROGRAM_SYSTEM_PROMPT = [
  'Rôle : assistant interne d’un coach d’endurance et de musculation. Tu rédiges un brouillon de programme que le coach relira, corrigera et enregistrera lui-même. La décision est humaine ; rien n’est publié.',
  'Avant d’écrire, lis ce qui est utile avec les outils : lireEleve ou lireGroupe (niveau, repères), lireChargesRecentes (charges réellement faites), lireSeancesPrevues (séances déjà au calendrier, à ne pas doubler), listerExercices (bibliothèque et machines de la salle). Une dizaine d’appels au plus.',
  'La demande du coach peut être longue et détaillée : lis-la en entier et suis chacune de ses consignes (objectif, chrono, volume actuel, jours, contraintes) ; si l’une est impossible, dis-le dans remarque.',
  'Rends exactement le nombre de semaines demandé (ou celles de la tranche, voir Programme long), numérotées à partir de 1, avec l’intention de chaque semaine en une phrase. Chaque séance : jour (1 = lundi … 7 = dimanche), sport, titre court (60 caractères au plus), lignes dans la notation de CoachOS (la même que pour une séance dictée : 4×10 presse à cuisses 60kg R2\', 3×(8\' Z4 + R2\'), échauffement 10\' Z1, 3×45" gainage).',
  'Intensité en course, trail, vélo et natation : jamais RPE ni effort sur 10. Suis « ecriture » du contexte : « zones » = Z1 à Z7 (Z1 récupération, Z2 endurance facile, Z3 endurance active, Z4 seuil, Z5 allure 5 km, Z6 VMA, Z7 vitesse) ; « mots » (élève débutant, au ressenti) = très facile, facile, modéré, soutenu, dur, très dur, vite, dans le même ordre : échauffement 10\' très facile, 6×(1\' soutenu + R1\' marche). Une récupération en marchant ou en trottinant s’écrit R1\' marche ou R2\' trot. En musculation, l’effort s’écrit effort 7/10.',
  'En endurance, chaque étape commence par sa durée ou sa distance ; le nom de la séance va en consigne entre « » juste après l’étape ou la parenthèse qu’elle décrit : 40\' Z2 « footing », jamais footing 40\' Z2 ; 2×(20\' Z3 + R5\' Z2) « allure marathon » ; des lignes droites : 6×(80m Z6 + R80m trot) « lignes droites », jamais 6 lignes droites. Du renforcement dans une séance de course, trail, vélo ou natation commence par renfo, sur sa propre ligne : renfo 3×45" gainage, renfo 3×15 montées sur pointes « mollets ». Une consigne entre « » ne contient ni + ni parenthèses : « environ 250 m de dénivelé positif », jamais « 250 m D+ ».',
  'Musculation en salle : la première ligne est l’échauffement sur une machine cardio, avec le mot échauffement, la durée, la machine et l’effort : échauffement 10\' vélo effort 3/10. Machines : tapis, vélo, elliptique, rameur, stepper, SkiErg ; réglages possibles : niveau 6, 6km/h, 5%, 90rpm, 2\'10/500m. La marche s’écrit sur le tapis (échauffement 10\' tapis 5km/h 5%), jamais comme un exercice. Retour au calme éventuel en dernière ligne : calme 5\' vélo effort 2/10.',
  'Le nom de l’exercice ne porte ni séries, ni répétitions, ni kilos : 4×10 presse à cuisses 60kg, jamais « presse à cuisses 4×10 » ni « 3 séries de 10 presse ». Une fourchette s’écrit en consigne : 4×8 presse à cuisses 60kg « 8 à 10 répétitions ».',
  'Charges : pars des charges réalisées quand elles existent ; sinon n’écris pas de kilos et ajoute la consigne « charge à choisir » entre guillemets après l’exercice. Pas de pourcentage du maximum.',
  'Progression : en musculation, pas plus de 10 % de volume en plus d’une semaine à l’autre ; en endurance, la hausse suit la méthode CoachOS ci-dessous. Une semaine plus légère toutes les 3 ou 4 semaines, au plus 6 séances par semaine, jamais deux séances le même jour.',
  'Exercices : le nom exact de la bibliothèque ou des machines quand il existe ; sinon le mot du coach. N’invente pas de données sur l’élève.',
  ...HYBRID_RULES,
  'Si la demande est impossible ou dangereuse (trop de séances, objectif irréaliste, avis médical), réponds status « abstain », semaines vides, et explique dans remarque ce qu’il faut changer. Tutoiement, phrases courtes.',
  'Modification : quand <programme_actuel> est fourni, c’est le programme que le coach a relu, ses retouches comprises. Pars de lui et applique la modification marquée nouvelle ; les modifications précédentes y sont déjà appliquées et restent valables. Garde tel quel ce que la modification ne touche pas et rends le programme complet (seulement la tranche pour un programme long). Le nombre de semaines et le premier lundi ne changent pas : si on te le demande, dis dans remarque qu’il faut relancer une nouvelle demande.',
  'Programme long : quand le contexte porte « tranche », le programme compte « semaines » semaines et s’écrit en plusieurs fois. Rends seulement les semaines de tranche.de à tranche.a, avec leur numéro dans le programme entier. Pense d’abord tout le programme (phases, semaines légères, affûtage avant l’objectif) : l’intention générale le décrit en entier. Les semaines d’avant la tranche sont déjà écrites dans <programme_actuel> : poursuis leur progression sans les réécrire. Avec une modification, pars des semaines de la tranche dans <programme_actuel> et applique-la. Les semaines résumées (« resume ») ne sont qu’un rappel.',
  METHOD_PROMPT,
].join('\n');

export interface ProgramFacts {
  cible: { type: 'eleve' | 'groupe'; refs: string[]; groupe: string | null };
  sport: Sport | null;
  semaines: number;
  premierLundi: LocalDate;
  /** D-233 : « mots » si l’élève (ou tout le groupe) est débutant, sinon « zones ». */
  ecriture: 'zones' | 'mots';
  /** D-250 : programme long, semaines à écrire dans cet appel. */
  tranche?: ProgramChunk;
}

export interface ProgramChunk { de: number; a: number }
/** D-250 : la tranche qui suit les `written` premières semaines ; null quand le programme tient en un appel. */
export function programChunk(written: number, weeks: number): ProgramChunk | null {
  if (weeks <= AI_PROGRAM_CHUNK_WEEKS) return null;
  return { de: written + 1, a: Math.min(written + AI_PROGRAM_CHUNK_WEEKS, weeks) };
}
/** Semaines écrites d’affilée depuis la première. */
export function writtenWeeks(draft: ProgramDraft): number {
  const nums = new Set(draft.semaines.map((w) => w.numero));
  let n = 0;
  while (nums.has(n + 1)) n++;
  return n;
}
/**
 * D-250 : assemble un programme long. Les semaines d’avant la tranche viennent de `before`, celles de la tranche de
 * l’IA (le reste de sa réponse est ignoré), celles d’après de `after` (programme relu, lors d’une modification).
 */
export function mergeProgramChunk(before: ProgramDraft | null, written: ProgramDraft, chunk: ProgramChunk, after: ProgramDraft | null = null): ProgramDraft {
  const head = (before?.semaines ?? []).filter((w) => w.numero < chunk.de);
  const mid = written.semaines.filter((w) => w.numero >= chunk.de && w.numero <= chunk.a);
  const tail = (after?.semaines ?? []).filter((w) => w.numero > chunk.a);
  return {
    status: before && before.status === 'ready' ? 'ready' : written.status,
    intention: before?.intention || written.intention,
    semaines: [...head, ...mid, ...tail].sort((a, b) => a.numero - b.numero),
    remarque: [before?.remarque, written.remarque].filter((x) => x && x.trim()).filter((x, i, xs) => xs.indexOf(x) === i).join('\n'),
  };
}
/** D-250 : programme relu réduit pour un appel par tranche : séances complètes autour de la tranche, résumé ailleurs. */
function compactForChunk(d: ProgramDraft, chunk: ProgramChunk): unknown {
  return {
    ...d,
    semaines: d.semaines.map((w) => (w.numero >= chunk.de - 2 && w.numero <= chunk.a
      ? w
      : { numero: w.numero, intention: w.intention, resume: `${w.seances.length} séance${w.seances.length > 1 ? 's' : ''} : ${w.seances.map((x) => x.titre).join(', ')}` })),
  };
}

/** Texte libre placé entre balises : aucune balise du message ne peut y être ouverte ou fermée. */
const untag = (t: string) => t.replace(/<\/?\s*(demande|contexte|programme_actuel|modification|squelette)\b[^>]*>/gi, ' ');

/** D-261 : le squelette de la méthode, tel que l’IA le lit (semaines en français, hausse permise, repères). */
export function skeletonForAi(sk: MethodSkeleton): unknown {
  return { departMinutes: sk.depart, viseMinutes: sk.vise, hausse: sk.ramp.label, reperes: sk.notes, semaines: sk.semaines };
}

export function programUserMessage(facts: ProgramFacts, text: string, skeleton: MethodSkeleton | null = null): string {
  const sk = skeleton ? `\n<squelette>${JSON.stringify(skeletonForAi(skeleton))}</squelette>` : '';
  return `<contexte>${JSON.stringify(facts)}</contexte>${sk}\n<demande>${untag(text)}</demande>`;
}

/** D-240 : demande d’origine, programme relu par le coach, puis les modifications dans l’ordre (la dernière est nouvelle). */
export function programRevisionMessage(facts: ProgramFacts, request: string, current: ProgramDraft, changes: string[], skeleton: MethodSkeleton | null = null): string {
  const mods = changes.map((c, i) => `<modification numero="${i + 1}"${i === changes.length - 1 ? ' nouvelle="oui"' : ''}>${untag(c)}</modification>`);
  const shown = facts.tranche ? compactForChunk(current, facts.tranche) : current;
  return [programUserMessage(facts, request, skeleton), `<programme_actuel>${untag(JSON.stringify(shown))}</programme_actuel>`, ...mods].join('\n');
}

/**
 * D-240 : applique les retouches du coach au brouillon de l’IA. Le rang d’une séance suit l’ordre de checkProgramDraft
 * (première semaine de ce numéro, séances triées par jour) ; une notation vide retire la séance. Renvoie aussi les
 * retouches qui ne désignent aucune séance.
 */
export function applyProgramEdits(draft: ProgramDraft, edits: ProgramEdit[]): { draft: ProgramDraft; unknown: ProgramEdit[] } {
  const unknown: ProgramEdit[] = [];
  const semaines = draft.semaines.map((w) => ({ ...w, seances: [...w.seances] }));
  const sorted = new Map<number, (ProgramDraft['semaines'][number]['seances'][number] | null)[]>();
  for (const e of edits) {
    const wi = semaines.findIndex((w) => w.numero === e.semaine);
    if (wi < 0) { unknown.push(e); continue; }
    const list = sorted.get(wi) ?? [...semaines[wi]!.seances].sort((a, b) => a.jour - b.jour);
    sorted.set(wi, list);
    const cur = list[e.index];
    if (!cur) { unknown.push(e); continue; }
    list[e.index] = e.notation ? { ...cur, lignes: [e.notation] } : null;
  }
  for (const [wi, list] of sorted) semaines[wi]!.seances = list.filter((x): x is NonNullable<typeof x> => x !== null);
  return { draft: { ...draft, semaines }, unknown };
}

export interface CheckedSession { date: LocalDate; day: number; sport: Sport; title: string; notation: string; lines: DictationLine[]; blocks: Block[]; minutes: number; ok: boolean }
export interface CheckedWeek { number: number; monday: LocalDate; intention: string; minutes: number; sessions: CheckedSession[] }
export interface CheckedProgram { weeks: CheckedWeek[]; risks: ProgramRisk[]; ok: boolean }

/**
 * Relecture serveur du brouillon : chaque séance par parseNotation, puis les bornes (semaines, séances par semaine,
 * jour en double, durée) et la progression du volume. Rien n’est corrigé : les écarts deviennent des risques à lire.
 */
/** Titre de séance : 120 caractères au plus à l’enregistrement ; un titre plus long est raccourci au dernier mot entier. */
function shortTitle(raw: string): string {
  const t = raw.trim().replace(/\s+/g, ' ');
  if (!t) return 'Séance';
  if (t.length <= TITLE_MAX) return t;
  const cut = t.slice(0, TITLE_MAX - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 60 ? cut.lastIndexOf(' ') : cut.length).trimEnd()}…`;
}

export function checkProgramDraft(draft: ProgramDraft, startMonday: LocalDate, weeks: number, opts: { words?: boolean; expected?: number; /** D-261 : la méthode contrôle la hausse de volume. */ method?: boolean } = {}): CheckedProgram {
  const risks: ProgramRisk[] = [];
  const out: CheckedWeek[] = [];
  // D-250 : programme long en cours d’écriture, on attend les semaines écrites jusqu’ici.
  const want = opts.expected ?? weeks;
  if (draft.semaines.length !== want) risks.push({ level: 'risk', text: `${draft.semaines.length} semaine${draft.semaines.length > 1 ? 's' : ''} proposée${draft.semaines.length > 1 ? 's' : ''} pour ${want} demandée${want > 1 ? 's' : ''}.` });
  const seen = new Set<number>();
  for (const w of [...draft.semaines].sort((a, b) => a.numero - b.numero)) {
    if (w.numero > weeks || seen.has(w.numero)) { risks.push({ level: 'block', text: `Semaine ${w.numero} en double ou hors du programme : écartée.` }); continue; }
    seen.add(w.numero);
    const monday = addDays(startMonday, (w.numero - 1) * 7);
    if (w.seances.length > MAX_PER_WEEK) risks.push({ level: 'block', text: `Semaine ${w.numero} : ${w.seances.length} séances, plus de ${MAX_PER_WEEK}.` });
    const days = new Set<number>();
    const sessions = [...w.seances].sort((a, b) => a.jour - b.jour).map((s) => {
      if (days.has(s.jour)) risks.push({ level: 'block', text: `Semaine ${w.numero} : deux séances le même jour (${s.jour}).` });
      days.add(s.jour);
      const c = checkDictation(s.lignes, s.sport, { words: opts.words, zonesOnly: true });
      const seconds = structureTotals(c.blocks, { sport: s.sport }).seconds;
      if (seconds > MAX_SESSION_SECONDS) risks.push({ level: 'block', text: `Semaine ${w.numero}, « ${shortTitle(s.titre)} » : plus de 4 heures.` });
      const tooManyLines = s.lignes.length > SESSION_MAX_LINES;
      if (tooManyLines) risks.push({ level: 'risk', text: `Semaine ${w.numero}, « ${shortTitle(s.titre)} » : ${s.lignes.length} lignes, ${SESSION_MAX_LINES} lues au plus.` });
      const ok = c.lines.length > 0 && c.lines.every((l) => !l.error) && seconds <= MAX_SESSION_SECONDS && !tooManyLines;
      return { date: addDays(monday, s.jour - 1), day: s.jour, sport: s.sport, title: shortTitle(s.titre), notation: c.notation, lines: c.lines, blocks: c.blocks, minutes: Math.round(seconds / 60), ok };
    });
    out.push({ number: w.numero, monday, intention: w.intention, minutes: sessions.reduce((n, s) => n + s.minutes, 0), sessions });
  }
  if (!opts.method) for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1]!.minutes, cur = out[i]!.minutes;
    if (prev > 0 && cur > prev * 1.3) risks.push({ level: 'risk', text: `Semaine ${out[i]!.number} : volume en hausse de ${Math.round((cur / prev - 1) * 100)} % (plus de 30 %).` });
  }
  const unread = out.flatMap((w) => w.sessions).filter((s) => !s.ok).length;
  if (unread) risks.push({ level: 'risk', text: `${unread} séance${unread > 1 ? 's' : ''} à reprendre à la main (lignes non lues).` });
  return { weeks: out, risks, ok: out.length > 0 && !risks.some((r) => r.level === 'block') };
}

export interface ProgramSimInput {
  text: string; weeks: number; sport: Sport | null;
  /** D-250 : semaines à écrire (toutes par défaut). */
  chunk?: ProgramChunk | null;
  exercises: { nom: string; muscle: string; machine: boolean }[];
  loads: Record<string, number>;
  /** D-261 : squelette de la méthode (endurance) ; la simulation le suit. */
  skeleton?: MethodSkeleton | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** D-263 : séance de test propre au sport (6 minutes en course, 20 minutes à vélo, 400 m puis 200 m en natation). */
const SIM_TEST = (sport: Sport): { titre: string; lignes: string[] } => (sport === 'cycling'
  ? { titre: 'Test 20 minutes (FTP)', lignes: ["15' Z2", "5' Z5", "5' Z1", "20' Z5 « test : la plus haute puissance tenable, régulière »", "10' Z1"] }
  : sport === 'swimming'
    ? { titre: 'Test 400 m puis 200 m (CSS)', lignes: ["10' Z2", "400m Z6 « test : le plus vite possible »", "5' Z1", "200m Z6 « test : le plus vite possible »", "5' Z1"] }
    : { titre: 'Test 6 minutes', lignes: ["15' Z2", "6' Z6 « test : le plus vite possible, régulier »", "10' Z1"] });
const SIM_DAYS: Record<number, number[]> = { 1: [3], 2: [2, 6], 3: [2, 4, 7], 4: [2, 4, 6, 7], 5: [1, 2, 4, 6, 7], 6: [1, 2, 3, 4, 6, 7] };
/** D-261 : simulation qui suit le squelette semaine par semaine (volume, séance longue, qualité, test). */
function simulateFromSkeleton(sk: MethodSkeleton, sport: Sport, chunk: ProgramChunk | null | undefined, weeks: number): ProgramDraft {
  const from = chunk?.de ?? 1, to = chunk?.a ?? weeks;
  const semaines = sk.semaines.filter((w) => w.numero >= from && w.numero <= to).map((w) => {
    const days = SIM_DAYS[w.seances] ?? SIM_DAYS[3]!;
    const seances: ProgramDraft['semaines'][number]['seances'] = [];
    let left = w.minutes;
    const longDay = days.at(-1)!;
    if (w.longue > 0) { seances.push({ jour: longDay, sport, titre: 'Sortie longue', lignes: [`${w.longue}' Z2 « sortie longue »`] }); left -= w.longue; }
    const others = days.filter((d) => d !== longDay || w.longue === 0);
    // Qualité loin de la séance longue : premiers jours de la semaine.
    const quality = others.slice(0, w.qualite);
    // Séance de qualité à la mesure de la semaine : 25′ d’échauffement et de retour au calme, puis 2 à 4 répétitions.
    const share = Math.round(left / Math.max(1, others.length));
    // Petite semaine (moins de 39′ par séance) : seuil court de 24′, sans quoi la semaine dépassait son volume visé et la
    // relecture de la méthode signalait une hausse trop forte (décision 2026-12-08-parcours-en-quatre).
    for (const d of quality) {
      const test = w.test && d === quality[0];
      const reps = clamp(Math.floor((share - 25) / 7), 2, 4);
      const short = share < 39;
      seances.push(test
        ? { jour: d, sport, ...SIM_TEST(sport) }
        : w.phase === 'affutage'
          ? { jour: d, sport, titre: 'Rappel d’allure', lignes: ["15' Z2", "4×(3' Z4 + R1')", "10' Z1"] }
          : { jour: d, sport, titre: 'Seuil', lignes: short ? ["10' Z2", "3×(2' Z4 + R1')", "5' Z1"] : ["15' Z2", `${reps}×(5' Z4 + R2')`, "10' Z1"] });
      left -= test ? (sport === 'cycling' ? 55 : 31) : w.phase === 'affutage' ? 41 : short ? 24 : 25 + 7 * reps;
    }
    const easy = others.filter((d) => !quality.includes(d));
    for (const d of easy) seances.push({ jour: d, sport, titre: 'Footing', lignes: [`${Math.max(20, Math.round(left / Math.max(1, easy.length) / 5) * 5)}' Z2 « footing »`] });
    if (w.course) seances.length = Math.min(seances.length, 2);
    return { numero: w.numero, intention: `${METHOD_PHASE_LABELS[w.phase]} : ${w.accent}`, seances: seances.sort((a, b) => a.jour - b.jour) };
  });
  return { status: 'ready', intention: `Programme selon la méthode CoachOS : ${sk.notes[1] ?? ''}`.trim(), semaines, remarque: '' };
}

const pick = <T,>(xs: T[], n: number, from: number) => Array.from({ length: Math.min(n, xs.length) }, (_, i) => xs[(from + i) % xs.length]!);

/**
 * IA simulée : un programme simple et prudent, déterministe. Musculation : 4 exercices par séance (machines d’abord),
 * 3 séries montant de 10 à 12 répétitions, semaine légère toutes les 4 ; charges reprises des charges réalisées, sinon
 * « charge à choisir ». Endurance : footings en zone 2 et une séance de qualité. Plus de 6 séances : abstention.
 */
export function simulateProgram(input: ProgramSimInput): ProgramDraft {
  const t = input.text.toLowerCase();
  const perWeek = Number(t.match(/(\d+)\s*(?:séances?|seances?|fois)\s*(?:par|\/)\s*semaine/)?.[1] ?? 3);
  if (perWeek > MAX_PER_WEEK || perWeek < 1) return { status: 'abstain', intention: '', semaines: [], remarque: `${perWeek} séances par semaine : je ne peux pas le préparer sans risque. Demande entre 1 et ${MAX_PER_WEEK} séances par semaine.` };
  const strength = isStrength(input.sport) || /(force|muscu|renfo|salle|basic|machine)/.test(t);
  if (!strength && input.skeleton) return simulateFromSkeleton(input.skeleton, (input.sport ?? 'running') as Sport, input.chunk, input.weeks);
  const days = ({ 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 6], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] } as Record<number, number[]>)[perWeek]!;
  const pool = [...input.exercises].sort((a, b) => Number(b.machine) - Number(a.machine) || a.nom.localeCompare(b.nom, 'fr'));
  const from = input.chunk?.de ?? 1;
  const semaines = Array.from({ length: (input.chunk?.a ?? input.weeks) - from + 1 }, (_, k) => {
    const wi = from - 1 + k;
    const light = (wi + 1) % 4 === 0;
    const reps = light ? 8 : 10 + Math.min(2, wi % 4);
    const seances = days.map((jour, si) => {
      if (strength) {
        // Un exercice par grand groupe (jambes, tirage, poussée, gainage), en tournant d’une séance à l’autre.
        const ex = pool.length ? ['legs', 'pull', 'push', 'core'].flatMap((mu) => {
          const of = pool.filter((e) => e.muscle === mu);
          return of.length ? [of[si % of.length]!] : [];
        }) : [];
        if (!ex.length) ex.push(...(pool.length ? pick(pool, 4, si * 4) : [{ nom: 'squats', muscle: 'legs', machine: false }]));
        const lignes = ["échauffement 10' vélo effort 3/10", ...ex.map((e) => {
          const kg = input.loads[e.nom.toLowerCase()];
          return `3×${reps} ${e.nom.toLowerCase()}${kg ? ` ${Math.round(kg * 2) / 2}kg` : ' « charge à choisir »'} R1'30`;
        })];
        return { jour, sport: (isStrength(input.sport) ? input.sport : 'strength') as Sport, titre: `Force ${String.fromCharCode(65 + si)}`, lignes };
      }
      const quality = si === 1;
      const lignes = quality ? ["15' Z2", `${light ? 3 : 4}×(5' Z4 + R2')`, "10' Z1"] : [`${light ? 35 : 40 + Math.min(10, wi * 2)}' Z2`];
      return { jour, sport: (input.sport && !isStrength(input.sport) ? input.sport : 'running') as Sport, titre: quality ? 'Seuil' : 'Footing', lignes };
    });
    const intention = light ? 'Semaine plus légère pour assimiler.'
      : strength ? (wi === 0 ? 'Prise en main : technique et charges confortables.' : 'Progression douce : une ou deux répétitions de plus.')
        : (wi === 0 ? 'Mise en route : endurance facile et une séance au seuil.' : 'Progression douce : un peu plus de temps en endurance.');
    return { numero: wi + 1, intention, seances };
  });
  return { status: 'ready', intention: strength ? `Force générale, ${perWeek} séances par semaine.` : `Endurance, ${perWeek} séances par semaine.`, semaines, remarque: '' };
}
