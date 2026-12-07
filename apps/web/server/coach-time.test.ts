import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb, type Db } from './db/client';
import { TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { founderCoachTime, readCoachTime, recordCoachTime, setCoachTimeReference } from './commands/coach-time';
import { exportMyData } from './commands/privacy';

// D-264 : « Mon temps » : mesures du coach, sans élève ; chacun relit les siennes, le fondateur des médianes sans nom.

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
function check(route: string, method: string, status: number, body: unknown) {
  expect(Object.keys(spec.paths[route]?.[method]?.responses ?? {})).toContain(String(status));
  const validate = ajv.getSchema(`openapi#/${ptr('paths', route, method, 'responses', String(status), 'content', 'application/json', 'schema')}`)!;
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function code(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const count = async (wid = WORKSPACE_A) =>
  (await commandAs(USERS.marine, (tx) => tx.query<{ n: number }>('select count(*)::int as n from public.coach_time_samples where workspace_id = $1', [wid]))).rows[0]!.n;

let db: Db;
beforeAll(async () => { db = await openDatabase(); setDb(db); });

describe('mon temps (D-264)', () => {
  it('le coach enregistre un geste ; réponse conforme au contrat ; relu dans la semaine et le mois', async () => {
    const r = await recordCoachTime(meta(USERS.marine), { gesture: 'session', method: 'hand', seconds: 540 });
    check('/workspaces/{wid}/coach-time', 'post', r.status, r.body);
    await recordCoachTime(meta(USERS.marine), { gesture: 'session', method: 'ai', seconds: 120 });
    await recordCoachTime(meta(USERS.marine), { gesture: 'review', method: 'hand', seconds: 75 });
    const t = await readCoachTime(USERS.marine, WORKSPACE_A, TIME_ZONE);
    expect(t.week.count).toBe(3);
    expect(t.month.count).toBe(3);
    const session = t.week.gestures.find((g) => g.gesture === 'session')!;
    expect(session).toMatchObject({ count: 2, totalSeconds: 660, medianSeconds: 330, savedSeconds: null });
    expect(session.byMethod.map((m) => m.method)).toEqual(['hand', 'ai']);
  });

  it('la référence « sans CoachOS » donne le temps gagné ; null l’efface', async () => {
    const r = await setCoachTimeReference(meta(USERS.marine), { gesture: 'session', minutes: 15 });
    check('/workspaces/{wid}/coach-time/references', 'put', r.status, r.body);
    await setCoachTimeReference(meta(USERS.marine), { gesture: 'session', minutes: 12 }); // remplace
    let t = await readCoachTime(USERS.marine, WORKSPACE_A, TIME_ZONE);
    expect(t.references).toEqual({ session: 12 });
    expect(t.week.gestures.find((g) => g.gesture === 'session')!.savedSeconds).toBe(2 * 12 * 60 - 660);
    expect(t.week.savedSeconds).toBe(2 * 12 * 60 - 660);
    const cleared = await setCoachTimeReference(meta(USERS.marine), { gesture: 'session', minutes: null });
    check('/workspaces/{wid}/coach-time/references', 'put', cleared.status, cleared.body);
    t = await readCoachTime(USERS.marine, WORKSPACE_A, TIME_ZONE);
    expect(t.references).toEqual({});
    expect(t.week.savedSeconds).toBeNull();
  });

  it('droits : un élève, ou le coach d’un autre espace, ne peut rien écrire ici', async () => {
    const before = await count();
    expect(await code(recordCoachTime(meta(USERS.camille), { gesture: 'session', method: 'hand', seconds: 60 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(recordCoachTime(meta(USERS.hugo), { gesture: 'session', method: 'hand', seconds: 60 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(setCoachTimeReference(meta(USERS.camille), { gesture: 'review', minutes: 5 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await code(setCoachTimeReference(meta(USERS.hugo), { gesture: 'review', minutes: 5 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await count()).toBe(before);
  });

  it('droits : chacun ne relit que ses propres mesures (ni l’élève, ni un autre coach)', async () => {
    await recordCoachTime(meta(USERS.hugo, WORKSPACE_B), { gesture: 'program', method: 'ai', seconds: 900 });
    const hugoInA = await readCoachTime(USERS.hugo, WORKSPACE_A, TIME_ZONE);
    expect(hugoInA.month.count).toBe(0);
    const camille = await readCoachTime(USERS.camille, WORKSPACE_A, TIME_ZONE);
    expect(camille.month.count).toBe(0);
    expect((await readCoachTime(USERS.marine, WORKSPACE_A, TIME_ZONE)).month.gestures.find((g) => g.gesture === 'program')!.count).toBe(0);
    expect((await readCoachTime(USERS.hugo, WORKSPACE_B, TIME_ZONE)).month.count).toBe(1);
  });

  it('refuse une façon étrangère au geste, une durée hors bornes, un champ inconnu', async () => {
    const before = await count();
    for (const body of [
      { gesture: 'review', method: 'template', seconds: 60 },
      { gesture: 'program', method: 'hand', seconds: 60 },
      { gesture: 'session', method: 'hand', seconds: 0 },
      { gesture: 'session', method: 'hand', seconds: 10_801 },
      { gesture: 'session', method: 'hand', seconds: 12.5 },
      { gesture: 'session', method: 'hand', seconds: 60, athleteId: randomUUID() },
      { gesture: 'publish', method: 'hand', seconds: 60 },
    ]) expect(await code(recordCoachTime(meta(USERS.marine), body)), JSON.stringify(body)).toBe('INVALID_FIELDS');
    expect(await code(setCoachTimeReference(meta(USERS.marine), { gesture: 'review', minutes: 0 }))).toBe('INVALID_FIELDS');
    expect(await code(setCoachTimeReference(meta(USERS.marine), { gesture: 'review', minutes: 601 }))).toBe('INVALID_FIELDS');
    expect(await count()).toBe(before);
  });

  it('un double envoi (même clé) ne compte qu’une fois', async () => {
    const before = await count();
    const m = meta(USERS.marine);
    await recordCoachTime(m, { gesture: 'review', method: 'ai', seconds: 30 });
    await recordCoachTime(m, { gesture: 'review', method: 'ai', seconds: 30 });
    expect(await count()).toBe(before + 1);
  });

  it('aucune identité d’élève dans la table, et les mesures du coach partent dans l’export de ses données', async () => {
    const cols = await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'coach_time_samples'`);
    expect(cols.rows.map((c) => c.column_name).sort()).toEqual(['coach_id', 'created_at', 'gesture', 'id', 'method', 'seconds', 'workspace_id']);
    const data = await exportMyData(USERS.marine, WORKSPACE_A) as Record<string, unknown[]>;
    expect(JSON.stringify(data)).toContain('coach_time_samples');
  });

  it('fondateur : médianes par geste et par façon, sans coach ni espace nommés', async () => {
    await setCoachTimeReference(meta(USERS.hugo, WORKSPACE_B), { gesture: 'program', minutes: 120 });
    const f = await founderCoachTime(USERS.marine);
    const program = f.rows.find((r) => r.gesture === 'program' && r.method === 'ai')!;
    expect(program).toEqual({ gesture: 'program', method: 'ai', coaches: 1, samples: 1, medianSeconds: 900 });
    expect(f.refs).toContainEqual({ gesture: 'program', coaches: 1, medianMinutes: 120 });
    expect(JSON.stringify(f)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
