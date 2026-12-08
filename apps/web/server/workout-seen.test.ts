import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { beforeAll, describe, expect, it } from 'vitest';
import { todayIn } from '@coachos/domain';
import { openDatabase, setDb, type Db } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { SEED_WORKOUTS } from './db/seed';
import { AppError } from './errors';
import { markWorkoutSeen } from './commands/athlete-session';
import { coachWeek } from './repo/coach';

// Décision 2026-12-08-vue-par-eleve · « Vue par l’élève » : l’élève seul la marque, version publiée seulement, jamais en arrière.

let db: Db;
const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
const meta = (actorId: string, workoutId: string) => ({ actorId, workspaceId: WORKSPACE_A, workoutId, idempotencyKey: randomUUID(), requestId: randomUUID() });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const published = async (id: string) => (await db.query<{ published_revision: number | null }>('select published_revision from public.workouts where id = $1', [id])).rows[0]!.published_revision;
const card = async (id: string) => (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, todayIn(TIME_ZONE), todayIn(TIME_ZONE))).find((w) => w.id === id);

beforeAll(async () => {
  db = await openDatabase();
  setDb(db);
});

describe('« Vue par l’élève » (décision 2026-12-08-vue-par-eleve)', () => {
  it('l’élève ouvre sa séance publiée : le coach la voit « vue » ; une autre version ne compte pas', async () => {
    const sid = SEED_WORKOUTS.camilleToday;
    const rev = (await published(sid))!;
    expect((await card(sid))!.seen).toBe(false);
    const stale = await markWorkoutSeen(meta(USERS.camille, sid), { publishedRevision: rev + 1 });
    expect(stale.body).toEqual({ seen: false });
    const r = await markWorkoutSeen(meta(USERS.camille, sid), { publishedRevision: rev });
    expect(r.status).toBe(200);
    const validate = ajv.getSchema(`openapi#/${ptr('paths', '/workspaces/{wid}/athlete-sessions/{sid}/seen', 'post', 'responses', '200', 'content', 'application/json', 'schema')}`)!;
    expect(validate(r.body), JSON.stringify(validate.errors)).toBe(true);
    expect(r.body).toEqual({ seen: true });
    expect((await card(sid))!.seen).toBe(true);
    // Rejouer ne change rien.
    expect((await markWorkoutSeen(meta(USERS.camille, sid), { publishedRevision: rev })).body).toEqual({ seen: true });
  });

  it('droits : ni le coach, ni un autre élève, ni un brouillon', async () => {
    const sid = SEED_WORKOUTS.camilleToday;
    const rev = (await published(sid))!;
    expect(await codeOf(markWorkoutSeen(meta(USERS.marine, sid), { publishedRevision: rev }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(markWorkoutSeen(meta(USERS.noah, sid), { publishedRevision: rev }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(markWorkoutSeen(meta(USERS.lea, sid), { publishedRevision: rev }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(markWorkoutSeen(meta(USERS.camille, SEED_WORKOUTS.camilleDraft), { publishedRevision: 1 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(markWorkoutSeen(meta(USERS.camille, sid), { publishedRevision: 0 }))).toBe('INVALID_FIELDS');
  });
});
