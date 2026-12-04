import {
  AI_GOAL_JSON_SCHEMA, AI_GOAL_PROMPT_VERSION, AI_GOAL_SYSTEM_PROMPT, goalAnalysisSchema, goalFacts, goalKey, goalUserMessage, hasGoal, redactNames,
  simulateGoalAnalysis, todayIn, type GoalAnalysis, type GoalInput, type Sport,
} from '@coachos/domain';
import { AI_COULD_NOT, evidenceHash, recordSuggestion, runWithTools } from '../ai/call';
import { AthleteRefs, openScope } from '../ai/tools';
import { commandAs, readAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { readAthleteProfile } from './athlete-profile';
import { readCoachMethod } from './coach-method';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireAssigned } from './portfolio';

/**
 * D-245 · « Analyser l’objectif » : à la demande du coach, l’IA lit le profil de l’élève (outils en lecture, avec les droits
 * du coach) et son objectif guidé, puis rend une analyse et une demande prête pour « Programme avec l’IA ». Rien n’est
 * créé ni envoyé à l’élève. L’analyse est gardée (ai_suggestions, module « goal ») tant que l’objectif ne change pas.
 */

const MANUAL = 'Tu peux préparer le programme à la main ou depuis ta bibliothèque';
type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; athleteId: string };

export interface GoalAnalysisView { suggestionId: string; source: 'simulation' | 'claude'; analysis: GoalAnalysis; createdAt: string; stale: boolean }

const goalOf = (p: NonNullable<Awaited<ReturnType<typeof readAthleteProfile>>>): GoalInput => ({
  goalKind: p.goalKind, goalGeneral: p.goalGeneral, goalDistance: p.goalDistance, goalTargetSeconds: p.goalTargetSeconds,
  nextEventName: p.nextEventName, nextEventDate: p.nextEventDate, mainGoal: p.mainGoal,
});

/** Dernière analyse de ce coach pour cet élève, marquée « à refaire » si l’objectif a changé depuis. */
export async function readGoalAnalysis(userId: string, wid: string, aid: string): Promise<GoalAnalysisView | null> {
  const profile = await readAthleteProfile(userId, wid, aid);
  return readAs(userId, async (tx) => {
    const r = (await tx.query<{ id: string; output: { analysis: GoalAnalysis; goalKey: string; source: 'simulation' | 'claude' }; created_at: Date }>(
      `select id, output, created_at from public.ai_suggestions
        where workspace_id = $1 and athlete_id = $2 and module = 'goal' and coach_id = auth.uid() order by created_at desc limit 1`, [wid, aid])).rows[0];
    if (!r) return null;
    return {
      suggestionId: r.id, source: r.output.source, analysis: r.output.analysis, createdAt: new Date(r.created_at).toISOString(),
      stale: !profile || r.output.goalKey !== goalKey(goalOf(profile)),
    };
  });
}

/** analyzeGoal · C : analyse de l’objectif d’un élève affecté au coach. */
export async function analyzeGoal(meta: Meta, body: unknown): Promise<StoredResponse> {
  if (body !== undefined && body !== null && (typeof body !== 'object' || Object.keys(body).length)) throw invalid([{ path: 'body', rule: 'Aucun champ attendu' }]);
  const { workspaceId: wid, athleteId: aid } = meta;
  const a = await commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, aid);
    return (await tx.query<{ display_name: string; time_zone: string }>('select display_name, time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, aid])).rows[0];
  });
  if (!a) throw notVisible();
  const profile = await readAthleteProfile(meta.actorId, wid, aid);
  const goal = profile ? goalOf(profile) : null;
  if (!profile || !goal || !hasGoal(goal)) throw invalid([{ path: 'goal', rule: 'L’élève n’a pas encore d’objectif : complète son bilan.' }]);

  const refs = new AthleteRefs();
  const scope = await openScope(meta.actorId, wid, refs);
  const ref = refs.ref(aid);
  const facts = goalFacts(ref, profile.sport as Sport, todayIn(a.time_zone), goal);
  const names = [a.display_name];
  const eventName = goal.nextEventName ? redactNames(goal.nextEventName, names) : null;
  const details = goal.mainGoal ? redactNames(goal.mainGoal, names) : null;
  const method = (await readCoachMethod(meta.actorId, wid)).method;
  const sessionsNow = { '0to1': 1, '2to3': 3, '4to5': 4, '6plus': 5 }[profile.weeklySessions] ?? null;

  const answer = await runWithTools<GoalAnalysis>({
    actorId: meta.actorId, workspaceId: wid, scope, manual: MANUAL, effort: 'medium', maxTokens: 8000, maxIterations: 5, long: true,
    system: AI_GOAL_SYSTEM_PROMPT, method, user: goalUserMessage(facts, eventName, details),
    jsonSchema: AI_GOAL_JSON_SCHEMA as unknown as Record<string, unknown>, schema: goalAnalysisSchema,
    simulate: async (call) => { await call('lireEleve', { eleve: ref }); return simulateGoalAnalysis(facts, sessionsNow); },
  });
  const analysis: GoalAnalysis = answer.output ?? {
    status: 'abstain', realisme: 'a_preciser', resume: '', explication: `${AI_COULD_NOT} ${MANUAL}.`, semaines: 8, seancesParSemaine: 3, axes: [], attention: [], demande: '',
  };
  const key = goalKey(goal);

  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.goal', key: meta.idempotencyKey, body: { aid } }, async () => {
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: aid, module: 'goal', model: answer.model, promptVersion: AI_GOAL_PROMPT_VERSION,
      hash: evidenceHash({ facts, eventName, details, v: AI_GOAL_PROMPT_VERSION }),
      output: { analysis, goalKey: key, facts, source: answer.source, usage: answer.usage, declined: answer.declined, toolCalls: answer.toolCalls },
    });
    await audit(tx, wid, meta.actorId, 'ai.goal', id, meta.requestId);
    const view: GoalAnalysisView = { suggestionId: id, source: answer.source, analysis, createdAt: new Date().toISOString(), stale: false };
    return { status: 200, body: view };
  }));
}
