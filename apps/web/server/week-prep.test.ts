import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { beforeAll, describe, expect, it } from 'vitest';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { createWorkout, publishWorkouts } from './commands/workouts';
import { prepCopyWeeks, prepPublishWeeks, weekPrep } from './commands/week-prep';

// Décision 2026-12-08-preparer-la-semaine : préparer la semaine de tout l’effectif, en lot, droits et contrat.

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
const schemaOf = (route: string, status: string) => ajv.getSchema(`openapi#/${ptr('paths', route, 'post', 'responses', status, 'content', 'application/json', 'schema')}`)!;

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}

// Semaine visée loin devant : vide pour tout le jeu fictif ; la semaine d’avant n’a qu’une séance de Camille, publiée.
const target = addDays(weekStart(todayIn(TIME_ZONE)), 28);

beforeAll(async () => {
  setDb(await openDatabase());
  const m = { actorId: USERS.marine, workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille, idempotencyKey: randomUUID(), requestId: randomUUID() };
  const w = await createWorkout(m as never, { data: { localDate: addDays(target, -6), timeZone: TIME_ZONE, sport: 'running', title: 'Footing de reprise', durationSeconds: 2700, instructions: null, intervals: [] } });
  const sid = ((w.body as { item?: { id: string } }).item?.id ?? (w.body as { id: string }).id);
  await publishWorkouts({ ...m, idempotencyKey: randomUUID() } as never, { changes: [{ id: sid, revision: 1 }] });
});

describe('préparer la semaine (décision 2026-12-08-preparer-la-semaine)', () => {
  it('reprend la semaine d’avant en brouillons pour les semaines vides, puis publie en un geste', async () => {
    const before = await weekPrep(USERS.marine, WORKSPACE_A, TIME_ZONE, target);
    const camille = before.find((r) => r.athleteId === ATHLETES.camille)!;
    expect(camille).toMatchObject({ sessions: 0, previous: 1, drafts: [] });
    expect(before.find((r) => r.athleteId === ATHLETES.noah)).toMatchObject({ sessions: 0, previous: 0 });
    expect(before.some((r) => r.athleteId === ATHLETES.lea)).toBe(false);

    const m = meta(USERS.marine);
    const body = { to: target, athleteIds: [ATHLETES.camille, ATHLETES.noah] };
    const r = await prepCopyWeeks(m, body);
    expect(r.status).toBe(201);
    const v = schemaOf('/workspaces/{wid}/week-prep/copy', '201');
    expect(v(r.body), JSON.stringify(v.errors)).toBe(true);
    expect(r.body).toEqual({ created: 1, athletes: 1, skipped: [{ athleteId: ATHLETES.noah, reason: 'nothing' }] });
    expect(await prepCopyWeeks(m, body)).toEqual(r);

    const mid = (await weekPrep(USERS.marine, WORKSPACE_A, TIME_ZONE, target)).find((x) => x.athleteId === ATHLETES.camille)!;
    expect(mid.sessions).toBe(1);
    expect(mid.drafts).toHaveLength(1);
    if (mid.state !== 'look') expect(mid.state).toBe('draft');
    // Une semaine qui n’est plus vide n’est pas reprise une seconde fois.
    expect((await prepCopyWeeks(meta(USERS.marine), body)).body).toMatchObject({ created: 0, skipped: [{ athleteId: ATHLETES.camille, reason: 'not-empty' }, { athleteId: ATHLETES.noah, reason: 'nothing' }] });

    const stale = { items: [{ athleteId: ATHLETES.camille, changes: [{ id: mid.drafts[0]!.id, revision: mid.drafts[0]!.revision + 1 }] }] };
    expect(await codeOf(prepPublishWeeks(meta(USERS.marine), stale))).toBe('CONFLICT_OR_QUOTA');
    const p = await prepPublishWeeks(meta(USERS.marine), { items: [{ athleteId: ATHLETES.camille, changes: mid.drafts }] });
    const pv = schemaOf('/workspaces/{wid}/week-prep/publish', '200');
    expect(pv(p.body), JSON.stringify(pv.errors)).toBe(true);
    expect(p.body).toEqual({ published: 1, athletes: 1 });
    const after = (await weekPrep(USERS.marine, WORKSPACE_A, TIME_ZONE, target)).find((x) => x.athleteId === ATHLETES.camille)!;
    expect(after.drafts).toHaveLength(0);
  });

  it('élève, autre espace ou élève d’un autre espace : refusé ; lot invalide refusé', async () => {
    const copy = { to: target, athleteIds: [ATHLETES.noah] };
    expect(await codeOf(prepCopyWeeks(meta(USERS.camille), copy))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepCopyWeeks(meta(USERS.hugo), copy))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepCopyWeeks(meta(USERS.marine), { to: target, athleteIds: [ATHLETES.lea] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepCopyWeeks(meta(USERS.hugo, WORKSPACE_B), { to: target, athleteIds: [ATHLETES.noah] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepCopyWeeks(meta(USERS.marine), { to: addDays(target, 1), athleteIds: [ATHLETES.noah] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(prepCopyWeeks(meta(USERS.marine), { to: target, athleteIds: [ATHLETES.noah, ATHLETES.noah] }))).toBe('INVALID_FIELDS');
    const pub = { items: [{ athleteId: ATHLETES.lea, changes: [{ id: randomUUID(), revision: 1 }] }] };
    expect(await codeOf(prepPublishWeeks(meta(USERS.marine), pub))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepPublishWeeks(meta(USERS.camille), { items: [{ athleteId: ATHLETES.camille, changes: [{ id: randomUUID(), revision: 1 }] }] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(prepPublishWeeks(meta(USERS.marine), { items: [] }))).toBe('INVALID_FIELDS');
  });
});
