import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, readAs, setDb, type Db } from './db/client';
import { USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { setMailer } from './email/send';
import { flushNotificationEmails } from './commands/notifications';
import { LIMITS } from './rate-limit';
import { PRIVACY_VERSION } from './privacy/notice';
import type { CreateAuthUser } from './commands/invitations';
import {
  createJoinLink, joinWithLink, previewJoinLink, readJoinLink, recentArrivals, registerFromJoinLink, updateJoinLink,
} from './commands/join-links';

// D-217 : un seul lien par espace ; l’élève crée son compte lui-même (adresse et mot de passe) et arrive chez son coach.

let db: Db;
const ORIGIN = 'http://localhost:3000';
const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID() });
const owner = (wid = WORKSPACE_A, actorId: string = USERS.marine) => ({ ...meta(actorId), workspaceId: wid, appOrigin: ORIGIN });
const tokenOf = (url: string) => /\/rejoindre#token=([A-Za-z0-9_-]{40,})$/.exec(url)![1]!;

const created: string[] = [];
/** Faux Supabase Auth : crée la ligne auth.users, ou signale une adresse déjà prise. */
const fakeCreate: CreateAuthUser = async ({ email }) => {
  const taken = await db.query('select 1 from auth.users where email = $1', [email]);
  if (taken.rows.length) return { exists: true };
  const id = randomUUID();
  await db.query('insert into auth.users(id, email) values ($1, $2)', [id, email]);
  created.push(email);
  return { userId: id };
};

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
}
async function messageOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return '';
  } catch (e) {
    return e instanceof AppError ? e.message : String(e);
  }
}

/** Inscription complète par le lien, comme la route /auth/join-register : compte, puis arrivée avec la session. */
async function signUp(token: string, first: string, email: string) {
  const reg = await registerFromJoinLink({ token, firstName: first, lastName: 'Lien', email, password: 'motdepasse-lien', privacyAccepted: true, timeZone: 'Europe/Paris' }, fakeCreate);
  const res = await joinWithLink(meta(reg.userId), { token, privacyAccepted: true, timeZone: reg.timeZone });
  return { userId: reg.userId, ...(res.body as { workspaceId: string; athleteId: string; already: boolean }) };
}

let token = '';

beforeAll(async () => {
  db = await openDatabase();
  setDb(db);
});

describe('lien d’invitation de l’espace (D-217)', () => {
  it('seul le propriétaire crée le lien ; la même clé rejouée rend le même lien ; il n’est jamais stocké en clair', async () => {
    expect(await codeOf(createJoinLink(owner(WORKSPACE_A, USERS.hugo), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createJoinLink(owner(WORKSPACE_A, USERS.camille), {}))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await readJoinLink(USERS.marine, WORKSPACE_A, ORIGIN)).toBeNull();

    const m = owner();
    const first = await createJoinLink(m, {});
    expect(first.status).toBe(201);
    const view = first.body as { id: string; url: string; paused: boolean; arrivals: number };
    expect(view).toMatchObject({ paused: false, arrivals: 0 });
    token = tokenOf(view.url);
    const again = await createJoinLink(m, {});
    expect((again.body as { url: string }).url).toBe(view.url);
    expect((await readJoinLink(USERS.marine, WORKSPACE_A, ORIGIN))?.url).toBe(view.url);
    // Un autre coach ou un élève n’a pas de lien à lire.
    expect(await readJoinLink(USERS.camille, WORKSPACE_A, ORIGIN)).toBeNull();
    const dump = await db.query<{ t: string }>('select row_to_json(l)::text as t from public.join_links l');
    expect(dump.rows.map((r) => r.t).join()).not.toContain(token);
    const keys = await db.query<{ t: string }>(`select response::text as t from public.operation_keys where action like 'join_link.%'`);
    expect(keys.rows.map((r) => r.t).join()).not.toContain(token);
  });

  it('présente l’espace avant l’inscription, et dit à un élève ou au coach qu’il y est déjà', async () => {
    const p = await previewJoinLink(token);
    expect(p.workspace.name).toBeTruthy();
    expect(p.you).toBeNull();
    expect((await previewJoinLink(token, USERS.camille)).you).toEqual({ role: 'athlete', workspaceId: WORKSPACE_A });
    expect((await previewJoinLink(token, USERS.marine)).you).toEqual({ role: 'coach', workspaceId: WORKSPACE_A });
    expect((await previewJoinLink(token, USERS.lea)).you).toBeNull();
    expect(await codeOf(previewJoinLink('x'.repeat(43)))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(previewJoinLink('court'))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('une nouvelle personne s’inscrit et arrive comme élève active, affectée au propriétaire, politique acceptée et coach prévenu', async () => {
    const before = created.length;
    // Sans la case de confidentialité, aucun compte n’est créé.
    const refused = registerFromJoinLink({ token, firstName: 'Zoé', lastName: 'Sans', email: 'zoe.sans@demo.coachos.test', password: 'motdepasse-z' }, fakeCreate);
    await expect(refused).rejects.toMatchObject({ code: 'INVALID_FIELDS', fields: [{ path: 'privacyAccepted' }] });
    expect(created.length).toBe(before);

    const j = await signUp(token, 'Ambre', 'ambre.lien@demo.coachos.test');
    expect(j).toMatchObject({ workspaceId: WORKSPACE_A, already: false });
    const a = await db.query<{ state: string; display_name: string; time_zone: string; user_id: string }>(
      'select state, display_name, time_zone, user_id from public.athletes where workspace_id = $1 and id = $2', [WORKSPACE_A, j.athleteId],
    );
    expect(a.rows[0]).toEqual({ state: 'active', display_name: 'Ambre Lien', time_zone: 'Europe/Paris', user_id: j.userId });
    const coach = await db.query<{ coach_id: string }>('select coach_id from public.coach_assignments where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, j.athleteId]);
    expect(coach.rows.map((r) => r.coach_id)).toEqual([USERS.marine]);
    const trace = await db.query<{ privacy_version: string }>('select privacy_version from public.athlete_joins where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, j.athleteId]);
    expect(trace.rows[0]?.privacy_version).toBe(PRIVACY_VERSION);
    const n = await db.query<{ user_id: string }>(`select user_id from public.notifications where kind = 'athlete_joined' and athlete_id = $1`, [j.athleteId]);
    expect(n.rows.map((r) => r.user_id)).toEqual([USERS.marine]);
    expect((await readJoinLink(USERS.marine, WORKSPACE_A, ORIGIN))?.arrivals).toBe(1);
    // Le coach voit l’arrivée (Accueil, liste) ; un coach d’un autre espace ne la voit pas.
    expect((await readAs(USERS.marine, (tx) => recentArrivals(tx, WORKSPACE_A, 7))).map((x) => x.name)).toContain('Ambre Lien');
    expect(await readAs(USERS.hugo, (tx) => recentArrivals(tx, WORKSPACE_A, 7))).toEqual([]);
    // L’élève lit sa propre trace d’arrivée.
    const own = await readAs(j.userId, (tx) => tx.query('select link_id from public.athlete_joins'));
    expect(own.rows.length).toBe(1);
  });

  it('rouvrir le lien ne crée jamais de doublon ; la même adresse ne recrée pas de compte', async () => {
    const j = await signUp(token, 'Basile', 'basile.lien@demo.coachos.test');
    const again = await joinWithLink(meta(j.userId), { token, privacyAccepted: true });
    expect(again.body).toEqual({ workspaceId: WORKSPACE_A, athleteId: j.athleteId, already: true });
    const count = await db.query<{ n: number }>('select count(*)::int as n from public.athletes where workspace_id = $1 and user_id = $2', [WORKSPACE_A, j.userId]);
    expect(count.rows[0]!.n).toBe(1);
    const dup = registerFromJoinLink({ token, firstName: 'Basile', lastName: 'Bis', email: 'basile.lien@demo.coachos.test', password: 'motdepasse-b', privacyAccepted: true }, fakeCreate);
    await expect(dup).rejects.toMatchObject({ code: 'CONFLICT_OR_QUOTA', fields: [{ path: 'email' }] });
  });

  it('un compte existant (élève d’un autre coach) rejoint avec la case cochée ; le coach de l’espace est refusé', async () => {
    expect(await codeOf(joinWithLink(meta(USERS.lea), { token }))).toBe('INVALID_FIELDS');
    const lea = await joinWithLink(meta(USERS.lea), { token, privacyAccepted: true });
    expect(lea.body).toMatchObject({ workspaceId: WORKSPACE_A, already: false });
    const both = await db.query<{ workspace_id: string }>('select workspace_id from public.athletes where user_id = $1 order by workspace_id', [USERS.lea]);
    expect(both.rows.map((r) => r.workspace_id)).toEqual([WORKSPACE_A, WORKSPACE_B]);
    expect(await messageOf(joinWithLink(meta(USERS.marine), { token, privacyAccepted: true }))).toMatch(/Tu es coach de cet espace/);
  });

  it('un élève retiré par le coach ne revient pas seul par le lien', async () => {
    const j = await signUp(token, 'Céleste', 'celeste.lien@demo.coachos.test');
    await db.query(`update public.athletes set state = 'archived' where workspace_id = $1 and id = $2`, [WORKSPACE_A, j.athleteId]);
    expect(await messageOf(joinWithLink(meta(j.userId), { token, privacyAccepted: true }))).toMatch(/retiré·e de cet espace/);
  });

  it('en pause : message clair partout, aucun compte créé ; réactivé, le même lien remarche', async () => {
    expect(await codeOf(updateJoinLink(owner(WORKSPACE_A, USERS.hugo), { paused: true }))).toBe('RESOURCE_NOT_VISIBLE');
    const paused = await updateJoinLink(owner(), { paused: true });
    expect(paused.body).toMatchObject({ paused: true });
    expect(await messageOf(previewJoinLink(token))).toMatch(/en pause/);
    const before = created.length;
    expect(await messageOf(signUp(token, 'Dora', 'dora.lien@demo.coachos.test'))).toMatch(/en pause/);
    expect(created.length).toBe(before);
    // Un élève déjà arrivé garde son accès.
    expect((await previewJoinLink(token, USERS.lea)).you).toEqual({ role: 'athlete', workspaceId: WORKSPACE_A });
    const resumed = await updateJoinLink(owner(), { paused: false });
    expect((resumed.body as { url: string }).url).toContain(token);
    expect((await signUp(token, 'Dora', 'dora.lien@demo.coachos.test')).already).toBe(false);
  });

  it('changer de lien : l’ancien ne marche plus (message clair), les élèves arrivés restent, le nouveau marche', async () => {
    const res = await createJoinLink(owner(), {});
    const next = tokenOf((res.body as { url: string }).url);
    expect(next).not.toBe(token);
    expect((res.body as { arrivals: number }).arrivals).toBe(0);
    expect(await messageOf(previewJoinLink(token))).toMatch(/remplacé/);
    expect(await messageOf(signUp(token, 'Émile', 'emile.lien@demo.coachos.test'))).toMatch(/remplacé/);
    // Déjà élève : l’ancien lien le ramène chez lui, sans erreur ni doublon.
    expect((await joinWithLink(meta(USERS.lea), { token, privacyAccepted: true })).body).toMatchObject({ already: true });
    expect((await signUp(next, 'Émile', 'emile.lien@demo.coachos.test')).already).toBe(false);
    const live = await db.query<{ n: number }>('select count(*)::int as n from public.join_links where workspace_id = $1 and revoked_at is null', [WORKSPACE_A]);
    expect(live.rows[0]!.n).toBe(1);
  });

  it('D-218 : le coach reçoit aussi un e-mail à chaque arrivée, sans rien de l’élève hormis son nom', async () => {
    const mails: { to: string; subject: string; text: string }[] = [];
    setMailer(async (m) => void mails.push({ to: m.to, subject: m.subject, text: m.text }));
    // Au plus un e-mail par type toutes les 3 heures (D-067) : les arrivées des tests précédents datent d’avant.
    await db.query(`update public.notifications set email_state = 'sent', created_at = now() - interval '4 hours' where kind = 'athlete_joined'`);
    const link = await readJoinLink(USERS.marine, WORKSPACE_A, ORIGIN);
    const j = await signUp(tokenOf(link!.url), 'Félix', 'felix.lien@demo.coachos.test');
    const n = await db.query<{ email_state: string }>(`select email_state from public.notifications where kind = 'athlete_joined' and athlete_id = $1`, [j.athleteId]);
    expect(n.rows.map((r) => r.email_state)).toEqual(['pending']);
    await flushNotificationEmails(ORIGIN);
    const mine = mails.filter((m) => m.subject.includes('Félix Lien'));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.subject).toMatch(/a rejoint ton espace par ton lien d’invitation/);
    expect(mine[0]!.text).toContain(`${ORIGIN}/n/${WORKSPACE_A}/`);
    expect(mine[0]!.text).not.toContain('felix.lien@');
  });

  it('limites d’essais réglées par connexion internet, par adresse et par lien', () => {
    expect(LIMITS['join.ip'].max).toBeGreaterThanOrEqual(15); // un groupe sur le wifi du club
    expect(LIMITS['join.email'].max).toBeLessThanOrEqual(10);
    expect(LIMITS['join.link'].max).toBeGreaterThan(LIMITS['join.ip'].max);
  });
});
