import { randomUUID } from 'node:crypto';
import { todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { morningBrief, type BriefView } from './commands/brief';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { addDays } from '@coachos/domain';

// Décision 2026-12-08-brief-du-matin : le brief du matin, coach de l’espace seulement, journal sans prénom.

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}

beforeAll(async () => {
  setDb(await openDatabase());
  // Une séance de Noah publiée avant-hier, sans retour : « sans nouvelle ».
  const m = { actorId: USERS.marine, workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah, idempotencyKey: randomUUID(), requestId: randomUUID() };
  const day = addDays(todayIn(TIME_ZONE), -2);
  const w = await createWorkout(m as never, { data: { localDate: day, timeZone: TIME_ZONE, sport: 'cycling', title: 'Sortie du brief', durationSeconds: 3600, instructions: null, intervals: [] } });
  const sid = ((w.body as { id?: string; item?: { id: string } }).item?.id ?? (w.body as { id: string }).id);
  await publishWorkouts({ ...m, idempotencyKey: randomUUID() } as never, { changes: [{ id: sid, revision: 1 }] });
});

describe('brief du matin', () => {
  it('le coach reçoit un résumé et des lignes reliées à ses élèves, prénoms remis', async () => {
    const r = await morningBrief(meta(USERS.marine), {});
    expect(r.status).toBe(200);
    const b = r.body as BriefView;
    expect(b.source).toBe('simulation');
    expect(b.resume).toMatch(/élèves? suivis? : /);
    expect(b.lignes.length).toBeGreaterThan(0);
    for (const l of b.lignes) if (l.athleteId) expect(Object.values(ATHLETES)).toContain(l.athleteId);
  });

  it('le journal garde les références, jamais les noms', async () => {
    const b = (await morningBrief(meta(USERS.marine), {})).body as BriefView;
    const row = (await commandAs(USERS.marine, (tx) => tx.query<{ output: unknown; athlete_id: string | null }>('select output, athlete_id from public.ai_suggestions where id = $1', [b.suggestionId]))).rows[0]!;
    const text = JSON.stringify(row.output);
    expect(row.athlete_id).toBeNull();
    expect(text).toContain('"ref":"E1"');
    for (const n of ['Camille', 'Noah', 'Laurent', 'Dubois']) expect(text).not.toContain(n);
  });

  it('ni l’élève, ni un coach d’un autre espace, ni un corps inattendu', async () => {
    expect(await codeOf(morningBrief(meta(USERS.camille), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(morningBrief(meta(USERS.marine, WORKSPACE_B), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(morningBrief(meta(USERS.marine), { x: 1 }))).toBe('INVALID_FIELDS');
  });
});
