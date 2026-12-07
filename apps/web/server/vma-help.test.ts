import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { addDays, todayIn, vmaTestWorkout } from '@coachos/domain';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, readAs, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { setAnthropicClient } from './ai/client';
import { readAthleteReferenceDetails, saveAthleteReferences } from './commands/athlete-references';
import { saveFeedback } from './commands/feedback';
import { adviseVma, readVmaHelp, type VmaAdviceView } from './commands/vma-help';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { athleteFile } from './repo/portfolio';
import { repoRoot } from './db/migrate';

// D-270 : « Renseigner la VMA » de quatre façons ; rien n’est enregistré sans le coach, la VMA garde origine, date et justification.

const today = todayIn(TIME_ZONE);
const d = (n: number) => addDays(today, n);
const meta = (actorId: string, aid = ATHLETES.camille, wid = WORKSPACE_A) => ({ actorId, workspaceId: wid, athleteId: aid, idempotencyKey: randomUUID(), requestId: randomUUID() });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const vmaTask = async () => (await athleteFile(USERS.marine, WORKSPACE_A, ATHLETES.camille, TIME_ZONE)).entry?.todo.some((t) => t.rule === 'vma_missing');
// Réponses conformes au contrat OpenAPI (comme contract.test.ts).
const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((x) => encodeURIComponent(x.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
function check(route: string, method: string, body: unknown) {
  const validate = ajv.getSchema(`openapi#/${ptr('paths', route, method, 'responses', '200', 'content', 'application/json', 'schema')}`)!;
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}
const env = { ...process.env };
afterEach(() => {
  setAnthropicClient(null);
  for (const k of ['ANTHROPIC_API_KEY', 'COACHOS_AI']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
});

beforeAll(async () => {
  setDb(await openDatabase());
  // Camille court, sans VMA : la tâche « Renseigner la VMA » est là.
  await commandAs(USERS.marine, (tx) => tx.query(`insert into public.athlete_profiles(workspace_id, athlete_id, sport_code, level, experience, weekly_sessions)
    values ($1, $2, 'running', 'intermediate', '1to3', '2to3') on conflict do nothing`, [WORKSPACE_A, ATHLETES.camille]));
  await commandAs(USERS.marine, (tx) => tx.query('delete from public.athlete_references where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, ATHLETES.camille]));
});

describe('Renseigner la VMA (D-270)', () => {
  it('prévoir un test : brouillon « Test 6 minutes » au jour proposé, puis vu comme prévu', async () => {
    const help = await readVmaHelp(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(help.vmaKmh).toBeNull();
    expect(help.plannedTest).toBeNull();
    expect(help.proposedTestOn > today).toBe(true);
    const r = await createWorkout(meta(USERS.marine) as never, vmaTestWorkout('vma6', help.proposedTestOn, help.timeZone));
    expect(r.status).toBe(201);
    const again = await readVmaHelp(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(again.plannedTest).toMatchObject({ title: 'Test 6 minutes', on: help.proposedTestOn, published: false });
    expect(again.proposedTestOn).not.toBe(help.proposedTestOn); // le jour est pris
    check('/workspaces/{wid}/athletes/{aid}/vma-help', 'get', again);
  });

  it('entraînements : sorties transmises, calcul et justification ; rien d’enregistré', async () => {
    const w = await createWorkout(meta(USERS.marine) as never, { data: { localDate: d(-2), timeZone: TIME_ZONE, sport: 'running', title: 'Footing', durationSeconds: 3000, instructions: null, intervals: [] } });
    const id = (w.body as { id: string }).id;
    await publishWorkouts(meta(USERS.marine) as never, { changes: [{ id, revision: 1 }] });
    await saveFeedback({ ...meta(USERS.camille), workoutId: id } as never, { publishedRevision: 1, expectedRevision: null, state: 'completed', durationSeconds: 3000, distanceM: 9000 });
    const help = await readVmaHelp(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(help.runs).toEqual([{ on: d(-2), title: 'Footing', meters: 9000, seconds: 3000 }]);
    expect(help.fromRuns?.vmaKmh).toBe(15.4);
    expect(help.fromRuns?.formula).toContain('÷ 0,7');
    check('/workspaces/{wid}/athletes/{aid}/vma-help', 'get', help);
    expect((await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille)).vmaKmh).toBeNull();
    expect(await vmaTask()).toBe(true);
  });

  it('course récente avec l’avis de l’IA (simulation) : le calcul, la formule ; rien d’enregistré', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const r = (await adviseVma(meta(USERS.marine), { meters: 10_000, seconds: 2700, doneOn: d(-6), context: 'Il faisait chaud pour Camille' })).body as VmaAdviceView;
    expect(r.source).toBe('simulation');
    expect(r.advice).toMatchObject({ status: 'ready', vmaKmh: 15.7 });
    expect(r.computed?.formula).toContain('85 %');
    check('/workspaces/{wid}/athletes/{aid}/vma-advice', 'post', r);
    expect((await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille)).vmaKmh).toBeNull();
    // Le nom de l’élève ne part pas dans les précisions ; la suggestion est journalisée (module « vma »).
    const row = await readAs(USERS.marine, async (tx) => (await tx.query<{ output: { facts: unknown } }>(
      `select output from public.ai_suggestions where id = $1 and module = 'vma'`, [r.suggestionId])).rows[0]);
    expect(JSON.stringify(row?.output)).not.toContain('Camille');
    expect(await codeOf(adviseVma(meta(USERS.marine), { meters: 10_000, seconds: 2700, doneOn: d(3) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(adviseVma(meta(USERS.marine), { meters: 10_000, seconds: 2700, doneOn: d(-1), distanceStrava: 1 }))).toBe('INVALID_FIELDS');
  });

  it('valider garde l’origine, la date et la justification, et ferme la tâche ; à la main ensuite', async () => {
    expect(await vmaTask()).toBe(true);
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15.7, origin: 'performance', measuredOn: d(-6), basis: '10 km en 45:00 le 1 déc.' });
    const kept = await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(kept.vmaKmh).toBe(15.7);
    expect(kept.vma).toEqual({ source: 'performance', on: d(-6), basis: '10 km en 45:00 le 1 déc.' });
    expect(await vmaTask()).toBe(false);
    // L’élève lit la même origine.
    expect((await readAthleteReferenceDetails(USERS.camille, WORKSPACE_A, ATHLETES.camille)).vma.source).toBe('performance');

    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15.4, origin: 'sessions', basis: '1 sortie réalisée, 5:33/km en moyenne' });
    expect((await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille)).vma).toEqual({ source: 'sessions', on: today, basis: '1 sortie réalisée, 5:33/km en moyenne' });
    // À la main : origine « coach », la justification d’avant s’efface.
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16 });
    expect((await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille)).vma).toEqual({ source: 'coach', on: today, basis: null });
    expect((await readVmaHelp(USERS.marine, WORKSPACE_A, ATHLETES.camille)).vmaKmh).toBe(16);
  });

  it('droits : coach de l’espace seulement (ni l’élève, ni un autre élève, ni le coach d’un autre espace)', async () => {
    for (const [user, aid, wid] of [[USERS.camille, ATHLETES.camille, WORKSPACE_A], [USERS.noah, ATHLETES.camille, WORKSPACE_A], [USERS.hugo, ATHLETES.camille, WORKSPACE_A], [USERS.hugo, ATHLETES.camille, WORKSPACE_B]] as const) {
      expect(await codeOf(readVmaHelp(user, wid, aid))).toBe('RESOURCE_NOT_VISIBLE');
      expect(await codeOf(adviseVma(meta(user, aid, wid), { meters: 10_000, seconds: 2700, doneOn: d(-1) }))).toBe('RESOURCE_NOT_VISIBLE');
    }
    expect(await codeOf(saveAthleteReferences(meta(USERS.camille), { vmaKmh: 20, origin: 'sessions' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15, origin: 'strava' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15, basis: 'x'.repeat(161) }))).toBe('INVALID_FIELDS');
  });
});
