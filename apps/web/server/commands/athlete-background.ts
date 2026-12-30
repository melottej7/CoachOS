import {
  backgroundGoalKey, backgroundPatchSchema, backgroundSources, currentBackground, mergeBackground, parseWith,
  type Background, type BackgroundField, type BackgroundPatch, type BilanSource,
} from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { readAthleteProfile, type AthleteProfile } from './athlete-profile';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { notify } from './notifications';
import { requireAssigned } from './portfolio';

// Bilan approfondi, « Pour aller plus loin » (décision 2026-12-30-bilan-approfondi). Aucune donnée de santé (D-084).

export interface AthleteBackground {
  answers: Background;
  /** Provenance de chaque réponse : déclarée par l’élève ou recueillie en entretien. */
  sources: Partial<Record<BackgroundField, BilanSource>>;
  completedAt: string | null;
  revision: number;
  updatedAt: string;
}

type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string };
type Row = { answers: Background; sources: AthleteBackground['sources']; goal_for: string | null; completed_at: Date | null; revision: number; updated_at: Date };
const columns = 'answers, sources, goal_for, completed_at, revision, updated_at';
const toBackground = (r: Row, goal: string): AthleteBackground => ({
  // Un objectif changé depuis : les réponses qui en parlaient ne valent plus (elles seront redemandées).
  answers: currentBackground(r.answers, r.goal_for, goal),
  sources: r.sources ?? {},
  completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
  revision: r.revision,
  updatedAt: new Date(r.updated_at).toISOString(),
});
/** L’objectif actuel du bilan ; l’essentiel vient d’abord (les questions en dépendent). */
async function goalKeyOf(tx: Tx, wid: string, aid: string): Promise<string> {
  const p = (await tx.query<{ goalKind: string | null; goalGeneral: string | null; goalDistance: string | null }>(
    `select goal_kind as "goalKind", goal_general as "goalGeneral", goal_distance as "goalDistance"
       from public.athlete_profiles where workspace_id = $1 and athlete_id = $2`, [wid, aid])).rows[0];
  if (!p) throw invalid([{ path: 'answers', rule: 'Le bilan essentiel vient d’abord' }]);
  return backgroundGoalKey(p);
}

async function save(tx: Tx, meta: Meta, aid: string, patch: BackgroundPatch, source: BilanSource): Promise<AthleteBackground> {
  const wid = meta.workspaceId;
  const goal = await goalKeyOf(tx, wid, aid);
  // La ligne existe avant d’être verrouillée : deux écrans enregistrés presque ensemble s’ajoutent, aucun n’efface l’autre.
  await tx.query(
    `insert into public.athlete_backgrounds(workspace_id, athlete_id, goal_for, updated_by) values ($1, $2, $3, auth.uid()) on conflict do nothing`, [wid, aid, goal]);
  const prev = (await tx.query<Row>(`select ${columns} from public.athlete_backgrounds where workspace_id = $1 and athlete_id = $2 for update`, [wid, aid])).rows[0]!;
  const before = toBackground(prev, goal).answers;
  const next = mergeBackground(before, patch.answers as Background);
  const sources = backgroundSources(before, next, prev.sources ?? {}, source);
  const r = await tx.query<Row>(
    `update public.athlete_backgrounds set answers = $3::jsonb, sources = $4::jsonb, goal_for = $5,
       completed_at = case when $6 then now() else completed_at end, revision = revision + 1, updated_by = auth.uid(), updated_at = now()
     where workspace_id = $1 and athlete_id = $2 returning ${columns}`,
    [wid, aid, JSON.stringify(next), JSON.stringify(sources), goal, patch.done],
  );
  // Prévenu au premier envoi, puis seulement si quelque chose a changé depuis le dernier.
  const news = !prev.completed_at || new Date(prev.updated_at) > new Date(prev.completed_at) || JSON.stringify(before) !== JSON.stringify(next);
  if (patch.done && source === 'athlete' && news) await notify(tx, { wid, aid, kind: 'bilan_submitted', entityId: aid, to: 'coaches' });
  return toBackground(r.rows[0]!, goal);
}

/** saveMyBackground · A : l’élève répond écran par écran ; seules les réponses envoyées changent. */
export async function saveMyBackground(meta: Meta, body: unknown): Promise<StoredResponse> {
  const parsed = parseWith(backgroundPatchSchema, body);
  if (!parsed.ok) throw invalid(parsed.fields);
  const patch = parsed.value as BackgroundPatch;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const aid = (await tx.query<{ id: string }>(`select id from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid])).rows[0]?.id;
    if (!aid) throw notVisible();
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'athlete.background', key: meta.idempotencyKey, body }, async () => {
      const item = await save(tx, meta, aid, patch, 'athlete');
      if (patch.done) await audit(tx, wid, meta.actorId, 'athlete.background', aid, meta.requestId);
      return { status: 200, body: { item } };
    });
  });
}

/** saveBackgroundByCoach · C : le coach affecté complète les mêmes réponses pendant l’entretien. */
export async function saveBackgroundByCoach(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const parsed = parseWith(backgroundPatchSchema, body);
  if (!parsed.ok) throw invalid(parsed.fields);
  const patch = parsed.value as BackgroundPatch;
  const { workspaceId: wid, athleteId: aid } = meta;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'athlete.background-interview', key: meta.idempotencyKey, body: { aid, ...patch } }, async () => {
      const item = await save(tx, meta, aid, patch, 'interview');
      if (patch.done) await audit(tx, wid, meta.actorId, 'athlete.background-interview', aid, meta.requestId);
      return { status: 200, body: { item } };
    });
  });
}

/** Lecture sous RLS (élève du dossier ou coach affecté). null si rien n’est commencé ou sans bilan essentiel. */
export async function readAthleteBackground(userId: string, wid: string, aid: string, profile?: AthleteProfile | null): Promise<AthleteBackground | null> {
  const p = profile === undefined ? await readAthleteProfile(userId, wid, aid) : profile;
  if (!p) return null;
  return readAs(userId, async (tx) => {
    const r = (await tx.query<Row>(`select ${columns} from public.athlete_backgrounds where workspace_id = $1 and athlete_id = $2`, [wid, aid])).rows[0];
    return r ? toBackground(r, backgroundGoalKey(p)) : null;
  });
}
