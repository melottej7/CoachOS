import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { commandAs, openDatabase, readAs, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A } from './db/fixtures';
import { AppError } from './errors';
import { AthleteRefs, invokeTool, openScope, READ_TOOLS } from './ai/tools';
import { readAthleteBackground, saveBackgroundByCoach, saveMyBackground, type AthleteBackground } from './commands/athlete-background';
import { readAthleteProfile, saveAthleteProfile } from './commands/athlete-profile';
import { exportMyData } from './commands/privacy';

// Décision 2026-12-30-bilan-approfondi : « Pour aller plus loin », élève et coach affecté seulement, sans donnée de santé.

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
const coachMeta = (actorId: string, athleteId: string = ATHLETES.camille) => ({ ...meta(actorId), athleteId });
const profile = { sport: 'running', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', availableDays: [2, 4, 7], goalKind: 'dated', goalDistance: 'marathon', nextEventDate: '2027-04-18' };
const item = (r: { body: unknown }) => (r.body as { item: AthleteBackground }).item;
const read = (who: string) => readAthleteBackground(who, WORKSPACE_A, ATHLETES.camille);
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}

beforeAll(async () => { setDb(await openDatabase()); });

describe('bilan approfondi', () => {
  it('l’essentiel vient d’abord', async () => {
    expect(await codeOf(saveMyBackground(meta(USERS.noah), { answers: { confidence: 3 } }))).toBe('INVALID_FIELDS');
  });

  it('l’élève répond écran par écran : les réponses s’ajoutent, l’essentiel reste confirmé tel quel', async () => {
    await saveAthleteProfile(meta(USERS.camille), profile);
    const revision = (await readAthleteProfile(USERS.camille, WORKSPACE_A, ATHLETES.camille))!.revision;
    await saveMyBackground(meta(USERS.camille), { answers: { raced: true, races: [{ event: 'half', year: 2024, seconds: 6600 }] } });
    const r = item(await saveMyBackground(meta(USERS.camille), { answers: { confidence: 2, goalWhy: '  Pour ma sœur ' } }));
    expect(r.answers).toEqual({ raced: true, races: [{ event: 'half', year: 2024, seconds: 6600, name: null, km: null, climbM: null }], confidence: 2, goalWhy: 'Pour ma sœur' });
    expect(r).toMatchObject({ completedAt: null, sources: { races: 'athlete', confidence: 'athlete' } });
    expect((await readAthleteProfile(USERS.camille, WORKSPACE_A, ATHLETES.camille))!.revision).toBe(revision);
  });

  it('deux écrans enregistrés presque ensemble : aucun n’efface l’autre ; une reprise ne double rien', async () => {
    const same = meta(USERS.camille);
    await Promise.all([saveMyBackground(meta(USERS.camille), { answers: { peakHours: '4to6' } }), saveMyBackground(meta(USERS.camille), { answers: { hills: 'flat' } }), saveMyBackground(same, { answers: { sessionsWanted: 4 } })]);
    const before = (await read(USERS.camille))!;
    expect(before.answers).toMatchObject({ peakHours: '4to6', hills: 'flat', sessionsWanted: 4, confidence: 2 });
    await saveMyBackground(same, { answers: { sessionsWanted: 4 } });
    expect((await read(USERS.camille))!.revision).toBe(before.revision);
  });

  it('envoi : daté, et le coach affecté est prévenu ; pas avant', async () => {
    const count = async () => Number((await commandAs(USERS.marine, (tx) => tx.query<{ n: string }>(
      `select coalesce(sum(item_count), 0) as n from public.notifications where user_id = auth.uid() and kind = 'bilan_submitted' and athlete_id = $1`, [ATHLETES.camille]))).rows[0]!.n);
    const n = await count();
    await saveMyBackground(meta(USERS.camille), { answers: { ageBand: '50to59' } });
    expect(await count()).toBe(n);
    expect(item(await saveMyBackground(meta(USERS.camille), { answers: {}, done: true })).completedAt).not.toBeNull();
    expect(await count()).toBe(n + 1);
    await saveMyBackground(meta(USERS.camille), { answers: {}, done: true }); // rien de neuf : pas de deuxième alerte
    expect(await count()).toBe(n + 1);
    await saveMyBackground(meta(USERS.camille), { answers: { weeklyKm: 30 } });
    await saveMyBackground(meta(USERS.camille), { answers: {}, done: true });
    expect(await count()).toBe(n + 2);
  });

  it('entretien : le coach affecté complète, ses réponses sont marquées', async () => {
    const r = item(await saveBackgroundByCoach(coachMeta(USERS.marine), { answers: { confidence: 4, coaching: 'club' } }));
    expect(r.sources).toMatchObject({ confidence: 'interview', coaching: 'interview', peakHours: 'athlete' });
    expect((await read(USERS.marine))!.answers.confidence).toBe(4);
  });

  it('droits : ni un autre élève, ni un coach d’un autre espace, en lecture comme en écriture ; pas d’écriture directe en base', async () => {
    for (const who of [USERS.noah, USERS.lea, USERS.hugo]) {
      expect(await read(who)).toBeNull();
      expect((await readAs(who, (tx) => tx.query('select 1 from public.athlete_backgrounds where athlete_id = $1', [ATHLETES.camille]))).rows).toHaveLength(0);
    }
    expect(await codeOf(saveMyBackground(meta(USERS.lea), { answers: { confidence: 1 } }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveMyBackground(meta(USERS.marine), { answers: { confidence: 1 } }))).toBe('RESOURCE_NOT_VISIBLE');
    for (const who of [USERS.camille, USERS.noah, USERS.hugo]) expect(await codeOf(saveBackgroundByCoach(coachMeta(who), { answers: { confidence: 1 } }))).not.toBe('OK');
    await expect(readAs(USERS.camille, (tx) => tx.query(`update public.athlete_backgrounds set answers = '{}'::jsonb`))).rejects.toThrow();
  });

  it('champ de santé ou inconnu refusé', async () => {
    for (const answers of [{ injuries: 'genou' }, { restingHr: 50 }, { goalWhy: 'x'.repeat(501) }]) expect(await codeOf(saveMyBackground(meta(USERS.camille), { answers }))).toBe('INVALID_FIELDS');
  });

  it('IA : choix et chiffres lus par le coach affecté, jamais les phrases', async () => {
    const refs = new AthleteRefs();
    const scope = await openScope(USERS.marine, WORKSPACE_A, refs);
    const tool = READ_TOOLS.find((t) => t.name === 'lireEleve')!;
    const out = await invokeTool(scope, tool, { eleve: refs.ref(ATHLETES.camille) }, []);
    expect(JSON.parse(out).parcours).toMatchObject({ trancheAge: '50 à 59 ans', seancesSouhaitees: 4, confianceSur5: 4, cotes: 'Aucune, c’est plat' });
    expect(out).not.toContain('sœur');
  });

  it('objectif changé : les réponses qui en parlaient sont redemandées, les autres restent', async () => {
    await saveAthleteProfile(meta(USERS.camille), { ...profile, goalDistance: '10k' });
    const b = (await read(USERS.camille))!.answers;
    expect(b).toMatchObject({ peakHours: '4to6', ageBand: '50to59' });
    expect(b.confidence).toBeUndefined();
    expect(b.goalWhy).toBeUndefined();
    const r = item(await saveMyBackground(meta(USERS.camille), { answers: { confidence: 5 } }));
    expect(r.answers).toMatchObject({ confidence: 5, peakHours: '4to6' });
    expect(r.answers.goalWhy).toBeUndefined();
  });

  it('« Mes données » contient ces réponses', async () => {
    const out = (await exportMyData(USERS.camille, WORKSPACE_A)) as { athlete: Record<string, unknown[]> };
    expect(out.athlete.athlete_backgrounds).toHaveLength(1);
  });
});
