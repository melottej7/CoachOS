import { joinAcceptSchema, joinLinkUpdateSchema, joinRegisterSchema, parseWith } from '@coachos/domain';
import { randomUUID } from 'node:crypto';
import { commandAs, readAs, systemTx, type Tx } from '../db/client';
import { joinLinkToken, sha256 } from '../crypto';
import { AppError, conflict, invalid, notVisible } from '../errors';
import { PRIVACY_VERSION } from '../privacy/notice';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireOwner, type CreateAuthUser } from './invitations';
import { notify } from './notifications';
import { assertRoomForAthlete } from './workspace-offer';
import { buildPublic, type WorkspacePublic } from './workspace-profile';

/**
 * D-217 · Lien d’invitation unique de l’espace. Le coach (propriétaire) partage un seul lien ; chaque personne qui l’ouvre
 * crée son compte ou se connecte, accepte la politique de confidentialité et arrive comme élève de l’espace, affectée au
 * propriétaire, sans que le coach saisisse rien. Un lien vivant au plus par espace : « en pause » se réactive,
 * « remplacé » est définitif. Le jeton est dérivé de l’identifiant (jamais stocké) et placé après # dans l’adresse.
 */

interface Meta {
  actorId: string;
  idempotencyKey: string;
  requestId: string;
}

export interface JoinLinkView {
  id: string;
  paused: boolean;
  createdAt: string;
  /** Élèves arrivés par ce lien. */
  arrivals: number;
  url?: string;
}

const INVALID = 'Ce lien d’invitation n’est pas valable. Vérifie qu’il est complet, ou demande-le de nouveau à ton coach.';
const REPLACED = 'Ce lien n’est plus valable : ton coach l’a remplacé par un nouveau. Demande-lui le nouveau lien.';
const PAUSED = 'Ton coach a mis ce lien en pause : il n’accueille pas de nouvel élève pour l’instant. Demande-lui de le réactiver.';

export const joinUrl = (origin: string, linkId: string) => `${origin}/rejoindre#token=${joinLinkToken(linkId)}`;

async function liveLink(tx: Tx, wid: string, lock = false): Promise<JoinLinkView | null> {
  const r = await tx.query<{ id: string; paused: boolean; created_at: Date; arrivals: number }>(
    `select l.id, l.paused_at is not null as paused, l.created_at,
            (select count(*)::int from public.athlete_joins j where j.workspace_id = l.workspace_id and j.link_id = l.id) as arrivals
     from public.join_links l where l.workspace_id = $1 and l.revoked_at is null${lock ? ' for update of l' : ''}`,
    [wid],
  );
  const x = r.rows[0];
  return x ? { id: x.id, paused: x.paused, createdAt: new Date(x.created_at).toISOString(), arrivals: x.arrivals } : null;
}

const withUrl = (res: StoredResponse, origin: string): StoredResponse => {
  const v = res.body as JoinLinkView;
  return { ...res, body: { ...v, url: joinUrl(origin, v.id) } };
};

/** Lien vivant de l’espace pour sa page Élèves : propriétaire seulement (les autres coachs n’en ont pas). */
export async function readJoinLink(userId: string, wid: string, origin: string): Promise<(JoinLinkView & { url: string }) | null> {
  return commandAs(userId, async (tx) => {
    const r = await tx.query<{ owner: boolean }>('select private.current_owner($1) as owner', [wid]);
    if (!r.rows[0]?.owner) return null;
    const link = await liveLink(tx, wid);
    return link ? { ...link, url: joinUrl(origin, link.id) } : null;
  });
}

/**
 * createJoinLink · O : crée le lien de l’espace, ou le remplace (« Changer de lien ») ; l’ancien cesse aussitôt de marcher.
 * Les élèves déjà arrivés restent. Même clé rejouée → même lien.
 */
export async function createJoinLink(meta: Meta & { workspaceId: string; appOrigin: string }, body: unknown): Promise<StoredResponse> {
  if (body !== null && body !== undefined && (typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)) {
    throw invalid([{ path: '', rule: 'Corps vide attendu' }]);
  }
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireOwner(tx, wid);
    const res = await idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'join_link.create', key: meta.idempotencyKey, body: {} }, async () => {
      const old = await liveLink(tx, wid, true);
      if (old) {
        await tx.query('update public.join_links set revoked_at = now() where workspace_id = $1 and id = $2', [wid, old.id]);
        await audit(tx, wid, meta.actorId, 'join_link.revoke', old.id, meta.requestId);
      }
      const id = randomUUID();
      const r = await tx.query<{ created_at: Date }>(
        'insert into public.join_links(workspace_id, id, secret_hash) values ($1, $2, $3) returning created_at',
        [wid, id, sha256(joinLinkToken(id))],
      );
      await audit(tx, wid, meta.actorId, 'join_link.create', id, meta.requestId);
      const view: JoinLinkView = { id, paused: false, createdAt: new Date(r.rows[0]!.created_at).toISOString(), arrivals: 0 };
      return { status: 201, body: view };
    });
    return withUrl(res, meta.appOrigin);
  });
}

/** updateJoinLink · O : mettre le lien en pause (personne ne peut plus s’en servir) ou le réactiver (le même lien remarche). */
export async function updateJoinLink(meta: Meta & { workspaceId: string; appOrigin: string }, body: unknown): Promise<StoredResponse> {
  const parsed = parseWith(joinLinkUpdateSchema, body);
  if (!parsed.ok) throw invalid(parsed.fields);
  const { paused } = parsed.value;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireOwner(tx, wid);
    const res = await idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'join_link.update', key: meta.idempotencyKey, body }, async () => {
      const link = await liveLink(tx, wid, true);
      if (!link) throw notVisible();
      if (link.paused !== paused) {
        await tx.query(`update public.join_links set paused_at = ${paused ? 'now()' : 'null'} where workspace_id = $1 and id = $2`, [wid, link.id]);
        await audit(tx, wid, meta.actorId, paused ? 'join_link.pause' : 'join_link.resume', link.id, meta.requestId);
      }
      return { status: 200, body: { ...link, paused } satisfies JoinLinkView };
    });
    return withUrl(res, meta.appOrigin);
  });
}

interface LinkRow { workspace_id: string; id: string; paused: boolean; revoked: boolean }

async function findLink(tx: Tx, token: string, lock = false): Promise<LinkRow | null> {
  const r = await tx.query<LinkRow>(
    `select workspace_id, id, paused_at is not null as paused, revoked_at is not null as revoked
     from public.join_links where secret_hash = $1${lock ? ' for update' : ''}`,
    [sha256(token)],
  );
  return r.rows[0] ?? null;
}

/** Les trois messages clairs : lien inconnu, remplacé, en pause. Aucun ne révèle l’espace. */
function assertUsable(link: LinkRow | null): asserts link is LinkRow {
  if (!link) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
  if (link.revoked) throw conflict(REPLACED);
  if (link.paused) throw conflict(PAUSED);
}

const tokenOf = (token: unknown): string => {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
  return token;
};

export interface JoinPreview {
  workspace: WorkspacePublic;
  /** Personne connectée déjà dans l’espace : élève (aucun doublon, accès direct) ou coach (c’est son propre lien). */
  you: { role: 'athlete' | 'coach'; workspaceId: string } | null;
}

/**
 * previewJoinLink · public avec un lien vivant : présentation de l’espace avant la création du compte. Un élève déjà
 * dans l’espace retrouve son accès même si le lien a été remplacé ou mis en pause depuis.
 */
export async function previewJoinLink(token: unknown, actorId: string | null = null): Promise<JoinPreview> {
  const t = tokenOf(token);
  return systemTx(async (tx) => {
    const link = await findLink(tx, t);
    let you: JoinPreview['you'] = null;
    if (link && actorId) {
      const r = await tx.query<{ coach: boolean; athlete: boolean }>(
        `select exists(select 1 from public.memberships where workspace_id = $1 and user_id = $2 and active) as coach,
                exists(select 1 from public.athletes where workspace_id = $1 and user_id = $2 and state = 'active') as athlete`,
        [link.workspace_id, actorId],
      );
      const x = r.rows[0];
      if (x?.coach) you = { role: 'coach', workspaceId: link.workspace_id };
      else if (x?.athlete) you = { role: 'athlete', workspaceId: link.workspace_id };
    }
    if (!you) assertUsable(link);
    const view = link ? await buildPublic(tx, link.workspace_id) : null;
    if (!view) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
    return { workspace: view, you };
  });
}

/**
 * joinWithLink · U : la personne connectée rejoint l’espace comme élève. Déjà élève de l’espace → la même fiche, sans
 * doublon (même si le lien a été remplacé depuis). Coach de l’espace ou élève retiré par le coach → refus expliqué.
 */
export async function joinWithLink(meta: Meta, body: unknown): Promise<StoredResponse> {
  const parsed = parseWith(joinAcceptSchema, body);
  if (!parsed.ok) {
    if (parsed.fields.some((f) => f.path === 'token')) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
    throw invalid(parsed.fields);
  }
  const { token, timeZone } = parsed.value;
  const hash = sha256(token).toString('hex');
  return commandAs(meta.actorId, async (tx) => {
    return idempotent(tx, { actorId: meta.actorId, action: 'join.accept', key: meta.idempotencyKey, body: { hash, timeZone: timeZone ?? null } }, async () => {
      // Le verrou du lien range les arrivées l’une après l’autre : deux touchers rapides ne créent jamais deux fiches.
      const link = await findLink(tx, token, true);
      if (!link) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
      const wid = link.workspace_id;
      const me = await tx.query<{ name: string | null; coach: boolean; athlete_id: string | null; state: string | null; tz: string }>(
        `select (select display_name from public.users where id = $2) as name,
                exists(select 1 from public.memberships where workspace_id = $1 and user_id = $2 and active) as coach,
                a.id as athlete_id, a.state, w.time_zone as tz
         from public.workspaces w left join public.athletes a on a.workspace_id = w.id and a.user_id = $2
         where w.id = $1`,
        [wid, meta.actorId],
      );
      const row = me.rows[0];
      if (!row?.name) throw new AppError('AUTH_REQUIRED_OR_INVALID_SIGNATURE', 'Session expirée. Reconnecte-toi pour continuer.');
      if (row.coach) throw new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Tu es coach de cet espace : ce lien sert à tes élèves. Ouvre-le dans une fenêtre de navigation privée pour l’essayer.');
      if (row.athlete_id && row.state === 'active') {
        return { status: 200, body: { workspaceId: wid, athleteId: row.athlete_id, already: true } };
      }
      if (row.athlete_id) throw new AppError('ACTION_FORBIDDEN_OR_FEATURE_DISABLED', 'Ton coach t’a retiré·e de cet espace. Pour revenir, demande-lui de te rétablir.');
      assertUsable(link);
      await assertRoomForAthlete(tx, wid);
      const owner = await tx.query<{ user_id: string }>(
        `select user_id from public.memberships where workspace_id = $1 and role = 'owner' and active order by created_at limit 1`,
        [wid],
      );
      if (!owner.rows[0]) throw conflict(PAUSED);
      const a = await tx.query<{ id: string }>(
        `insert into public.athletes(workspace_id, user_id, display_name, time_zone, state) values ($1, $2, $3, $4, 'active') returning id`,
        [wid, meta.actorId, row.name, timeZone ?? row.tz],
      );
      const aid = a.rows[0]!.id;
      await tx.query('insert into public.coach_assignments(workspace_id, athlete_id, coach_id) values ($1, $2, $3)', [wid, aid, owner.rows[0].user_id]);
      await tx.query('insert into public.athlete_joins(workspace_id, athlete_id, link_id, privacy_version) values ($1, $2, $3, $4)', [wid, aid, link.id, PRIVACY_VERSION]);
      await audit(tx, wid, meta.actorId, 'athlete.join', aid, meta.requestId);
      await notify(tx, { wid, aid, kind: 'athlete_joined', entityId: aid, to: 'coaches' });
      return { status: 200, body: { workspaceId: wid, athleteId: aid, already: false } };
    });
  });
}

/** Avant de créer un compte par le lien : il doit être vivant et l’espace avoir de la place. Aucun effet de bord. */
export async function checkJoinLink(token: string): Promise<void> {
  await systemTx(async (tx) => {
    const link = await findLink(tx, token);
    assertUsable(link);
    await assertRoomForAthlete(tx, link.workspace_id);
  });
}

/**
 * Création du compte depuis le lien de l’espace. L’adresse est marquée vérifiée sans preuve : sans domaine d’envoi, aucun
 * e-mail de confirmation ne partirait, et le lien ne donne accès qu’à son propre dossier (D-217). Puis le profil.
 * L’arrivée dans l’espace se fait ensuite avec la session ouverte (joinWithLink).
 */
export async function registerFromJoinLink(body: unknown, createUser: CreateAuthUser) {
  const parsed = parseWith(joinRegisterSchema, body);
  if (!parsed.ok) {
    if (parsed.fields.some((f) => f.path === 'token')) throw new AppError('RESOURCE_NOT_VISIBLE', INVALID);
    throw invalid(parsed.fields);
  }
  const { token, email, password, displayName, timeZone } = parsed.value;
  await checkJoinLink(token);
  const created = await createUser({ email, password, displayName });
  if ('exists' in created) {
    throw new AppError('CONFLICT_OR_QUOTA', 'Un compte existe déjà avec cette adresse. Touche « J’ai déjà un compte » pour te connecter.', [
      { path: 'email', rule: 'Compte existant' },
    ]);
  }
  await systemTx(async (tx) => {
    await tx.query('insert into public.users(id, display_name) values ($1, $2) on conflict (id) do nothing', [created.userId, displayName]);
  });
  return { userId: created.userId, token, email, password, timeZone };
}

export interface JoinArrival { athleteId: string; name: string; joinedAt: string }

/** Élèves arrivés par le lien depuis `days` jours, pour l’Accueil et la liste des élèves : coach affecté seulement (RLS). */
export async function recentArrivals(tx: Tx, wid: string, days: number): Promise<JoinArrival[]> {
  const r = await tx.query<{ athlete_id: string; display_name: string; created_at: Date }>(
    `select j.athlete_id, a.display_name, j.created_at from public.athlete_joins j
     join public.athletes a on a.workspace_id = j.workspace_id and a.id = j.athlete_id
     where j.workspace_id = $1 and a.state = 'active' and j.created_at > now() - make_interval(days => $2)
     order by j.created_at desc`,
    [wid, days],
  );
  return r.rows.map((x) => ({ athleteId: x.athlete_id, name: x.display_name, joinedAt: new Date(x.created_at).toISOString() }));
}

/** Pour une page : arrivées récentes par le lien, lues avec les droits du coach. */
export async function recentJoins(userId: string, wid: string, days: number): Promise<JoinArrival[]> {
  return readAs(userId, (tx) => recentArrivals(tx, wid, days));
}
