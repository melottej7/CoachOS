import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openDatabase, readAs, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { repoRoot } from './db/migrate';
import { setMailer, type EmailMessage } from './email/send';
import { AppError } from './errors';
import { isFounder } from './founder';
import { cleanPage, deviceOf, founderInbox, sendProductFeedback, setProductFeedbackStatus } from './commands/product-feedback';
import { eraseAthleteData, exportMyData } from './commands/privacy';

// D-211 · « Une idée, un souci ? » : envoi par un coach ou un élève, rôle vérifié dans l’espace, lecture par le fondateur seul.

const ORIGIN = 'https://coachos.exemple';
const meta = (actorId: string, workspaceId: string = WORKSPACE_A, key: string = randomUUID()) =>
  ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId, origin: ORIGIN, device: 'phone' as const });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const mails: EmailMessage[] = [];

const spec = JSON.parse(fs.readFileSync(path.join(repoRoot(), 'contracts', 'openapi.json'), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi');
const ptr = (...parts: string[]) => parts.map((p) => encodeURIComponent(p.replace(/~/g, '~0').replace(/\//g, '~1'))).join('/');
function conform(route: string, status: number, body: unknown) {
  const validate = ajv.getSchema(`openapi#/${ptr('paths', route, 'post', 'responses', String(status), 'content', 'application/json', 'schema')}`)!;
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}

beforeAll(async () => {
  setDb(await openDatabase());
  setMailer(async (m) => void mails.push(m));
});
afterEach(() => vi.unstubAllEnvs());

describe('« Une idée, un souci ? » (D-211)', () => {
  it('le coach et l’élève envoient ; la page garde son chemin seul ; la réponse suit le contrat', async () => {
    const c = await sendProductFeedback(meta(USERS.marine), { space: 'coach', kind: 'idea', message: '  Pouvoir dupliquer une semaine entière.  ', page: '/coach/x/calendar?semaine=2#haut' });
    expect(c.status).toBe(201);
    conform('/workspaces/{wid}/product-feedback', 201, c.body);
    const a = await sendProductFeedback(meta(USERS.camille), { space: 'athlete', kind: 'problem', message: 'Le chrono s’arrête quand l’écran se verrouille.', page: '/athlete/x/workouts/y/suivre' });
    expect(a.status).toBe(201);
    const inbox = await founderInbox(USERS.marine, 'all');
    const mine = inbox.items.find((x) => x.id === (c.body as { id: string }).id)!;
    expect(mine).toMatchObject({ kind: 'idea', role: 'coach', status: 'new', message: 'Pouvoir dupliquer une semaine entière.', page: '/coach/x/calendar', device: 'phone', author: expect.any(String), workspace: expect.any(String) });
    expect(inbox.items.find((x) => x.id === (a.body as { id: string }).id)).toMatchObject({ role: 'athlete', kind: 'problem' });
  });

  it('le rôle est vérifié dans l’espace : jamais cru sur parole, jamais dans l’espace d’un autre', async () => {
    // Marine n’est pas élève de l’espace A ; Camille n’y est pas coach ; Hugo n’est pas de l’espace A.
    expect(await codeOf(sendProductFeedback(meta(USERS.marine), { space: 'athlete', kind: 'idea', message: 'Un essai.' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(sendProductFeedback(meta(USERS.camille), { space: 'coach', kind: 'idea', message: 'Un essai.' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(sendProductFeedback(meta(USERS.hugo), { space: 'coach', kind: 'idea', message: 'Un essai.' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(sendProductFeedback(meta(USERS.lea, WORKSPACE_A), { space: 'athlete', kind: 'idea', message: 'Un essai.' }))).toBe('RESOURCE_NOT_VISIBLE');
    // Champs : message trop court, type inconnu, champ en plus.
    expect(await codeOf(sendProductFeedback(meta(USERS.marine), { space: 'coach', kind: 'idea', message: ' a ' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(sendProductFeedback(meta(USERS.marine), { space: 'coach', kind: 'bug', message: 'Un essai.' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(sendProductFeedback(meta(USERS.marine), { space: 'coach', kind: 'idea', message: 'Un essai.', userId: USERS.hugo }))).toBe('INVALID_FIELDS');
  });

  it('chacun ne relit que ses propres messages ; le coach ne lit pas ceux de ses élèves', async () => {
    const own = (u: string) => readAs(u, async (tx) => (await tx.query<{ user_id: string }>('select user_id from public.product_feedback')).rows);
    const camille = await own(USERS.camille);
    expect(camille.length).toBeGreaterThan(0);
    expect(camille.every((r) => r.user_id === USERS.camille)).toBe(true);
    expect((await own(USERS.marine)).every((r) => r.user_id === USERS.marine)).toBe(true);
    expect(await own(USERS.hugo)).toEqual([]);
    // Ses messages font partie de l’export de ses données.
    const exp = await exportMyData(USERS.camille, WORKSPACE_A) as { person: Record<string, unknown[]> };
    expect(exp.person.product_feedback?.length).toBeGreaterThan(0);
  });

  it('un double clic n’envoie qu’un message, et un seul e-mail au fondateur désigné', async () => {
    vi.stubEnv('COACHOS_FOUNDER_EMAILS', 'fondateur@coachos.exemple, pas-une-adresse');
    mails.length = 0;
    const key = randomUUID();
    const body = { space: 'coach', kind: 'problem', message: 'La page Calendrier met longtemps à s’ouvrir.', page: '/coach/x/calendar' };
    const one = await sendProductFeedback(meta(USERS.marine, WORKSPACE_A, key), body);
    const two = await sendProductFeedback(meta(USERS.marine, WORKSPACE_A, key), body);
    expect(two.body).toEqual(one.body);
    await new Promise((r) => setTimeout(r, 50));
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'fondateur@coachos.exemple', subject: expect.stringMatching(/^CoachOS · Souci de .+ \(coach, .+\)$/) });
    expect(mails[0]!.text).toContain('La page Calendrier met longtemps à s’ouvrir.');
    expect(mails[0]!.text).toContain(`${ORIGIN}/fondateur`);
  });

  it('seul le fondateur change le suivi d’un message ; pour les autres, il est introuvable', async () => {
    const r = await sendProductFeedback(meta(USERS.camille), { space: 'athlete', kind: 'idea', message: 'Un mode sombre plus sombre.' });
    const id = (r.body as { id: string }).id;
    const set = (founder: boolean, status: string) => setProductFeedbackStatus({ actorId: USERS.marine, feedbackId: id, founder }, { status });
    expect(await codeOf(set(false, 'read'))).toBe('RESOURCE_NOT_VISIBLE');
    const ok = await set(true, 'done');
    expect(ok.body).toEqual({ id, status: 'done' });
    conform('/product-feedback/{fid}/status', 200, ok.body);
    expect(await codeOf(set(true, 'archivé'))).toBe('INVALID_FIELDS');
    expect((await founderInbox(USERS.marine, 'new')).items.some((x) => x.id === id)).toBe(false);
    expect(await codeOf(setProductFeedbackStatus({ actorId: USERS.marine, feedbackId: randomUUID(), founder: true }, { status: 'read' }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('le fondateur est reconnu par son adresse (ou son identifiant en démonstration), personne d’autre', () => {
    vi.stubEnv('COACHOS_FOUNDER_EMAILS', ' Fondateur@CoachOS.exemple ');
    expect(isFounder({ userId: USERS.marine, email: 'fondateur@coachos.exemple' })).toBe(true);
    expect(isFounder({ userId: USERS.marine, email: 'coach@coachos.exemple' })).toBe(false);
    expect(isFounder({ userId: USERS.marine, email: null })).toBe(false);
    expect(isFounder(null)).toBe(false);
    vi.stubEnv('COACHOS_FOUNDER_EMAILS', '');
    vi.stubEnv('COACHOS_FOUNDER_IDS', USERS.hugo);
    expect(isFounder({ userId: USERS.hugo })).toBe(true);
    expect(isFounder({ userId: USERS.marine })).toBe(false);
  });

  it('dix messages par heure et par compte', async () => {
    const send = () => sendProductFeedback(meta(USERS.noah), { space: 'athlete', kind: 'idea', message: 'Encore une idée.' });
    for (let k = 0; k < 10; k++) expect((await send()).status).toBe(201);
    expect(await codeOf(send())).toBe('RATE_LIMITED');
  });

  it('effacer le dossier d’un élève efface ses messages', async () => {
    const before = (await founderInbox(USERS.marine, 'all')).items.filter((x) => x.message === 'Encore une idée.').length;
    expect(before).toBe(10);
    await eraseAthleteData({ actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.noah }, async () => undefined);
    expect((await founderInbox(USERS.marine, 'all')).items.filter((x) => x.message === 'Encore une idée.')).toHaveLength(0);
  });

  it('chemin et appareil : rien d’autre que le chemin de l’application, trois familles d’appareils', () => {
    expect(cleanPage('/coach/a/b?x=1#y')).toBe('/coach/a/b');
    expect(cleanPage('https://ailleurs.exemple/coach')).toBe('/');
    expect(cleanPage('//ailleurs.exemple/coach')).toBe('/');
    expect(cleanPage(undefined)).toBe('/');
    expect(cleanPage('/a/<script>')).toBe('/a/script');
    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148')).toBe('phone');
    expect(deviceOf('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)')).toBe('tablet');
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131')).toBe('desktop');
    expect(deviceOf(null)).toBeNull();
  });
});
