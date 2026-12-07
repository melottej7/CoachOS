import { randomUUID } from 'node:crypto';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { readEstimateReferences, saveAthleteReferences } from './commands/athlete-references';
import { saveFeedback } from './commands/feedback';
import { addPerformance } from './commands/performances';
import { createWorkout, publishWorkouts } from './commands/workouts';

// D-266 : la VMA des estimations vient de ce que l’élève a transmis (sorties, résultat), la VMA du coach passe avant.

const today = todayIn(TIME_ZONE);
const d = (n: number) => addDays(today, n);
const meta = (actorId: string, aid = ATHLETES.noah, wid = WORKSPACE_A) => ({ actorId, workspaceId: wid, athleteId: aid, idempotencyKey: randomUUID(), requestId: randomUUID() });

beforeAll(async () => { setDb(await openDatabase()); });

describe('VMA des estimations (D-266)', () => {
  it('rien de transmis, puis ses sorties, puis un résultat, puis la VMA du coach ; droits', async () => {
    expect((await readEstimateReferences(USERS.marine, WORKSPACE_A, ATHLETES.noah)).vma).toBeNull();

    // Une sortie réalisée : 10 km en 1 h, dits dans le retour.
    const w = await createWorkout(meta(USERS.marine) as never, { data: { localDate: d(-3), timeZone: TIME_ZONE, sport: 'running', title: 'Sortie', durationSeconds: 3600, instructions: null, intervals: [] } });
    const id = ((w.body as { item?: { id: string }; id?: string }).item?.id ?? (w.body as { id: string }).id);
    await publishWorkouts(meta(USERS.marine) as never, { changes: [{ id, revision: 1 }] });
    await saveFeedback({ ...meta(USERS.noah), workoutId: id } as never, { publishedRevision: 1, expectedRevision: null, state: 'completed', durationSeconds: 3600, distanceM: 10000 });
    const bySessions = await readEstimateReferences(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    expect(bySessions.vma).toMatchObject({ vmaKmh: 14.3, origin: 'sessions' });
    expect(bySessions.estimate.vmaKmh).toBe(14.3);
    expect(bySessions.refs.vmaKmh).toBeNull(); // les allures cibles restent sans VMA

    // Un résultat de course enregistré passe devant.
    await addPerformance(meta(USERS.marine), { sport: 'running', kind: 'race', name: null, distanceM: 10000, durationS: 2790, doneOn: d(-30) });
    expect((await readEstimateReferences(USERS.marine, WORKSPACE_A, ATHLETES.noah)).vma?.origin).toBe('performance');
    // L’élève lit la même estimation pour lui-même.
    expect((await readEstimateReferences(USERS.noah, WORKSPACE_A, ATHLETES.noah)).vma?.origin).toBe('performance');

    // Droits : ni un autre élève, ni le coach d’un autre espace.
    for (const [user, wid] of [[USERS.camille, WORKSPACE_A], [USERS.hugo, WORKSPACE_B], [USERS.hugo, WORKSPACE_A]] as const) {
      const other = await readEstimateReferences(user, wid, ATHLETES.noah);
      expect(other.vma).toBeNull();
      expect(other.estimate.vmaKmh).toBeNull();
    }

    // La VMA fixée par le coach passe avant tout.
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16 });
    const fixed = await readEstimateReferences(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    expect(fixed.vma).toEqual({ vmaKmh: 16, origin: 'fixed', from: null });
    expect(fixed.refs.vmaKmh).toBe(16);
  });
});
