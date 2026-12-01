import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { addDays, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { dayFlags, updateMyDayFlags } from './commands/day-flags';
import { eraseAthleteData, exportMyData } from './commands/privacy';

// D-213 · Jours « Pas de grosse séance » : écrits par l’élève elle-même, dates seules, lus par elle et son coach affecté.

const meta = (actorId: string, workspaceId: string = WORKSPACE_A, key: string = randomUUID()) =>
  ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId, origin: 'https://coachos.exemple' });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const today = todayIn('Europe/Brussels');
const d = (n: number) => addDays(today, n);
const ZOE = '00000000-0000-4000-8000-000000000011'; // coach de l’espace A sans élève affecté (fixtures de la matrice)

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
function conform(status: number, body: unknown) {
  const validate = ajv.getSchema(`openapi#/${ptr('paths', '/workspaces/{wid}/day-flags', 'post', 'responses', String(status), 'content', 'application/json', 'schema')}`)!;
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}

beforeAll(async () => { setDb(await openDatabase()); });

describe('jours « Pas de grosse séance » (D-213)', () => {
  it('l’élève ajoute et retire ses jours ; la réponse suit le contrat et ne garde que des dates', async () => {
    const r = await updateMyDayFlags(meta(USERS.camille), { add: [d(3), d(4), d(30)] });
    expect(r.status).toBe(200);
    conform(200, r.body);
    expect((r.body as { days: string[] }).days).toEqual(expect.arrayContaining([d(3), d(4), d(30)]));
    const r2 = await updateMyDayFlags(meta(USERS.camille), { add: [d(4)], remove: [d(30)] });
    expect((r2.body as { days: string[] }).days).toEqual(expect.arrayContaining([d(3), d(4)]));
    expect((r2.body as { days: string[] }).days).not.toContain(d(30));
  });

  it('lus par l’élève et son coach affecté, par personne d’autre', async () => {
    await updateMyDayFlags(meta(USERS.camille), { add: [d(5)] });
    const read = (who: string, ws = WORKSPACE_A) => dayFlags(who, ws, ATHLETES.camille, d(0), d(40));
    expect(await read(USERS.camille)).toContain(d(5));
    expect(await read(USERS.marine)).toContain(d(5));
    expect(await read(USERS.noah)).toEqual([]);
    expect(await read(ZOE)).toEqual([]);
    expect(await read(USERS.hugo)).toEqual([]);
    expect(await read(USERS.lea, WORKSPACE_B)).toEqual([]);
  });

  it('seule l’élève elle-même écrit : ni son coach, ni un autre espace', async () => {
    expect(await codeOf(updateMyDayFlags(meta(USERS.marine), { add: [d(2)] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(updateMyDayFlags(meta(USERS.lea, WORKSPACE_A), { add: [d(2)] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(updateMyDayFlags(meta(USERS.hugo, WORKSPACE_B), { add: [d(2)] }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('des dates seulement, entre hier et quatre mois ; jamais de raison', async () => {
    expect(await codeOf(updateMyDayFlags(meta(USERS.noah), { add: [d(-2)] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(updateMyDayFlags(meta(USERS.noah), { add: [d(121)] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(updateMyDayFlags(meta(USERS.noah), { add: [d(2)], reason: 'règles' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(updateMyDayFlags(meta(USERS.noah), { add: ['jeudi'] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(updateMyDayFlags(meta(USERS.noah), { add: [d(-1), d(120)] }))).toBe('OK');
  });

  it('un double envoi ne fait qu’un ; les jours passés depuis plus de 30 jours s’effacent', async () => {
    const key = randomUUID();
    const a = await updateMyDayFlags(meta(USERS.noah, WORKSPACE_A, key), { add: [d(10)] });
    const b = await updateMyDayFlags(meta(USERS.noah, WORKSPACE_A, key), { add: [d(10)] });
    expect(b.body).toEqual(a.body);
    // Un jour très ancien, posé par un autre chemin : le prochain envoi le retire.
    const past = new Date(Date.now() - 40 * 86_400_000);
    await updateMyDayFlags(meta(USERS.noah), { add: [d(-1)] }, new Date(Date.now() - 39 * 86_400_000));
    await updateMyDayFlags(meta(USERS.noah), { add: [] }, new Date());
    expect(await dayFlags(USERS.noah, WORKSPACE_A, ATHLETES.noah, addDays(todayIn('Europe/Brussels', past), -2), d(-31))).toEqual([]);
  });

  it('dans l’export de l’élève, effacés avec son dossier', async () => {
    await updateMyDayFlags(meta(USERS.noah), { add: [d(6)] });
    const exp = await exportMyData(USERS.noah, WORKSPACE_A) as { athlete: Record<string, unknown[]> };
    expect(exp.athlete.athlete_day_flags?.length).toBeGreaterThan(0);
    expect(Object.keys(exp.athlete.athlete_day_flags![0] as object).sort()).toEqual(['athlete_id', 'created_at', 'day', 'workspace_id']);
    await eraseAthleteData({ actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah }, async () => undefined);
    expect(await dayFlags(USERS.marine, WORKSPACE_A, ATHLETES.noah, d(-40), d(200))).toEqual([]);
  });
});
