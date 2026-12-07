import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A } from './db/fixtures';
import { AppError } from './errors';
import { readAthleteReferenceDetails, readAthleteReferences, saveAthleteReferences } from './commands/athlete-references';

// CE-B-03, D-029 : repères (VMA) fixés par le coach affecté, lus par l’athlète.

const meta = (actorId: string, athleteId: string = ATHLETES.camille) => ({
  actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId,
});
async function codeOf(p: Promise<unknown>) {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
}

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('repères d’entraînement', () => {
  it('le coach affecté fixe la VMA (arrondie au dixième), puis l’efface', async () => {
    const r = await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15.26 });
    expect(r.body).toMatchObject({ item: { vmaKmh: 15.3, revision: 1 } });
    expect(await readAthleteReferences(USERS.camille, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: 15.3 });
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: null });
    expect(await readAthleteReferences(USERS.marine, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: null });
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16 });
  });

  it('lecture : ni un autre athlète, ni un coach d’un autre espace', async () => {
    expect(await readAthleteReferences(USERS.noah, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: null });
    expect(await readAthleteReferences(USERS.hugo, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: null });
  });

  it('écriture : refusée à l’athlète, au coach d’un autre espace ; valeurs hors bornes refusées', async () => {
    expect(await codeOf(saveAthleteReferences(meta(USERS.camille), { vmaKmh: 20 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveAthleteReferences(meta(USERS.hugo), { vmaKmh: 20 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 45 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15, fcMax: 190 }))).toBe('INVALID_FIELDS');
    expect(await readAthleteReferences(USERS.camille, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: 16, ftpW: null, cssSecPer100: null });
  });

  it('FTP et CSS (D-055) : fixées par le coach, conservées si absentes, lues par l’élève ; bornes ; pas de FC', async () => {
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16, ftpW: 230, cssSecPer100: 105 });
    expect(await readAthleteReferences(USERS.camille, WORKSPACE_A, ATHLETES.camille)).toEqual({ vmaKmh: 16, ftpW: 230, cssSecPer100: 105 });
    // Champs absents : inchangés ; null : effacé.
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16.5 });
    expect(await readAthleteReferences(USERS.marine, WORKSPACE_A, ATHLETES.camille)).toEqual({ vmaKmh: 16.5, ftpW: 230, cssSecPer100: 105 });
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16.5, cssSecPer100: null });
    expect(await readAthleteReferences(USERS.camille, WORKSPACE_A, ATHLETES.camille)).toEqual({ vmaKmh: 16.5, ftpW: 230, cssSecPer100: null });
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16, ftpW: 900 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16, cssSecPer100: 20 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveAthleteReferences(meta(USERS.camille), { vmaKmh: 16, ftpW: 300 }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(saveAthleteReferences(meta(USERS.hugo), { vmaKmh: 16, ftpW: 300 }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('D-263 : chaque repère garde son origine et la date de sa mesure ; seuls ceux qui changent sont redatés', async () => {
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15, ftpW: 220, cssSecPer100: 110, origin: 'bilan', measuredOn: '2026-11-02' });
    expect(await readAthleteReferenceDetails(USERS.camille, WORKSPACE_A, ATHLETES.camille)).toMatchObject({
      vmaKmh: 15, ftpW: 220, cssSecPer100: 110,
      vma: { source: 'bilan', on: '2026-11-02' }, ftp: { source: 'bilan', on: '2026-11-02' }, css: { source: 'bilan', on: '2026-11-02' },
    });
    // Un test validé : la VMA change et prend la date de la séance ; FTP et CSS gardent leur origine.
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15.8, ftpW: 220, origin: 'test', measuredOn: '2026-12-01' });
    const d = await readAthleteReferenceDetails(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(d).toMatchObject({ vmaKmh: 15.8, vma: { source: 'test', on: '2026-12-01' }, ftp: { source: 'bilan', on: '2026-11-02' }, css: { source: 'bilan' } });
    // Sans origine : fixée par le coach, aujourd’hui ; effacée : plus d’origine.
    await saveAthleteReferences(meta(USERS.marine), { vmaKmh: 15.8, ftpW: 230, cssSecPer100: null });
    const e = await readAthleteReferenceDetails(USERS.camille, WORKSPACE_A, ATHLETES.camille);
    expect(e.ftp.source).toBe('coach');
    expect(e.ftp.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(e.css).toEqual({ source: null, on: null });
    expect(e.vma).toEqual({ source: 'test', on: '2026-12-01', basis: null }); // D-270 : sans justification
    // Ni un autre élève, ni un coach d’un autre espace ; origine inconnue refusée ; l’élève ne valide pas lui-même.
    expect(await readAthleteReferenceDetails(USERS.noah, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: null, vma: { source: null } });
    expect(await readAthleteReferenceDetails(USERS.hugo, WORKSPACE_A, ATHLETES.camille)).toMatchObject({ vmaKmh: null });
    expect(await codeOf(saveAthleteReferences(meta(USERS.marine), { vmaKmh: 16, origin: 'montre' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(saveAthleteReferences(meta(USERS.camille), { vmaKmh: 19, origin: 'test' }))).toBe('RESOURCE_NOT_VISIBLE');
  });
});
