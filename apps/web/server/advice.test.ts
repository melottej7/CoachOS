import { randomUUID } from 'node:crypto';
import { ADVICE_CATALOG, ADVICE_THEMES, adviceInputSchema, adviceIsNew } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { athleteAdvice, createAdvice, deleteAdvice, extractAdviceFromDocument, myAdvice, publishAdvice, updateAdvice } from './commands/advice';
import { createTeam, setTeamMember } from './commands/portfolio';

// Décision 2026-12-08-conseils · fiches écrites par le coach auteur seul, visibles des élèves visés une fois publiées.

const meta = (actorId: string, workspaceId: string = WORKSPACE_A, key: string = randomUUID()) => ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const fiche = (extra: Record<string, unknown> = {}) => ({ theme: 'nutrition', title: 'Boire au quotidien', body: '• Une gourde à portée de main.', ...extra });
const idOf = (r: { body: unknown }) => (r.body as { advice: { id: string } }).advice.id;
const titles = async (user: string) => (await athleteAdvice(user, WORKSPACE_A)).map((c) => c.title);

beforeAll(async () => { setDb(await openDatabase()); });

describe('fiches CoachOS', () => {
  it('clés uniques, thèmes connus, textes dans les bornes de la table', () => {
    expect(new Set(ADVICE_CATALOG.map((c) => c.key)).size).toBe(ADVICE_CATALOG.length);
    expect(ADVICE_CATALOG.length).toBeGreaterThanOrEqual(35);
    for (const c of ADVICE_CATALOG) {
      expect(ADVICE_THEMES).toContain(c.theme);
      expect(adviceInputSchema.safeParse({ theme: c.theme, title: c.title, body: c.body, catalogKey: c.key }).success).toBe(true);
    }
    expect(ADVICE_CATALOG.some((c) => c.key === 'eff-avant-course')).toBe(true);
  });

  it('« Nouveau » pendant 7 jours après la publication', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(adviceIsNew('2026-12-08T12:00:00Z', now)).toBe(true);
    expect(adviceIsNew('2026-12-01T12:00:00Z', now)).toBe(false);
    expect(adviceIsNew(null, now)).toBe(false);
  });
});

describe('fiches du coach', () => {
  it('brouillon invisible des élèves ; publiée à tous, visible de ses élèves seulement', async () => {
    const id = idOf(await createAdvice(meta(USERS.marine), fiche({ title: 'Pour tous' })));
    expect(await titles(USERS.camille)).not.toContain('Pour tous');
    await publishAdvice({ ...meta(USERS.marine), adviceId: id }, { published: true });
    expect(await titles(USERS.camille)).toContain('Pour tous');
    expect(await titles(USERS.noah)).toContain('Pour tous');
    expect((await athleteAdvice(USERS.lea, WORKSPACE_B)).map((c) => c.title)).not.toContain('Pour tous');
    expect((await athleteAdvice(USERS.hugo, WORKSPACE_A)).map((c) => c.title)).not.toContain('Pour tous');
    expect((await myAdvice(USERS.marine, WORKSPACE_A)).find((c) => c.id === id)?.publishedAt).toBeTruthy();
    await publishAdvice({ ...meta(USERS.marine), adviceId: id }, { published: false });
    expect(await titles(USERS.camille)).not.toContain('Pour tous');
  });

  it('à un élève ou à un groupe : seuls les visés la voient', async () => {
    const one = idOf(await createAdvice(meta(USERS.marine), fiche({ title: 'Pour Noah', audience: 'athlete', athleteId: ATHLETES.noah })));
    await publishAdvice({ ...meta(USERS.marine), adviceId: one }, { published: true });
    expect(await titles(USERS.noah)).toContain('Pour Noah');
    expect(await titles(USERS.camille)).not.toContain('Pour Noah');
    const team = (await createTeam(meta(USERS.marine), { name: 'Conseils · groupe' })).body as { id: string };
    await setTeamMember({ ...meta(USERS.marine), teamId: team.id, athleteId: ATHLETES.camille }, true);
    const grp = idOf(await createAdvice(meta(USERS.marine), fiche({ title: 'Pour le groupe', audience: 'team', teamId: team.id })));
    await publishAdvice({ ...meta(USERS.marine), adviceId: grp }, { published: true });
    expect(await titles(USERS.camille)).toContain('Pour le groupe');
    expect(await titles(USERS.noah)).not.toContain('Pour le groupe');
  });

  it('droits : ni élève, ni coach d’un autre espace ; destinataire de l’espace seulement', async () => {
    expect(await codeOf(createAdvice(meta(USERS.camille), fiche()))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createAdvice(meta(USERS.hugo), fiche()))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createAdvice(meta(USERS.marine), fiche({ audience: 'athlete', athleteId: ATHLETES.lea })))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createAdvice(meta(USERS.marine), fiche({ audience: 'team' })))).toBe('INVALID_FIELDS');
    expect(await codeOf(createAdvice(meta(USERS.marine), fiche({ catalogKey: 'inconnue' })))).toBe('INVALID_FIELDS');
    const id = idOf(await createAdvice(meta(USERS.marine), fiche({ title: 'À moi' })));
    expect(await codeOf(updateAdvice({ ...meta(USERS.hugo, WORKSPACE_B), adviceId: id }, fiche()))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(publishAdvice({ ...meta(USERS.camille), adviceId: id }, { published: true }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(deleteAdvice({ ...meta(USERS.noah), adviceId: id }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('copie d’une fiche CoachOS, correction, suppression ; un double envoi ne crée qu’une fiche', async () => {
    const src = ADVICE_CATALOG.find((c) => c.key === 'eff-avant-course')!;
    const key = randomUUID();
    const body = { theme: src.theme, title: src.title, body: src.body, catalogKey: src.key };
    const a = await createAdvice(meta(USERS.marine, WORKSPACE_A, key), body);
    expect((await createAdvice(meta(USERS.marine, WORKSPACE_A, key), body)).body).toEqual(a.body);
    expect((a.body as { advice: { source: string } }).advice.source).toBe('coachos');
    const id = idOf(a);
    const up = await updateAdvice({ ...meta(USERS.marine), adviceId: id }, { ...body, title: 'Avant le semi de Bruxelles' });
    expect((up.body as { advice: { title: string } }).advice.title).toBe('Avant le semi de Bruxelles');
    await deleteAdvice({ ...meta(USERS.marine), adviceId: id });
    expect((await myAdvice(USERS.marine, WORKSPACE_A)).some((c) => c.id === id)).toBe(false);
  });
});

describe('PDF → fiches', () => {
  it('IA simulée : des fiches proposées, rien n’est enregistré ; fichier inconnu refusé ; coach seulement', async () => {
    const before = (await myAdvice(USERS.marine, WORKSPACE_A)).length;
    const pdf = new TextEncoder().encode('%PDF-1.4 test');
    const r = await extractAdviceFromDocument({ actorId: USERS.marine, requestId: randomUUID(), workspaceId: WORKSPACE_A }, [pdf]);
    expect((r.body as { cards: unknown[] }).cards.length).toBeGreaterThan(0);
    expect((await myAdvice(USERS.marine, WORKSPACE_A)).length).toBe(before);
    expect(await codeOf(extractAdviceFromDocument({ actorId: USERS.marine, requestId: randomUUID(), workspaceId: WORKSPACE_A }, [new Uint8Array([1, 2, 3])]))).toBe('INVALID_FIELDS');
    expect(await codeOf(extractAdviceFromDocument({ actorId: USERS.camille, requestId: randomUUID(), workspaceId: WORKSPACE_A }, [pdf]))).toBe('RESOURCE_NOT_VISIBLE');
  });
});
