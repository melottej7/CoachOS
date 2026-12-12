import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { askAssistant, type AssistantResponse } from './commands/ai-assistant';
import { applyAssistantChanges } from './commands/assistant-changes';
import { aiJournal, undoAiChange } from './commands/ai-journal';
import { createWorkout, publishWorkouts } from './commands/workouts';

// Décision 2026-12-08-assistant-qui-agit : l’assistant propose, le coach valide l’avant et l’après ; journal et annulation.

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const ask = async (text: string) => (await askAssistant(meta(USERS.marine), { text })).body as AssistantResponse;
const today = todayIn(TIME_ZONE);
const working = async (sid: string) => (await commandAs(USERS.marine, (tx) => tx.query<{ working_revision: number; published_revision: number | null; local_date: string; duration_seconds: number | null }>(
  `select w.working_revision, w.published_revision, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.duration_seconds from public.workouts w join public.workout_revisions r
     on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision where w.id = $1`, [sid]))).rows[0]!;

beforeAll(async () => {
  setDb(await openDatabase());
  // Toutes les séances à venir de Noah cette semaine et la suivante sont remplacées par une seule, publiée, demain.
  await commandAs(USERS.marine, (tx) => tx.query(`update public.workout_revisions r set canceled = true, cancellation_reason = 'test'
    from public.workouts w where w.workspace_id = r.workspace_id and w.athlete_id = r.athlete_id and w.id = r.workout_id and r.number = w.working_revision
      and w.athlete_id = $1 and r.local_date > $2::date`, [ATHLETES.noah, today]));
  const m = { ...meta(USERS.marine), athleteId: ATHLETES.noah };
  const w = await createWorkout(m, { data: { localDate: addDays(today, 1), timeZone: TIME_ZONE, sport: 'running', title: 'Seuil à alléger', durationSeconds: 3000, instructions: null } });
  await publishWorkouts({ ...m, idempotencyKey: randomUUID() }, { changes: [{ id: (w.body as { id: string }).id, revision: 1 }] });
});

describe('assistant qui agit', () => {
  it('« allège » : avant et après proposés, rien ne change avant la validation ; appliqué une fois, journalisé, annulable', async () => {
    const r = await ask('Allège la prochaine séance de Noah de 30 %');
    expect(r.changes).toHaveLength(1);
    const c = r.changes[0]!;
    expect(c).toMatchObject({ name: 'Noah', title: 'Seuil à alléger', action: 'alleger', before: { date: addDays(today, 1), seconds: 3000 }, after: { date: addDays(today, 1), seconds: 2100 } });
    expect((await working(c.workoutId)).working_revision).toBe(1);

    expect(await codeOf(applyAssistantChanges(meta(USERS.marine), { suggestionId: r.suggestionId, workoutIds: [randomUUID()] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(applyAssistantChanges(meta(USERS.hugo, WORKSPACE_B), { suggestionId: r.suggestionId, workoutIds: [c.workoutId] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(applyAssistantChanges(meta(USERS.camille), { suggestionId: r.suggestionId, workoutIds: [c.workoutId] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect((await applyAssistantChanges(meta(USERS.marine), { suggestionId: r.suggestionId, workoutIds: [c.workoutId] })).body).toEqual({ updated: 1, republished: 1 });
    expect(await working(c.workoutId)).toMatchObject({ working_revision: 2, published_revision: 2, duration_seconds: 2100 });
    expect(await codeOf(applyAssistantChanges(meta(USERS.marine), { suggestionId: r.suggestionId, workoutIds: [c.workoutId] }))).toBe('CONFLICT_OR_QUOTA');

    const entry = (await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.noah)).find((e) => e.id === r.suggestionId)!;
    expect(entry).toMatchObject({ kind: 'assistant', label: 'Demandé à l’assistant : alléger', undoable: true });
    expect((await undoAiChange({ ...meta(USERS.marine), athleteId: ATHLETES.noah, changeId: r.suggestionId }, {})).body).toMatchObject({ undone: 1 });
    expect(await working(c.workoutId)).toMatchObject({ working_revision: 3, duration_seconds: 3000 });
  });

  it('« décale » : au lendemain ; une séance changée entre-temps n’est pas modifiée', async () => {
    const r = await ask('Décale la prochaine séance de Noah');
    const c = r.changes[0]!;
    expect(c).toMatchObject({ action: 'decaler', after: { date: addDays(c.before.date, 1) } });
    await commandAs(USERS.marine, (tx) => tx.query('update public.workouts set working_revision = working_revision where id = $1', [c.workoutId]));
    const again = await ask('Décale la prochaine séance de Noah');
    // La première proposition reste valable ; l’appliquer après une autre modification est refusé.
    expect((await applyAssistantChanges(meta(USERS.marine), { suggestionId: again.suggestionId, workoutIds: [c.workoutId] })).body).toMatchObject({ updated: 1 });
    expect(await codeOf(applyAssistantChanges(meta(USERS.marine), { suggestionId: r.suggestionId, workoutIds: [c.workoutId] }))).toBe('CONFLICT_OR_QUOTA');
    expect((await working(c.workoutId)).local_date).toBe(addDays(c.before.date, 1));
  });
});
