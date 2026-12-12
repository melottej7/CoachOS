import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { proposeProgramDraft, publishAiProgram, saveAiProgram, type ProgramProposalResponse } from './commands/ai-program';
import { createWorkout, publishWorkouts, updateWorkout } from './commands/workouts';
import { aiJournal, undoAiChange } from './commands/ai-journal';

// Décision 2026-12-08-journal-ia : journal des changements faits avec l’IA, annulables 7 jours, travail du coach gardé.

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
const route = '/workspaces/{wid}/athletes/{aid}/ai-changes/{cid}/undo';

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
const undo = (actorId: string, aid: string, changeId: string, wid = WORKSPACE_A) => undoAiChange({ ...meta(actorId, wid), athleteId: aid, changeId }, {});
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const working = async (sid: string) => (await commandAs(USERS.marine, (tx) => tx.query<{ working_revision: number; published_revision: number | null; title: string; canceled: boolean }>(
  `select w.working_revision, w.published_revision, r.title, r.canceled from public.workouts w join public.workout_revisions r
     on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision where w.id = $1`, [sid]))).rows[0]!;
const monday = addDays(weekStart(todayIn(TIME_ZONE)), 7);

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('journal des changements de l’IA', () => {
  it('programme écrit avec l’IA : listé, annulé une fois ; la séance modifiée par le coach est gardée', async () => {
    const r = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force, 2 séances par semaine', weeks: 2, startMonday: monday, target: { kind: 'athlete', id: ATHLETES.noah } })).body as ProgramProposalResponse;
    const sessions = r.program.weeks.flatMap((w) => w.sessions.map((s) => ({ date: s.date, sport: s.sport, title: s.title, notation: s.notation })));
    await saveAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId, sessions });
    await publishAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId });

    const [entry] = await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    expect(entry).toMatchObject({ id: r.suggestionId, kind: 'program', label: 'Programme écrit avec l’IA', undoable: true, undone: null });
    expect(entry!.sessions).toHaveLength(4);
    expect(await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.camille)).toEqual([]);

    // Le coach retouche une séance : elle reste telle quelle à l’annulation.
    const touched = entry!.sessions[0]!.workoutId;
    await updateWorkout({ ...meta(USERS.marine), athleteId: ATHLETES.noah, workoutId: touched }, { expectedRevision: 1, data: { localDate: entry!.sessions[0]!.localDate, timeZone: TIME_ZONE, sport: 'strength', title: 'Retouchée par le coach', durationSeconds: 1800, instructions: null } });

    expect(await codeOf(undo(USERS.camille, ATHLETES.noah, r.suggestionId))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(undo(USERS.hugo, ATHLETES.noah, r.suggestionId, WORKSPACE_B))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(undo(USERS.marine, ATHLETES.camille, r.suggestionId))).toBe('RESOURCE_NOT_VISIBLE');

    const u = await undo(USERS.marine, ATHLETES.noah, r.suggestionId);
    const validate = ajv.getSchema(`openapi#/${ptr('paths', route, 'post', 'responses', '200', 'content', 'application/json', 'schema')}`)!;
    expect(validate(u.body), JSON.stringify(validate.errors)).toBe(true);
    expect(u.body).toEqual({ undone: 3, kept: 1, republished: 3 });
    for (const s of entry!.sessions.slice(1)) expect(await working(s.workoutId)).toMatchObject({ working_revision: 2, published_revision: 2, canceled: true });
    expect(await working(touched)).toMatchObject({ title: 'Retouchée par le coach', canceled: false });
    const [after] = await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    expect(after).toMatchObject({ undoable: false, undone: { undone: 3, kept: 1 } });
    expect(await codeOf(undo(USERS.marine, ATHLETES.noah, r.suggestionId))).toBe('CONFLICT_OR_QUOTA');
  });

  it('séance modifiée par l’IA : remise comme avant et republiée ; plus de 7 jours : refusé', async () => {
    const m = { ...meta(USERS.marine), athleteId: ATHLETES.camille };
    const w = await createWorkout(m, { data: { localDate: addDays(monday, 2), timeZone: TIME_ZONE, sport: 'running', title: 'Seuil 3 × 10 min', durationSeconds: 3600, instructions: null } });
    const sid = (w.body as { id: string }).id;
    await publishWorkouts({ ...m, idempotencyKey: randomUUID() }, { changes: [{ id: sid, revision: 1 }] });
    await updateWorkout({ ...m, idempotencyKey: randomUUID(), workoutId: sid }, { expectedRevision: 1, data: { localDate: addDays(monday, 2), timeZone: TIME_ZONE, sport: 'running', title: 'Footing facile', durationSeconds: 2400, instructions: null } });
    await publishWorkouts({ ...m, idempotencyKey: randomUUID() }, { changes: [{ id: sid, revision: 2 }] });
    const ins = (at: string) => commandAs(USERS.marine, async (tx) => (await tx.query<{ id: string }>(
      `insert into public.ai_suggestions(workspace_id, athlete_id, coach_id, module, state, model_id, prompt_version, evidence_hash, evidence_refs, output, created_at)
       values ($1, $2, $3, 'adaptation', 'accepted', 'simulation', 'test', 'x', '[]', $4::jsonb, $5::timestamptz) returning id`,
      [WORKSPACE_A, ATHLETES.camille, USERS.marine, JSON.stringify({ label: 'Séance allégée', applied: [{ athleteId: ATHLETES.camille, workoutId: sid, before: 1, after: 2 }] }), at])).rows[0]!.id);
    const old = await ins(new Date(Date.now() - 8 * 86_400_000).toISOString());
    expect(await codeOf(undo(USERS.marine, ATHLETES.camille, old))).toBe('CONFLICT_OR_QUOTA');
    const id = await ins(new Date().toISOString());
    const list = await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(list.find((e) => e.id === id)).toMatchObject({ kind: 'adjustment', label: 'Séance allégée', undoable: true });
    expect(list.find((e) => e.id === old)).toMatchObject({ undoable: false });
    expect((await undo(USERS.marine, ATHLETES.camille, id)).body).toEqual({ undone: 1, kept: 0, republished: 1 });
    expect(await working(sid)).toMatchObject({ working_revision: 3, published_revision: 3, title: 'Seuil 3 × 10 min', canceled: false });
  });
});
