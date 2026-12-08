import { checkinSchema, checkinSettingSchema, checkinWeekFor, parseWith, todayIn, type Checkin, type CheckinInput, type LocalDate } from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireAssigned } from './portfolio';

/**
 * « Point de la semaine » (décision 2026-12-08-point-de-la-semaine) : quatre réponses fermées de 1 à 5, envoyées par
 * l’élève lui-même (jamais par son coach) quand son coach l’a activé ; lues par lui et par son coach affecté.
 * Aucune donnée de santé, aucun texte libre (D-084) ; rien n’est envoyé à l’IA.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

type Row = { week_start: string; energy: number; drive: number; load: number; time_available: number };
const COLS = `to_char(week_start, 'YYYY-MM-DD') as week_start, energy, drive, load, time_available`;
const toCheckin = (r: Row): Checkin => ({ weekStart: r.week_start, energy: r.energy, drive: r.drive, load: r.load, time: r.time_available });

/** Points gardés affichés au coach et à l’élève. */
export const CHECKIN_HISTORY = 8;

/** saveMyCheckin · A : l’élève envoie ou corrige son point pour la semaine demandée aujourd’hui. */
export async function saveMyCheckin(meta: Meta, body: unknown, now: Date = new Date()): Promise<StoredResponse> {
  const p = parseWith(checkinSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as CheckinInput;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const a = await tx.query<{ id: string; time_zone: string; weekly_checkin: boolean }>(
      `select id, time_zone, weekly_checkin from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid],
    );
    const me = a.rows[0];
    if (!me || !me.weekly_checkin) throw notVisible();
    if (v.weekStart !== checkinWeekFor(todayIn(me.time_zone, now))) throw invalid([{ path: 'weekStart', rule: 'Le point se remplit du vendredi au mardi, pour la semaine qui se termine' }]);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'checkin.save', key: meta.idempotencyKey, body: v }, async () => {
      const r = await tx.query<Row>(
        `insert into public.athlete_checkins (workspace_id, athlete_id, week_start, energy, drive, load, time_available)
         values ($1, $2, $3::date, $4, $5, $6, $7)
         on conflict (workspace_id, athlete_id, week_start) do update
           set energy = excluded.energy, drive = excluded.drive, load = excluded.load, time_available = excluded.time_available, updated_at = now()
         returning ${COLS}`, [wid, me.id, v.weekStart, v.energy, v.drive, v.load, v.time],
      );
      return { status: 200, body: { checkin: toCheckin(r.rows[0]!) } };
    });
  });
}

/** setAthleteCheckin · C : le coach affecté active ou coupe le point de la semaine d’un élève. Les points déjà reçus restent. */
export async function setAthleteCheckin(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(checkinSettingSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const { enabled } = p.value as { enabled: boolean };
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, meta.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'checkin.setting', key: meta.idempotencyKey, body: { aid: meta.athleteId, enabled } }, async () => {
      await tx.query('update public.athletes set weekly_checkin = $3 where workspace_id = $1 and id = $2', [wid, meta.athleteId, enabled]);
      await audit(tx, wid, meta.actorId, enabled ? 'checkin.enable' : 'checkin.disable', meta.athleteId, meta.requestId);
      return { status: 200, body: { enabled } };
    });
  });
}

async function history(tx: Tx, wid: string, aid: string): Promise<Checkin[]> {
  const r = await tx.query<Row>(
    `select ${COLS} from public.athlete_checkins where workspace_id = $1 and athlete_id = $2 order by week_start desc limit ${CHECKIN_HISTORY}`, [wid, aid],
  );
  return r.rows.map(toCheckin);
}

export interface MyCheckinState { enabled: boolean; dueWeek: LocalDate | null; answered: Checkin | null; history: Checkin[] }

/** Côté élève : le point est-il activé, pour quelle semaine est-il demandé aujourd’hui, est-il déjà envoyé (droits en base). */
export async function myCheckinState(userId: string, wid: string, aid: string, today: LocalDate): Promise<MyCheckinState> {
  return readAs(userId, async (tx) => {
    const a = await tx.query<{ weekly_checkin: boolean }>('select weekly_checkin from public.athletes where workspace_id = $1 and id = $2 and user_id = auth.uid()', [wid, aid]);
    const enabled = Boolean(a.rows[0]?.weekly_checkin);
    if (!enabled) return { enabled, dueWeek: null, answered: null, history: [] };
    const list = await history(tx, wid, aid);
    const dueWeek = checkinWeekFor(today);
    return { enabled, dueWeek, answered: list.find((c) => c.weekStart === dueWeek) ?? null, history: list };
  });
}

/** Côté coach : réglage et derniers points d’un élève affecté, du plus récent au plus ancien (droits en base). null si non visible. */
export async function athleteCheckins(userId: string, wid: string, aid: string): Promise<{ enabled: boolean; list: Checkin[] } | null> {
  return readAs(userId, async (tx) => {
    const a = await tx.query<{ weekly_checkin: boolean }>('select weekly_checkin from public.athletes where workspace_id = $1 and id = $2 and private.assigned($1, $2)', [wid, aid]);
    if (!a.rows[0]) return null;
    return { enabled: a.rows[0].weekly_checkin, list: await history(tx, wid, aid) };
  });
}
