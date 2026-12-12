import {
  addDays, isPendingDraft, parseWith, prepCopySchema, prepPublishSchema, weekNeedsLook, weekPrepState, weekStart,
  type PrepSession, type Sport, type WeekPrepState,
} from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid } from '../errors';
import { portfolio, type TeamRef } from '../repo/portfolio';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { placeDays, weekDays } from './library';
import { requireAssigned } from './portfolio';
import { publishInTx, requireAssignedCoach } from './workouts';

/**
 * Décision 2026-12-08-preparer-la-semaine · « Préparer la semaine » pour tout l’effectif. Lecture : chaque élève dans un
 * seul état pour la semaine visée. Commandes en lot : reprendre la semaine précédente en brouillons (semaines vides
 * seulement), publier les brouillons vus à l’écran. Tout ou rien : un élève non visible ou une séance changée annule le lot.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

export interface WeekPrepRow {
  athleteId: string; name: string; invited: boolean; sport: Sport | null; teams: TeamRef[];
  state: WeekPrepState;
  /** Séances non annulées de la semaine visée, brouillons à publier (révision vue), séances reprenables de la semaine d’avant. */
  sessions: number; drafts: { id: string; revision: number }[]; previous: number;
  /** Pourquoi le regarder : le texte des pastilles de la semaine en cours. */
  lookText: string | null;
}

type SessionRow = { athlete_id: string; id: string; working_revision: number; published_revision: number | null; canceled: boolean; local_date: string };

async function sessionsBetween(tx: Tx, wid: string, from: string, to: string): Promise<SessionRow[]> {
  const r = await tx.query<SessionRow>(
    `select w.athlete_id, w.id, w.working_revision, w.published_revision, r.canceled, to_char(r.local_date, 'YYYY-MM-DD') as local_date
     from public.workouts w
     join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
     where w.workspace_id = $1 and r.local_date between $2::date and $3::date`,
    [wid, from, to],
  );
  return r.rows;
}

/** La semaine visée (un lundi) pour chaque élève actif ou invité que le coach suit. */
export async function weekPrep(userId: string, wid: string, tz: string, monday: string): Promise<WeekPrepRow[]> {
  const { roster } = await portfolio(userId, wid, tz);
  const rows = await readAs(userId, (tx) => sessionsBetween(tx, wid, addDays(monday, -7), addDays(monday, 6)));
  const target = new Map<string, PrepSession[]>();
  const before = new Map<string, number>();
  for (const r of rows) {
    if (r.local_date >= monday) {
      const list = target.get(r.athlete_id) ?? [];
      list.push({ id: r.id, workingRevision: r.working_revision, publishedRevision: r.published_revision, canceled: r.canceled });
      target.set(r.athlete_id, list);
    } else if (!r.canceled) before.set(r.athlete_id, (before.get(r.athlete_id) ?? 0) + 1);
  }
  return roster.map((a) => {
    const sessions = target.get(a.id) ?? [];
    const needsLook = a.state === 'active' && weekNeedsLook(a.week);
    return {
      athleteId: a.id, name: a.name, invited: a.state === 'invited', sport: a.sport, teams: a.teams,
      state: weekPrepState({ needsLook, sessions }),
      sessions: sessions.filter((s) => !s.canceled).length,
      drafts: sessions.filter(isPendingDraft).map((s) => ({ id: s.id, revision: s.workingRevision })),
      previous: before.get(a.id) ?? 0,
      lookText: needsLook ? a.week.text : null,
    };
  });
}

const parse = <T>(schema: Parameters<typeof parseWith>[0], body: unknown): T => {
  const p = parseWith(schema, body);
  if (!p.ok) throw invalid(p.fields);
  return p.value as T;
};

/** prepCopyWeeks · C : la semaine d’avant reprise en brouillons, pour chaque élève dont la semaine visée est vide. */
export async function prepCopyWeeks(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ to: string; athleteIds: string[] }>(prepCopySchema, body);
  if (weekStart(v.to) !== v.to) throw invalid([{ path: 'to', rule: 'La semaine commence un lundi' }]);
  if (new Set(v.athleteIds).size !== v.athleteIds.length) throw invalid([{ path: 'athleteIds', rule: 'Un élève apparaît deux fois dans le lot' }]);
  const wid = meta.workspaceId, from = addDays(v.to, -7);
  return commandAs(meta.actorId, async (tx) => {
    for (const aid of v.athleteIds) await requireAssigned(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'calendar.week-prep-copy', key: meta.idempotencyKey, body: v }, async () => {
      const tz = await tx.query<{ id: string; time_zone: string }>('select id, time_zone from public.athletes where workspace_id = $1 and id = any($2::uuid[])', [wid, v.athleteIds]);
      const zones = new Map(tz.rows.map((r) => [r.id, r.time_zone]));
      const already = new Set((await sessionsBetween(tx, wid, v.to, addDays(v.to, 6))).filter((r) => !r.canceled).map((r) => r.athlete_id));
      let created = 0;
      const copied: string[] = [], skipped: { athleteId: string; reason: 'not-empty' | 'nothing' }[] = [];
      for (const aid of v.athleteIds) {
        if (already.has(aid)) { skipped.push({ athleteId: aid, reason: 'not-empty' }); continue; }
        const days = await weekDays(tx, wid, aid, from, 1);
        if (!days.length) { skipped.push({ athleteId: aid, reason: 'nothing' }); continue; }
        created += (await placeDays(tx, wid, aid, zones.get(aid)!, v.to, { days })).length;
        copied.push(aid);
        await audit(tx, wid, meta.actorId, 'calendar.week-copy', aid, meta.requestId);
      }
      return { status: 201, body: { created, athletes: copied.length, skipped } };
    });
  });
}

/** prepPublishWeeks · C : les brouillons vus à l’écran, publiés élève par élève dans une seule transaction. */
export async function prepPublishWeeks(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ items: { athleteId: string; changes: { id: string; revision: number }[] }[] }>(prepPublishSchema, body);
  const aids = v.items.map((i) => i.athleteId);
  if (new Set(aids).size !== aids.length) throw invalid([{ path: 'items', rule: 'Un élève apparaît deux fois dans le lot' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    for (const aid of aids) await requireAssignedCoach(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'workout.publish-many', key: meta.idempotencyKey, body: v }, async () => {
      let published = 0;
      for (const item of v.items) {
        published += await publishInTx(tx, { workspaceId: wid, athleteId: item.athleteId, actorId: meta.actorId, requestId: meta.requestId }, item.changes);
      }
      return { status: 200, body: { published, athletes: v.items.length } };
    });
  });
}
