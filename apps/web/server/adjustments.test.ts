import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { saveFeedback } from './commands/feedback';
import { readCoachMethod, saveCoachMethod } from './commands/coach-method';
import { applyAdjustment, dismissAdjustment, pendingAdjustments } from './commands/adjustments';
import { aiJournal, undoAiChange } from './commands/ai-journal';

// Décision 2026-12-08-ajustements-et-regles : règles éteintes par défaut, ajustement préparé, appliqué, journalisé, annulable.

const today = todayIn(TIME_ZONE);
const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
async function session(aid: string, localDate: string, title: string, minutes: number, publish: boolean) {
  const m = { ...meta(USERS.marine), athleteId: aid };
  const w = await createWorkout(m, { data: { localDate, timeZone: TIME_ZONE, sport: 'running', title, durationSeconds: minutes * 60, instructions: null } });
  const id = (w.body as { id: string }).id;
  if (publish) await publishWorkouts({ ...m, idempotencyKey: randomUUID() }, { changes: [{ id, revision: 1 }] });
  return id;
}
async function hardFeedback(aid: string, user: string, title: string, rpe: number) {
  const id = await session(aid, addDays(today, -1), title, 45, true);
  await saveFeedback({ ...meta(user), athleteId: aid, workoutId: id }, { publishedRevision: 1, expectedRevision: null, state: 'completed', durationSeconds: 2700, rpe, comment: null });
}
async function setRules(level: 'off' | 'suggest' | 'prepare') {
  const cur = await readCoachMethod(USERS.marine, WORKSPACE_A);
  await saveCoachMethod(meta(USERS.marine), { expectedVersion: cur.version, method: { ...cur.method, autonomy: { hard: { level, effortMin: 8, days: 3, cutPct: 20 }, missed: { level: 'off', count: 2 } } }, reason: 'Règles' });
}

let tomorrow = '', later = '';
beforeAll(async () => {
  setDb(await openDatabase());
  await hardFeedback(ATHLETES.noah, USERS.noah, 'Fractionné court', 9);
  tomorrow = await session(ATHLETES.noah, addDays(today, 1), 'Footing', 50, true);
  later = await session(ATHLETES.noah, addDays(today, 2), 'Sortie', 60, false);
});

describe('ajustements après retour', () => {
  it('éteint par défaut ; « me le préparer » : appliqué tel que vu, republié, journalisé et annulable', async () => {
    expect(await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).toEqual([]);
    await setRules('prepare');
    const [p] = (await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).filter((x) => x.athleteId === ATHLETES.noah);
    expect(p).toMatchObject({ level: 'prepare', name: 'Noah Dubois' });
    expect(p!.text).toMatch(/« Fractionné court » très dure \(effort 9\/10\) : alléger les séances des 3 jours suivants de 20 %/);
    const ours = p!.changes.filter((c) => c.id === tomorrow || c.id === later);
    expect(ours).toHaveLength(2);
    for (const c of ours) expect(c.afterSeconds!).toBeLessThan(c.beforeSeconds);

    const seen = p!.changes.map((c) => ({ id: c.id, revision: c.revision }));
    expect(await codeOf(applyAdjustment(meta(USERS.camille), { athleteId: ATHLETES.noah, key: p!.key, seen }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(applyAdjustment(meta(USERS.hugo, WORKSPACE_B), { athleteId: ATHLETES.noah, key: p!.key, seen }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(applyAdjustment(meta(USERS.marine), { athleteId: ATHLETES.noah, key: p!.key, seen: seen.map((x) => ({ ...x, revision: x.revision + 1 })) }))).toBe('CONFLICT_OR_QUOTA');
    const r = await applyAdjustment(meta(USERS.marine), { athleteId: ATHLETES.noah, key: p!.key, seen });
    expect(r.body).toMatchObject({ updated: p!.changes.length });
    expect((r.body as { republished: number }).republished).toBeGreaterThanOrEqual(1);
    expect((await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).some((x) => x.key === p!.key)).toBe(false);

    const entry = (await aiJournal(USERS.marine, WORKSPACE_A, ATHLETES.noah)).find((e) => e.label === 'Ajustement selon tes règles')!;
    expect(entry).toMatchObject({ kind: 'adjustment', undoable: true });
    const u = await undoAiChange({ ...meta(USERS.marine), athleteId: ATHLETES.noah, changeId: entry.id }, {});
    expect(u.body).toMatchObject({ undone: p!.changes.length, kept: 0 });
  });

  it('« me le signaler » : une ligne sans calcul ; « Ignorer » la retire pour de bon', async () => {
    await hardFeedback(ATHLETES.camille, USERS.camille, 'Côtes', 10);
    await setRules('suggest');
    const p = (await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).find((x) => x.athleteId === ATHLETES.camille)!;
    expect(p).toMatchObject({ level: 'suggest', changes: [] });
    expect(await codeOf(applyAdjustment(meta(USERS.marine), { athleteId: ATHLETES.camille, key: p.key, seen: [] }))).toBe('CONFLICT_OR_QUOTA');
    expect(await codeOf(dismissAdjustment(meta(USERS.marine), { athleteId: ATHLETES.noah, key: p.key }))).toBe('INVALID_FIELDS');
    expect(await codeOf(dismissAdjustment(meta(USERS.camille), { athleteId: ATHLETES.camille, key: p.key }))).toBe('RESOURCE_NOT_VISIBLE');
    expect((await dismissAdjustment(meta(USERS.marine), { athleteId: ATHLETES.camille, key: p.key })).body).toEqual({ dismissed: true });
    expect((await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).some((x) => x.key === p.key)).toBe(false);
    // Un nouveau retour très dur, même moins dur que celui ignoré, revient comme un nouveau signal.
    await hardFeedback(ATHLETES.camille, USERS.camille, 'Seuil', 9);
    const next = (await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).find((x) => x.athleteId === ATHLETES.camille);
    expect(next?.key).toBeDefined();
    expect(next!.key).not.toBe(p.key);
    expect(next!.text).toMatch(/« Seuil » très dure \(effort 9\/10\)/);
    await setRules('off');
    expect(await pendingAdjustments(USERS.marine, WORKSPACE_A, TIME_ZONE)).toEqual([]);
  });
});
