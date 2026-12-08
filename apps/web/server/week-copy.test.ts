import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { beforeAll, describe, expect, it } from 'vitest';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { openDatabase, setDb, type Db } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { copyWeek } from './commands/library';

// Décision 2026-12-08-audit-interface · « Refaire la semaine passée » et « Copier sur la suivante » : brouillons, droits, contrat.

let db: Db;
const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
const route = '/workspaces/{wid}/athletes/{aid}/week-copy';

const meta = (actorId: string, athleteId: string = ATHLETES.camille) => ({ actorId, workspaceId: WORKSPACE_A, athleteId, idempotencyKey: randomUUID(), requestId: randomUUID() });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
async function week(aid: string, monday: string) {
  const r = await db.query<{ title: string; local_date: string; published_revision: number | null }>(
    `select r.title, to_char(r.local_date, 'YYYY-MM-DD') as local_date, w.published_revision
       from public.workouts w join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
      where w.athlete_id = $1 and r.local_date between $2::date and $3::date and not r.canceled order by r.local_date, r.title`, [aid, monday, addDays(monday, 6)]);
  return r.rows;
}

beforeAll(async () => {
  db = await openDatabase();
  setDb(db);
});

describe('copier une semaine (décision 2026-12-08-audit-interface)', () => {
  it('copie sur la semaine suivante : un brouillon par séance, aux mêmes jours, rien de publié ; même clé, même réponse', async () => {
    const monday = weekStart(todayIn(TIME_ZONE));
    const next = addDays(monday, 7);
    const source = await week(ATHLETES.camille, monday);
    expect(source.length).toBeGreaterThan(0);
    const before = await week(ATHLETES.camille, next);
    const m = meta(USERS.marine);
    const r = await copyWeek(m, { from: monday, to: next });
    expect(r.status).toBe(201);
    const validate = ajv.getSchema(`openapi#/${ptr('paths', route, 'post', 'responses', '201', 'content', 'application/json', 'schema')}`)!;
    expect(validate(r.body), JSON.stringify(validate.errors)).toBe(true);
    expect((r.body as { created: unknown[] }).created).toHaveLength(source.length);
    expect(await copyWeek(m, { from: monday, to: next })).toEqual(r);
    const after = await week(ATHLETES.camille, next);
    expect(after).toHaveLength(before.length + source.length);
    const added = after.filter((x) => !before.some((b) => b.title === x.title && b.local_date === x.local_date));
    expect(added.every((x) => x.published_revision === null)).toBe(true);
    for (const s of source) expect(after.some((x) => x.title === s.title && x.local_date === addDays(s.local_date, 7))).toBe(true);
  });

  it('refuse une semaine vide, une même semaine, un jour qui n’est pas un lundi', async () => {
    const monday = weekStart(todayIn(TIME_ZONE));
    expect(await codeOf(copyWeek(meta(USERS.marine), { from: addDays(monday, -70), to: monday }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyWeek(meta(USERS.marine), { from: monday, to: monday }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyWeek(meta(USERS.marine), { from: addDays(monday, 1), to: addDays(monday, 8) }))).toBe('INVALID_FIELDS');
  });

  it('droits : ni un élève, ni le coach d’un autre espace', async () => {
    const monday = weekStart(todayIn(TIME_ZONE));
    expect(await codeOf(copyWeek(meta(USERS.camille), { from: monday, to: addDays(monday, 14) }))).not.toBe('OK');
    expect(await codeOf(copyWeek(meta(USERS.hugo), { from: monday, to: addDays(monday, 14) }))).not.toBe('OK');
    expect(await codeOf(copyWeek(meta(USERS.marine, ATHLETES.lea), { from: monday, to: addDays(monday, 14) }))).not.toBe('OK');
  });
});
