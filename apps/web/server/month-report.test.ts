import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { addDays, addMonths, defaultReportMonth, monthStart, reportBounds, todayIn } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { AppError } from './errors';
import { proposeMonthReport, type MonthReportView } from './commands/month-report';
import { createWorkout, publishWorkouts } from './commands/workouts';

// Décision 2026-12-08-bilan-du-mois : bilan du mois rédigé par l’IA, coach affecté seulement, faits sans nom, rien d’envoyé.

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
const route = '/workspaces/{wid}/athletes/{aid}/month-report';

const meta = (actorId: string, wid = WORKSPACE_A) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: wid });
const ask = (actorId: string, aid: string, body: unknown, wid = WORKSPACE_A) => proposeMonthReport({ ...meta(actorId, wid), athleteId: aid }, body);
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const today = todayIn(TIME_ZONE);
const day = addDays(today, -2);
const month = day.slice(0, 7);

beforeAll(async () => {
  setDb(await openDatabase());
  // Une séance de Noah publiée avant-hier : au moins une séance passée dans le mois lu.
  const m = { actorId: USERS.marine, workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah, idempotencyKey: randomUUID(), requestId: randomUUID() };
  const w = await createWorkout(m as never, { data: { localDate: day, timeZone: TIME_ZONE, sport: 'cycling', title: 'Sortie du bilan', durationSeconds: 3600, instructions: null, intervals: [] } });
  const sid = ((w.body as { id?: string; item?: { id: string } }).item?.id ?? (w.body as { id: string }).id);
  await publishWorkouts({ ...m, idempotencyKey: randomUUID() } as never, { changes: [{ id: sid, revision: 1 }] });
});

describe('bilan du mois', () => {
  it('mois par défaut et bornes', () => {
    expect(defaultReportMonth('2026-12-08' as never)).toBe('2026-11-01');
    expect(defaultReportMonth('2026-12-11' as never)).toBe('2026-12-01');
    expect(reportBounds('2026-11-01' as never, '2026-12-08' as never)).toEqual({ from: '2026-11-01', to: '2026-11-30', partial: false });
    expect(reportBounds('2026-12-01' as never, '2026-12-08' as never)).toEqual({ from: '2026-12-01', to: '2026-12-08', partial: true });
  });

  it('le coach reçoit un brouillon conforme au contrat ; le journal ne garde aucun nom', async () => {
    const r = await ask(USERS.marine, ATHLETES.noah, { month });
    expect(r.status).toBe(200);
    const v = r.body as MonthReportView;
    expect(ajv.getSchema(`openapi#/${ptr('paths', route, 'post', 'responses', '200', 'content', 'application/json', 'schema')}`)!(v)).toBe(true);
    expect(v).toMatchObject({ source: 'simulation', status: 'ready', month });
    expect(v.message).toMatch(/séances? sur \d+ prévues?/);
    const row = (await commandAs(USERS.marine, (tx) => tx.query<{ output: { kind: string; facts: Record<string, unknown> }; athlete_id: string; module: string; state: string }>(
      'select output, athlete_id, module, state from public.ai_suggestions where id = $1', [v.suggestionId]))).rows[0]!;
    expect(row).toMatchObject({ athlete_id: ATHLETES.noah, module: 'summary', state: 'ready' });
    expect(row.output.kind).toBe('month-report');
    const text = JSON.stringify(row.output);
    for (const n of ['Noah', 'Laurent', 'Sortie du bilan']) expect(text).not.toContain(n);
    // Rien n’est envoyé : aucun message nouveau dans la conversation.
    const sent = (await commandAs(USERS.marine, (tx) => tx.query<{ n: number }>(
      `select count(*)::int as n from public.messages where workspace_id = $1 and created_at > now() - interval '1 minute'`, [WORKSPACE_A]))).rows[0]!.n;
    expect(sent).toBe(0);
  });

  it('un mois sans séance passée : aucun appel, rien à raconter', async () => {
    const empty = addMonths(monthStart(today), -24).slice(0, 7);
    const v = (await ask(USERS.marine, ATHLETES.noah, { month: empty })).body as MonthReportView;
    expect(v).toMatchObject({ status: 'abstain', message: '' });
    expect(v.note).toMatch(/Aucune séance passée/);
  });

  it('ni l’élève, ni un coach d’un autre espace, ni un mois à venir, ni un corps inattendu', async () => {
    expect(await codeOf(ask(USERS.noah, ATHLETES.noah, { month }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(ask(USERS.hugo, ATHLETES.noah, { month }, WORKSPACE_B))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(ask(USERS.marine, ATHLETES.noah, { month: addMonths(monthStart(today), 2).slice(0, 7) }))).toBe('INVALID_FIELDS');
    expect(await codeOf(ask(USERS.marine, ATHLETES.noah, { month, extra: 1 }))).toBe('INVALID_FIELDS');
  });
});
