import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { setAnthropicClient } from './ai/client';
import { analyzeGoal, readGoalAnalysis, type GoalAnalysisView } from './commands/ai-goal';

// D-244, D-245 : objectif guidé de l’élève, analysé par l’IA à la demande du coach.

const meta = (actorId: string, athleteId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid, athleteId });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const setGoal = (aid: string, sql: string, args: unknown[] = []) => commandAs(USERS.marine, (tx) => tx.query(
  `update public.athlete_profiles set ${sql} where workspace_id = $1 and athlete_id = $2`, [WORKSPACE_A, aid, ...args]));
const env = { ...process.env };
afterEach(() => {
  setAnthropicClient(null);
  for (const k of ['ANTHROPIC_API_KEY', 'COACHOS_AI']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
});

beforeAll(async () => {
  setDb(await openDatabase());
  // Le jeu fictif n’a pas de bilan : un profil simple pour Camille et Noah.
  await commandAs(USERS.marine, (tx) => tx.query(`insert into public.athlete_profiles(workspace_id, athlete_id, sport_code, level, experience, weekly_sessions)
    values ($1, $2, 'running', 'intermediate', '1to3', '2to3'), ($1, $3, 'running', 'beginner', 'lt1', '0to1') on conflict do nothing`, [WORKSPACE_A, ATHLETES.camille, ATHLETES.noah]));
});

describe('analyse de l’objectif (D-245)', () => {
  it('simulation : objectif daté analysé, gardé, puis « à refaire » quand l’objectif change', async () => {
    await setGoal(ATHLETES.camille, `goal_kind = 'dated', goal_general = null, goal_distance = 'half', next_event_date = $3, goal_target_seconds = 6300, main_goal = null`, ['2027-04-11']);
    const r = (await analyzeGoal(meta(USERS.marine, ATHLETES.camille), {})).body as GoalAnalysisView;
    expect(r).toMatchObject({ source: 'simulation', stale: false, analysis: { status: 'ready' } });
    expect(r.analysis.resume).toMatch(/Semi-marathon/);
    expect(r.analysis.resume).toMatch(/1 h 45/);
    expect(r.analysis.semaines).toBeLessThanOrEqual(52); // D-250
    expect(JSON.stringify(r)).not.toMatch(/Camille|Laurent/);
    expect(await readGoalAnalysis(USERS.marine, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ suggestionId: r.suggestionId, stale: false });
    await setGoal(ATHLETES.camille, 'goal_target_seconds = 6000');
    expect(await readGoalAnalysis(USERS.marine, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ suggestionId: r.suggestionId, stale: true });
    // Un autre coach ne voit pas l’analyse.
    expect(await readGoalAnalysis(USERS.hugo, WORKSPACE_A, ATHLETES.camille)).toBeNull();
  });

  it('sans objectif : refus clair ; droits : autre espace, élève, élève d’un autre coach', async () => {
    await setGoal(ATHLETES.noah, 'goal_kind = null, goal_general = null, goal_distance = null, goal_target_seconds = null, main_goal = null, next_event_date = null');
    expect(await codeOf(analyzeGoal(meta(USERS.marine, ATHLETES.noah), {}))).toBe('INVALID_FIELDS');
    expect(await codeOf(analyzeGoal(meta(USERS.hugo, ATHLETES.camille, WORKSPACE_B), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(analyzeGoal(meta(USERS.camille, ATHLETES.camille), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(analyzeGoal(meta(USERS.marine, ATHLETES.lea), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(analyzeGoal(meta(USERS.marine, ATHLETES.camille), { texte: 'x' }))).toBe('INVALID_FIELDS');
  });

  it('Claude (faux runner) : faits et précisions sans nom ; analyse validée', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-sans-appel';
    delete process.env.COACHOS_AI;
    const seen: Record<string, unknown>[] = [];
    const out = { status: 'ready', realisme: 'ambitieux', resume: 'Semi en 1 h 40.', explication: 'Délai court.', semaines: 8, seancesParSemaine: 4, axes: ['Seuil'], attention: ['Charge'], demande: 'Programme de 8 semaines…' };
    setAnthropicClient({ beta: { messages: { toolRunner: (params: Record<string, unknown>) => {
      seen.push(params);
      return (async function* run() { yield { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 300 }, content: [{ type: 'text', text: JSON.stringify(out) }] }; })();
    } } } } as unknown as Anthropic);
    await setGoal(ATHLETES.camille, `main_goal = 'Camille veut finir fort, comme son frère'`);
    const r = (await analyzeGoal(meta(USERS.marine, ATHLETES.camille), {})).body as GoalAnalysisView;
    expect(r).toMatchObject({ source: 'claude', analysis: out });
    const msg = (seen[0]!.messages as { content: string }[])[0]!.content;
    expect(msg).toMatch(/"type":"daté".*"distance":"Semi-marathon".*"chronoVise":"1 h 40"/);
    expect(msg).toMatch(/<precisions>l’élève veut finir fort, comme son frère<\/precisions>/);
    expect(msg).not.toMatch(/Camille|Laurent|[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
