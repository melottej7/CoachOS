import { randomUUID } from 'node:crypto';
import { addDays, checkinWeekFor, todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { athleteCheckins, myCheckinState, saveMyCheckin, setAthleteCheckin } from './commands/checkins';
import { openConversation, sendMessage } from './commands/messages';
import { eraseAthleteData, exportMyData } from './commands/privacy';
import { home } from './repo/portfolio';

// Décision 2026-12-08-point-de-la-semaine · quatre réponses fermées, écrites par l’élève seul quand son coach l’a activé,
// lues par lui et son coach affecté ; baisse signalée au coach ; dans l’export, effacées avec le dossier.

const TZ = 'Europe/Brussels';
const meta = (actorId: string, workspaceId: string = WORKSPACE_A, key: string = randomUUID()) => ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
// Le dernier jour, aujourd’hui compris, où le point de la semaine en cours était demandé (vendredi à dimanche).
const DAY = 86_400_000;
const open = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - i * DAY)).find((n) => checkinWeekFor(todayIn(TZ, n)) === weekStart(todayIn(TZ, n)))!;
const week = weekStart(todayIn(TZ, open));
const ago = (weeks: number) => ({ now: new Date(open.getTime() - weeks * 7 * DAY), weekStart: addDays(week, -7 * weeks) });
const answers = (energy: number, drive: number, load: number, time: number) => ({ energy, drive, load, time });
const noah = (weeks: number, a: ReturnType<typeof answers>, extra: Record<string, unknown> = {}) =>
  saveMyCheckin(meta(USERS.noah), { weekStart: ago(weeks).weekStart, ...a, ...extra }, ago(weeks).now);

beforeAll(async () => { setDb(await openDatabase()); });

describe('point de la semaine', () => {
  it('éteint par défaut : l’élève ne peut rien envoyer tant que son coach ne l’a pas activé', async () => {
    expect((await myCheckinState(USERS.noah, WORKSPACE_A, ATHLETES.noah, todayIn(TZ, open))).enabled).toBe(false);
    expect(await codeOf(noah(0, answers(4, 4, 4, 4)))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('seul le coach affecté l’active ; ni l’élève, ni un coach d’un autre espace', async () => {
    const set = (who: string, wid: string = WORKSPACE_A, body: unknown = { enabled: true }) => setAthleteCheckin({ ...meta(who, wid), athleteId: ATHLETES.noah }, body);
    expect(await codeOf(set(USERS.noah))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(set(USERS.hugo))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(set(USERS.hugo, WORKSPACE_B))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(set(USERS.marine, WORKSPACE_A, { enabled: 'oui' }))).toBe('INVALID_FIELDS');
    expect((await set(USERS.marine)).body).toEqual({ enabled: true });
    expect(await athleteCheckins(USERS.marine, WORKSPACE_A, ATHLETES.noah)).toEqual({ enabled: true, list: [] });
    expect(await athleteCheckins(USERS.hugo, WORKSPACE_A, ATHLETES.noah)).toBeNull();
    expect(await athleteCheckins(USERS.camille, WORKSPACE_A, ATHLETES.noah)).toBeNull();
  });

  it('l’élève envoie, puis corrige : un seul point par semaine ; un double envoi ne fait qu’un', async () => {
    const key = randomUUID();
    const body = { weekStart: ago(2).weekStart, ...answers(4, 4, 4, 4) };
    const a = await saveMyCheckin(meta(USERS.noah, WORKSPACE_A, key), body, ago(2).now);
    expect((await saveMyCheckin(meta(USERS.noah, WORKSPACE_A, key), body, ago(2).now)).body).toEqual(a.body);
    await noah(2, answers(4, 5, 4, 4));
    await noah(1, answers(4, 4, 4, 4));
    const seen = await athleteCheckins(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    expect(seen!.list).toEqual([{ weekStart: ago(1).weekStart, ...answers(4, 4, 4, 4) }, { weekStart: ago(2).weekStart, ...answers(4, 5, 4, 4) }]);
    const state = await myCheckinState(USERS.noah, WORKSPACE_A, ATHLETES.noah, todayIn(TZ, open));
    expect(state).toMatchObject({ enabled: true, dueWeek: week, answered: null });
  });

  it('seul l’élève lui-même écrit ; réponses de 1 à 5, la semaine demandée seulement, ni santé ni texte', async () => {
    const body = { weekStart: week, ...answers(3, 3, 3, 3) };
    expect(await codeOf(saveMyCheckin(meta(USERS.marine), body, open))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveMyCheckin(meta(USERS.camille), body, open))).toBe('RESOURCE_NOT_VISIBLE'); // pas activé pour elle
    expect(await codeOf(saveMyCheckin(meta(USERS.lea, WORKSPACE_A), body, open))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(noah(0, answers(6, 3, 3, 3)))).toBe('INVALID_FIELDS');
    expect(await codeOf(noah(0, answers(3, 3, 3, 3), { sommeil: 2 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(noah(0, answers(3, 3, 3, 3), { comment: 'mal au genou' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveMyCheckin(meta(USERS.noah), { weekStart: addDays(week, -21), ...answers(3, 3, 3, 3) }, open))).toBe('INVALID_FIELDS');
  });

  it('un point en baisse prévient le coach ; un message du coach clôt le suivi', async () => {
    const tasks = async () => (await home(USERS.marine, WORKSPACE_A, TZ, weekStart(todayIn(TZ)))).tasks.filter((x) => x.rule === 'checkin_drop' && x.athlete?.id === ATHLETES.noah);
    expect(await tasks()).toHaveLength(0);
    await noah(0, answers(2, 4, 4, 4));
    const t = await tasks();
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ title: 'Faire le point avec l’élève' });
    expect(t[0]!.reason).toBe('Point de la semaine en baisse · Énergie 2 sur 5, contre 4');
    expect(t[0]!.link).toContain(`/athletes/${ATHLETES.noah}?onglet=progression#point-semaine`);
    const cid = (await openConversation({ ...meta(USERS.marine), athleteId: ATHLETES.noah } as never)).body as { id: string };
    await sendMessage({ ...meta(USERS.marine), conversationId: cid.id } as never, { body: 'Semaine chargée ? On en parle.' });
    expect(await tasks()).toHaveLength(0);
  });

  it('dans l’export de l’élève, sans autre colonne ; effacé avec son dossier', async () => {
    const exp = await exportMyData(USERS.noah, WORKSPACE_A) as { athlete: Record<string, unknown[]> };
    expect(exp.athlete.athlete_checkins).toHaveLength(3);
    expect(Object.keys(exp.athlete.athlete_checkins![0] as object).sort()).toEqual(['athlete_id', 'created_at', 'drive', 'energy', 'load', 'time_available', 'updated_at', 'week_start', 'workspace_id']);
    await eraseAthleteData({ actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah }, async () => undefined);
    const left = await commandAs(USERS.marine, (tx) => tx.query('select 1 from public.athlete_checkins where athlete_id = $1', [ATHLETES.noah]));
    expect(left.rows).toHaveLength(0);
  });
});
