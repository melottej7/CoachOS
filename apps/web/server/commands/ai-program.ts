import { createHash } from 'node:crypto';
import {
  addDays, AI_PROGRAM_HISTORY_MAX, AI_PROGRAM_JSON_SCHEMA, AI_PROGRAM_MAX_REVISIONS, AI_PROGRAM_MAX_SESSIONS, mergeProgramChunk, programChunk, programContinueSchema, writtenWeeks, AI_PROGRAM_PROMPT_VERSION, AI_PROGRAM_SYSTEM_PROMPT, applyProgramEdits,
  checkProgramDraft, isLocalDate, parseNotation, parseWith, programDraftSchema, programRequestSchema, programRevisionMessage, programRevisionSchema,
  programUserMessage, redactNames, simulateProgram, SPORTS, writesInWords,
  bilanEstimates, checkMethod, GOAL_DISTANCE_KM, GOAL_DISTANCE_LABELS, METHOD_PHASE_LABELS, methodSkeleton, todayIn, usesMethod, needsKm, type MethodSkeleton,
  type CheckedProgram, type ProgramChunk, type ProgramDraft, type ProgramFacts, type ProgramRequest, type ProgramRevision, type Sport, isStrength
} from '@coachos/domain';
import { z } from 'zod';
import { AI_COULD_NOT, evidenceHash, recordSuggestion, runWithTools } from '../ai/call';
import { AthleteRefs, openScope, type ToolCallTrace } from '../ai/tools';
import { commandAs, readAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { readCoachMethod } from './coach-method';
import { readAthleteBackground } from './athlete-background';
import { readAthleteProfile } from './athlete-profile';
import { readAthleteReferences } from './athlete-references';
import { readPerformances } from './performances';
import { createGroupSession } from './group-sessions';
import { requireAssigned } from './portfolio';
import { createWorkout, publishInTx, requireAssignedCoach } from './workouts';

/**
 * IA-3 (D-191) · « Préparer un programme avec l’IA » pour un élève ou un groupe. L’agent lit nos données avec les droits
 * du coach et rend un brouillon de programme ; le serveur relit chaque séance et contrôle bornes et progression.
 * « Enregistrer en brouillon » crée des séances non publiées (élève) ou des séances de groupe en brouillon (un
 * brouillon par membre). La publication reste la commande habituelle.
 */

const MANUAL = 'Tu peux préparer le programme à la main (calendrier, bibliothèque, générateur)';
type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string };
type Target = { kind: 'athlete' | 'team'; id: string; name: string; members: { id: string; name: string; tz: string }[]; sport: Sport | null; timeZone: string; /** D-233 : élève débutant, ou tous les membres du groupe. */ words: boolean;
  /** D-261 : niveau confirmé, sinon déclaré (élève seul). */ level?: string | null };

/** Niveau confirmé pour le sport du bilan, sinon niveau déclaré, sinon le seul niveau confirmé (élève sans bilan). */
const LEVEL = `coalesce(
  (select l.level from public.athlete_sport_levels l where l.workspace_id = a.workspace_id and l.athlete_id = a.id and l.sport_code = p.sport_code), p.level,
  (select min(l.level) from public.athlete_sport_levels l where l.workspace_id = a.workspace_id and l.athlete_id = a.id having count(distinct l.level) = 1)) as level`;

/** Élève affecté, ou groupe de l’espace avec ses membres affectés au coach (dossiers actifs). Refus sinon. */
async function resolveTarget(actorId: string, wid: string, target: ProgramRequest['target']): Promise<Target> {
  if (target.kind === 'athlete') {
    await commandAs(actorId, (tx) => requireAssigned(tx, wid, target.id));
    return readAs(actorId, async (tx) => {
      const a = (await tx.query<{ display_name: string; time_zone: string; sport: Sport | null; level: string | null }>(
        `select a.display_name, a.time_zone, p.sport_code as sport, ${LEVEL} from public.athletes a
           left join public.athlete_profiles p on p.workspace_id = a.workspace_id and p.athlete_id = a.id
          where a.workspace_id = $1 and a.id = $2`, [wid, target.id])).rows[0];
      if (!a) throw notVisible();
      return { kind: 'athlete', id: target.id, name: a.display_name, members: [{ id: target.id, name: a.display_name, tz: a.time_zone }], sport: a.sport, timeZone: a.time_zone, words: writesInWords(a.level), level: a.level };
    });
  }
  return commandAs(actorId, async (tx) => {
    const t = (await tx.query<{ name: string; ok: boolean }>(
      `select name, private.current_coach($1) as ok from public.teams where workspace_id = $1 and id = $2 and archived_at is null`, [wid, target.id])).rows[0];
    if (!t?.ok) throw notVisible();
    const m = await tx.query<{ id: string; display_name: string; time_zone: string; sport: Sport | null; level: string | null }>(
      `select a.id, a.display_name, a.time_zone, p.sport_code as sport, ${LEVEL} from public.team_athletes ta
         join public.athletes a on a.workspace_id = ta.workspace_id and a.id = ta.athlete_id and a.state <> 'archived'
         left join public.athlete_profiles p on p.workspace_id = a.workspace_id and p.athlete_id = a.id
        where ta.workspace_id = $1 and ta.team_id = $2 and private.assigned(ta.workspace_id, ta.athlete_id)
        order by a.created_at, a.id`, [wid, target.id]);
    if (!m.rows.length) throw invalid([{ path: 'target', rule: 'Aucun élève de ce groupe ne t’est affecté' }]);
    const sports = m.rows.map((x) => x.sport).filter((x): x is Sport => Boolean(x));
    const sport = sports.sort((a, b) => sports.filter((x) => x === b).length - sports.filter((x) => x === a).length)[0] ?? null;
    return { kind: 'team', id: target.id, name: t.name, members: m.rows.map((x) => ({ id: x.id, name: x.display_name, tz: x.time_zone })), sport, timeZone: m.rows[0]!.time_zone, words: m.rows.every((x) => writesInWords(x.level)) };
  });
}

/**
 * D-261 · Squelette de la méthode CoachOS pour un élève en endurance : bilan, niveau, repères et résultats, objectif, et
 * minutes PRÉVUES des séances faites ces 4 dernières semaines (prescriptions CoachOS : aucune durée importée ni Strava).
 * Groupe ou musculation : pas de squelette, les consignes de la méthode restent.
 */
async function methodFor(actorId: string, wid: string, target: Target, weeks: number, startMonday: string): Promise<{ skeleton: MethodSkeleton; km: number | null } | null> {
  if (target.kind !== 'athlete' || !usesMethod(target.sport)) return null;
  const aid = target.id;
  const [profile, refs, perfs] = await Promise.all([readAthleteProfile(actorId, wid, aid), readAthleteReferences(actorId, wid, aid), readPerformances(actorId, wid, aid)]);
  if (!profile) return null;
  // Décision 2026-12-30-bilan-approfondi : séances souhaitées, tranche d’âge, distance d’un trail ou d’une cyclosportive.
  const more = (await readAthleteBackground(actorId, wid, aid, profile))?.answers ?? {};
  const today = todayIn(target.timeZone);
  const recent = await readAs(actorId, async (tx) => (await tx.query<{ s: number | null }>(
    `select sum(case when res.state = 'completed' then coalesce(r.duration_seconds, 0) else coalesce(r.duration_seconds, 0) / 2 end)::int as s
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
       join public.workout_results res on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
      where w.workspace_id = $1 and w.athlete_id = $2 and w.published_revision is not null and not r.canceled and r.sport_code <> 'strength'
        and res.state in ('completed', 'partial') and r.local_date > $3::date and r.local_date <= $4::date`,
    [wid, aid, addDays(today, -28), today])).rows[0]?.s ?? null);
  const sport = target.sport!;
  const run = sport === 'running' || sport === 'trail' || sport === 'triathlon' || sport === 'duathlon';
  const recentResult = perfs.some((x) => x.doneOn >= addDays(today, -183) && (run ? x.sport === 'running' || x.sport === 'trail' : x.sport === sport));
  // D-262 : un repère déclaré au bilan depuis moins d’un an vaut aussi (chrono, FTP, 400 m).
  const est = bilanEstimates(profile);
  const fromBilan = est.fresh && (sport === 'cycling' ? est.ftpW !== null : sport === 'swimming' ? est.cssSecPer100 !== null : est.vmaKmh !== null);
  const referenceKnown = fromBilan || (sport === 'cycling' ? refs.ftpW !== null : sport === 'swimming' ? refs.cssSecPer100 !== null : refs.vmaKmh !== null || recentResult);
  const dated = profile.goalKind !== 'general' && profile.nextEventDate;
  const km = dated ? (needsKm(profile.goalDistance) ? more.goalKm : null) ?? (profile.goalDistance ? GOAL_DISTANCE_KM[profile.goalDistance] : null) : null;
  const level = (['beginner', 'intermediate', 'advanced', 'competitive'] as const).find((l) => l === target.level) ?? profile.level;
  const skeleton = methodSkeleton({
    sport, weeks, startMonday, level, practiceStatus: profile.practiceStatus, experience: profile.experience, breakLength: profile.breakLength, resumedSince: profile.resumedSince,
    longestRecent: profile.longestRecent, weeklySessions: profile.weeklySessions, weeklyHours: profile.weeklyHours, availableDays: profile.availableDays,
    recentWeeklyMin: recent ? Math.round(recent / 60 / 4) : null,
    goal: dated ? { distanceKm: km, eventDate: profile.nextEventDate, targetSeconds: profile.goalTargetSeconds, label: profile.goalDistance ? GOAL_DISTANCE_LABELS[profile.goalDistance] : null } : null,
    referenceKnown,
    recentHours: profile.recentHours, commitment: profile.commitment, weekendMinutes: profile.weekendMinutes, intervalsTaste: profile.intervalsTaste,
    ageBand: more.ageBand, sessionsWanted: more.sessionsWanted,
  });
  return skeleton ? { skeleton, km } : null;
}

/** Ce que l’écran montre du squelette : repères, puis une ligne par semaine. */
export interface MethodView { notes: string[]; weeks: { number: number; phase: string; minutes: number; long: number; sessions: number; quality: number; test: string | null; race: boolean }[] }
const methodView = (sk: MethodSkeleton): MethodView => ({
  notes: sk.notes,
  weeks: sk.semaines.map((w) => ({ number: w.numero, phase: METHOD_PHASE_LABELS[w.phase], minutes: w.minutes, long: w.longue, sessions: w.seances, quality: w.qualite, test: w.test, race: w.course })),
});

export interface ProgramProposalResponse {
  suggestionId: string; source: 'simulation' | 'claude'; status: 'ready' | 'abstain'; intention: string; note: string;
  /** D-240 : 1 pour la proposition, puis une de plus par modification ; `changes` : les modifications demandées, dans l’ordre. */
  version: number; changes: string[];
  /** D-250 : semaines demandées et semaines déjà écrites ; moins que demandé = « Écrire la suite ». */
  weeks: number; written: number;
  program: { weeks: { number: number; monday: string; intention: string; minutes: number; sessions: { date: string; day: number; sport: Sport; title: string; notation: string; lines: { text: string; error: string | null }[]; minutes: number; ok: boolean }[] }[]; risks: { level: string; text: string }[]; ok: boolean };
  read: { name: string; ok: boolean }[];
  /** D-261 : squelette de la méthode CoachOS (élève en endurance), null sinon. */
  method: MethodView | null;
}

const publicProgram = (c: CheckedProgram): ProgramProposalResponse['program'] => ({
  ok: c.ok, risks: c.risks,
  weeks: c.weeks.map((w) => ({ ...w, sessions: w.sessions.map(({ blocks: _b, ...s }) => s) })),
});

/** Ce que garde le journal ai_suggestions d’un programme (lu pour une modification). */
interface StoredProgram {
  request: string; changes?: string[]; target: ProgramRequest['target']; weeks: number; startMonday: string; draft: ProgramDraft;
  /** D-250 : programme relu par le coach que la modification en cours réécrit tranche par tranche. */
  basis?: ProgramDraft | null;
}

/** Une proposition (sans programme actuel) ou une modification (programme relu par le coach et modifications). */
interface Round {
  target: ProgramRequest['target']; weeks: number; startMonday: string; request: string; changes: string[]; current: ProgramDraft | null; revisionOf: string | null;
  /** D-250 : programme long. Tranche à écrire, semaines déjà écrites, programme relu en cours de modification. */
  chunk?: ProgramChunk | null; before?: ProgramDraft | null; basis?: ProgramDraft | null;
}

/** Rédaction par l’agent, relecture serveur, journal ai_suggestions ; rien n’est créé ni publié. */
async function draftProgram(meta: Meta, round: Round, idem: { action: string; body: unknown }): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  const refs = new AthleteRefs();
  const scope = await openScope(meta.actorId, wid, refs);
  const target = await resolveTarget(meta.actorId, wid, round.target);
  const facts: ProgramFacts = {
    cible: { type: target.kind === 'athlete' ? 'eleve' : 'groupe', refs: target.members.map((m) => refs.ref(m.id)), groupe: target.kind === 'team' ? target.name : null },
    sport: target.sport, semaines: round.weeks, premierLundi: round.startMonday, ecriture: target.words ? 'mots' : 'zones',
    ...(round.chunk ? { tranche: round.chunk } : {}),
  };
  const names = target.members.map((m) => m.name);
  const text = redactNames(round.request, names);
  const changes = round.changes.map((c) => redactNames(c, names));
  const current = round.current && { ...round.current, semaines: round.current.semaines.map((w) => ({ ...w, seances: w.seances.map((x) => ({ ...x, lignes: x.lignes.map((l) => redactNames(l, names)) })) })) };
  const method = (await readCoachMethod(meta.actorId, wid)).method;
  const plan = await methodFor(meta.actorId, wid, target, round.weeks, round.startMonday);
  const skeleton = plan?.skeleton ?? null;

  const answer = await runWithTools<ProgramDraft>({
    actorId: meta.actorId, workspaceId: wid, scope, manual: MANUAL, effort: 'medium', maxTokens: 16_000, maxIterations: 8, long: true,
    system: AI_PROGRAM_SYSTEM_PROMPT, method, user: current ? programRevisionMessage(facts, text, current, changes, skeleton) : programUserMessage(facts, text, skeleton),
    jsonSchema: AI_PROGRAM_JSON_SCHEMA as unknown as Record<string, unknown>, schema: programDraftSchema,
    simulate: async (call) => {
      const ex = await call('listerExercices', { recherche: null, muscle: null }) as { bibliotheque: { nom: string; muscle: string }[]; machines: { nom: string; muscle: string; niveau: number }[] };
      const loads: Record<string, number> = {};
      const charges = await call('lireChargesRecentes', { eleve: facts.cible.refs[0], exercice: null }) as { exercices?: { exercice: string; seances: { series: { kg: number | null }[] }[] }[] };
      for (const e of charges.exercices ?? []) { const kg = e.seances[0]?.series.at(-1)?.kg; if (kg) loads[e.exercice.toLowerCase()] = kg; }
      return simulateProgram({
        text: [text, ...changes].join('\n'), weeks: round.weeks, sport: target.sport, chunk: round.chunk, skeleton,
        exercises: [...ex.machines.filter((m) => m.niveau === 1).map((m) => ({ nom: m.nom, muscle: m.muscle, machine: true })), ...ex.bibliotheque.map((b) => ({ nom: b.nom, muscle: b.muscle, machine: false }))],
        loads,
      });
    },
  });
  const written: ProgramDraft = answer.output ?? { status: 'abstain', intention: '', semaines: [], remarque: `${AI_COULD_NOT} ${MANUAL}.` };
  // D-250 : programme long, la tranche écrite rejoint les semaines déjà écrites ; une tranche refusée laisse le programme tel quel.
  const draft = round.chunk
    ? mergeProgramChunk(round.before ?? null, written.status === 'ready' ? written : { ...written, semaines: [] }, round.chunk)
    : written;
  const done = round.chunk ? writtenWeeks(draft) : round.weeks;
  const checkOpts = { words: target.words, expected: round.chunk && done < round.weeks ? round.chunk.a : round.weeks };
  let checked = checkProgramDraft(draft, round.startMonday, round.weeks, checkOpts);
  // D-261 : écarts à la méthode, lus par le coach (jamais bloquants). Le squelette vaut pour l’endurance : un programme
  // surtout de musculation (demande de force pour un coureur) ne l’affiche pas.
  const all = checked.weeks.flatMap((w) => w.sessions);
  const enduranceMin = all.filter((x) => !isStrength(x.sport)).reduce((n, x) => n + x.minutes, 0);
  const applies = Boolean(skeleton) && (all.length === 0 || enduranceMin * 2 >= all.reduce((n, x) => n + x.minutes, 0));
  if (skeleton && applies && draft.status === 'ready') {
    // La méthode remplace le contrôle général de la hausse (+30 %) par celui du profil de l’élève.
    checked = checkProgramDraft(draft, round.startMonday, round.weeks, { ...checkOpts, method: true });
    checked.risks.push(...checkMethod(checked, skeleton, plan!.km));
  }
  const hash = evidenceHash({ facts, text, changes, current, skeleton, v: AI_PROGRAM_PROMPT_VERSION });
  const read = answer.toolCalls.map((t: ToolCallTrace) => ({ name: t.name, ok: t.ok }));

  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: idem.action, key: meta.idempotencyKey, body: idem.body }, async () => {
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: target.kind === 'athlete' ? target.id : null, module: 'program', model: answer.model, promptVersion: AI_PROGRAM_PROMPT_VERSION, hash,
      output: {
        request: text, changes, revisionOf: round.revisionOf, target: round.target, weeks: round.weeks, startMonday: round.startMonday, facts, source: answer.source,
        draft, basis: round.basis ?? null, risks: checked.risks, skeleton, usage: answer.usage, declined: answer.declined, toolCalls: answer.toolCalls,
      },
    });
    // La version précédente reste lisible et enregistrable ; elle est seulement marquée remplacée.
    if (round.revisionOf) await tx.query(`update public.ai_suggestions set state = 'updated' where workspace_id = $1 and id = $2 and coach_id = auth.uid() and state = 'ready'`, [wid, round.revisionOf]);
    await audit(tx, wid, meta.actorId, idem.action, id, meta.requestId);
    const resp: ProgramProposalResponse = {
      suggestionId: id, source: answer.source, status: draft.status === 'ready' && checked.weeks.length ? 'ready' : 'abstain',
      intention: draft.intention, note: draft.remarque, version: changes.length + 1, changes, weeks: round.weeks, written: done, program: publicProgram(checked), read,
      method: skeleton && applies ? methodView(skeleton) : null,
    };
    return { status: 200, body: resp };
  }));
}

/** proposeProgramDraft · C : brouillon de programme (rien n’est créé ni publié). */
export async function proposeProgramDraft(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(programRequestSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as ProgramRequest;
  return draftProgram(meta, {
    target: v.target, weeks: v.weeks, startMonday: v.startMonday, request: v.text, changes: [], current: null, revisionOf: null, chunk: programChunk(0, v.weeks),
  }, { action: 'ai.program', body: v });
}

/**
 * reviseProgramDraft · C (D-240) : le coach donne des informations en plus ou demande des changements sur un programme
 * proposé ; l’IA repart du programme qu’il a relu (ses retouches comprises) et rend une nouvelle version complète.
 * Même élève ou groupe, mêmes semaines, même premier lundi ; rien n’est créé ni publié.
 */
export async function reviseProgramDraft(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(programRevisionSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as ProgramRevision;
  const prev = await commandAs(meta.actorId, async (tx) => (await tx.query<{ output: StoredProgram }>(
    `select output from public.ai_suggestions where workspace_id = $1 and id = $2 and module = 'program' and coach_id = auth.uid()`, [meta.workspaceId, v.suggestionId])).rows[0]);
  if (!prev) throw notVisible();
  const o = prev.output;
  const before = o.changes ?? [];
  if (before.length >= AI_PROGRAM_MAX_REVISIONS) throw invalid([{ path: 'text', rule: `${AI_PROGRAM_MAX_REVISIONS} modifications au plus : relance une nouvelle demande complète` }]);
  const total = [o.request, ...before, v.text].reduce((n, t) => n + t.length, 0);
  if (total > AI_PROGRAM_HISTORY_MAX) throw invalid([{ path: 'text', rule: 'Demande et modifications trop longues au total : relance une nouvelle demande complète' }]);
  const applied = applyProgramEdits(o.draft, v.edits);
  if (applied.unknown.length) throw invalid([{ path: 'edits', rule: 'Séance retouchée introuvable : recharge la page' }]);
  // D-250 : programme long, la modification réécrit la première tranche ; la suite repart du programme relu.
  const chunk = programChunk(0, o.weeks);
  return draftProgram(meta, {
    target: o.target, weeks: o.weeks, startMonday: o.startMonday, request: o.request, changes: [...before, v.text], current: applied.draft, revisionOf: v.suggestionId,
    chunk, basis: chunk ? applied.draft : null,
  }, { action: 'ai.program.revise', body: v });
}

/**
 * continueProgramDraft · C (D-250) : programme long, l’IA écrit la tranche suivante (12 semaines au plus) en repartant
 * des semaines déjà écrites et, pendant une modification, du programme relu. Rien n’est créé ni publié.
 */
export async function continueProgramDraft(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(programContinueSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { suggestionId: string };
  const prev = await commandAs(meta.actorId, async (tx) => (await tx.query<{ state: string; output: StoredProgram }>(
    `select state, output from public.ai_suggestions where workspace_id = $1 and id = $2 and module = 'program' and coach_id = auth.uid()`, [meta.workspaceId, v.suggestionId])).rows[0]);
  if (!prev) throw notVisible();
  const o = prev.output;
  const done = writtenWeeks(o.draft);
  const chunk = programChunk(done, o.weeks);
  if (!chunk || done >= o.weeks || o.draft.status !== 'ready' || prev.state !== 'ready') throw invalid([{ path: 'suggestionId', rule: 'Ce programme est déjà complet : recharge la page' }]);
  const basis = o.basis ?? null;
  // Ce que l’IA relit : les semaines écrites, puis celles du programme relu qu’elle doit encore réécrire.
  const current = mergeProgramChunk(o.draft, basis ?? { ...o.draft, semaines: [] }, { de: chunk.de, a: o.weeks }, null);
  return draftProgram(meta, {
    target: o.target, weeks: o.weeks, startMonday: o.startMonday, request: o.request, changes: o.changes ?? [], current, revisionOf: v.suggestionId,
    chunk, before: o.draft, basis,
  }, { action: 'ai.program.continue', body: v });
}

const saveSchema = z.object({
  suggestionId: z.string().uuid(),
  sessions: z.array(z.object({
    date: z.string().refine(isLocalDate, { message: 'Date invalide' }),
    sport: z.enum(SPORTS),
    title: z.string().trim().min(1, { message: 'Saisir un titre' }).max(120),
    notation: z.string().trim().min(1, { message: 'Séance vide' }).max(700, { message: '700 caractères au plus' }),
  }).strict()).min(1, { message: 'Aucune séance à enregistrer' }).max(AI_PROGRAM_MAX_SESSIONS), // D-250 : 52 semaines × 6 séances (route à 512 Kio)
}).strict();

/** Clé d’idempotence dérivée (une par séance) : reprendre l’enregistrement ne crée pas de doublon. */
const derivedKey = (key: string, i: number) => {
  const h = createHash('sha256').update(`${key}:${i}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * saveAiProgram · C : enregistre en brouillon le programme relu par le coach. Chaque séance est relue (notation stricte,
 * dates dans le programme) ; une seule erreur et rien n’est créé. Rien n’est publié.
 */
export async function saveAiProgram(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(saveSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as z.output<typeof saveSchema>;
  const wid = meta.workspaceId;
  const sug = await commandAs(meta.actorId, async (tx) => (await tx.query<{ state: string; output: { target: ProgramRequest['target']; weeks: number; startMonday: string } }>(
    `select state, output from public.ai_suggestions where workspace_id = $1 and id = $2 and module = 'program' and coach_id = auth.uid()`, [wid, v.suggestionId])).rows[0]);
  if (!sug) throw notVisible();
  const target = await resolveTarget(meta.actorId, wid, sug.output.target);
  const end = addDays(sug.output.startMonday, sug.output.weeks * 7);
  const fields: { path: string; rule: string }[] = [];
  const parsed = v.sessions.map((s, i) => {
    if (s.date < sug.output.startMonday || s.date >= end) fields.push({ path: `sessions.${i}.date`, rule: 'Date hors du programme' });
    const r = parseNotation(s.notation, s.sport);
    if (r.errors.length || !r.blocks.length) fields.push({ path: `sessions.${i}.notation`, rule: r.errors[0]?.message ?? 'Séance vide' });
    return { ...s, blocks: r.blocks };
  });
  if (fields.length) throw invalid(fields);

  let created = 0;
  // D-252 : les séances créées sont gardées avec la proposition, pour « Publier » juste après.
  const saved: { athleteId: string; workoutId: string }[] = [];
  for (const [i, s] of parsed.entries()) {
    const workout = { sport: s.sport, title: s.title, durationSeconds: null, instructions: null, intervals: s.blocks };
    const m = { actorId: meta.actorId, workspaceId: wid, idempotencyKey: derivedKey(meta.idempotencyKey, i), requestId: meta.requestId };
    if (target.kind === 'athlete') {
      const r = await createWorkout({ ...m, athleteId: target.id }, { data: { ...workout, localDate: s.date, timeZone: target.timeZone } });
      saved.push({ athleteId: target.id, workoutId: (r.body as { id: string }).id });
    } else {
      const r = await createGroupSession(m, { teamId: target.id, localDate: s.date, workout, athleteIds: target.members.map((x) => x.id) });
      saved.push(...(r.body as { items: { athleteId: string; workoutId: string }[] }).items);
    }
    created++;
  }
  await commandAs(meta.actorId, async (tx) => {
    await tx.query(`update public.ai_suggestions set state = 'accepted', output = output || jsonb_build_object('saved', $3::jsonb) where workspace_id = $1 and id = $2 and coach_id = auth.uid()`,
      [wid, v.suggestionId, JSON.stringify(saved)]);
    await audit(tx, wid, meta.actorId, 'ai.program.save', v.suggestionId, meta.requestId);
  });
  return { status: 201, body: { created, kind: target.kind } };
}

/**
 * publishAiProgram · C (D-252) : publie d’un geste les séances que le coach vient d’enregistrer depuis ce programme
 * (version de travail du moment ; une séance retirée depuis est passée). Une publication par élève, qui le prévient.
 * Publier reste un geste explicite : rien ne part à l’enregistrement.
 */
export async function publishAiProgram(meta: Meta, body: unknown): Promise<StoredResponse> {
  const p = parseWith(programContinueSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { suggestionId: string };
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const sug = (await tx.query<{ state: string; output: { saved?: { athleteId: string; workoutId: string }[] } }>(
      `select state, output from public.ai_suggestions where workspace_id = $1 and id = $2 and module = 'program' and coach_id = auth.uid()`, [wid, v.suggestionId])).rows[0];
    if (!sug) throw notVisible();
    const saved = sug.output.saved ?? [];
    if (sug.state !== 'accepted' || !saved.length) throw invalid([{ path: 'suggestionId', rule: 'Enregistre d’abord le programme en brouillon' }]);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.program.publish', key: meta.idempotencyKey, body: v }, async () => {
      const byAthlete = new Map<string, string[]>();
      for (const x of saved) byAthlete.set(x.athleteId, [...(byAthlete.get(x.athleteId) ?? []), x.workoutId]);
      let published = 0;
      for (const [aid, ids] of byAthlete) {
        await requireAssignedCoach(tx, wid, aid);
        const cur = await tx.query<{ id: string; working_revision: number }>(
          'select id, working_revision from public.workouts where workspace_id = $1 and athlete_id = $2 and id = any($3::uuid[])', [wid, aid, ids]);
        if (cur.rows.length) published += await publishInTx(tx, { workspaceId: wid, athleteId: aid, actorId: meta.actorId, requestId: meta.requestId }, cur.rows.map((r) => ({ id: r.id, revision: r.working_revision })));
      }
      await audit(tx, wid, meta.actorId, 'ai.program.publish', v.suggestionId, meta.requestId);
      return { status: 200, body: { published } };
    });
  });
}

