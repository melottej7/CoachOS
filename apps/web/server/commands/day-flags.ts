import { addDays, dayFlagsSchema, parseWith, todayIn, type DayFlagsInput, type LocalDate } from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { idempotent, type StoredResponse } from './idempotency';

/**
 * D-213 · Jours « Pas de grosse séance » : l’élève les signale à son coach, sans raison. Son carnet « Mon cycle » reste
 * sur son téléphone ; ici n’arrivent que des dates, les mêmes qu’un déplacement ou un examen. Écrits par l’élève
 * elle-même (jamais par son coach), lus par elle et par son coach affecté. Les jours passés depuis plus de 30 jours
 * sont effacés à chaque écriture : rien ne s’accumule.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; origin: string }

/** Jours signalés au plus tôt la veille, au plus tard dans quatre mois. */
export const FLAG_PAST_DAYS = 1;
export const FLAG_FUTURE_DAYS = 120;
const KEEP_PAST_DAYS = 30;

/** updateMyDayFlags · A : ajoute et retire des jours « Pas de grosse séance » ; renvoie les jours à venir. */
export async function updateMyDayFlags(meta: Meta, body: unknown, now: Date = new Date()): Promise<StoredResponse> {
  const p = parseWith(dayFlagsSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as DayFlagsInput;
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    const a = await tx.query<{ id: string; time_zone: string }>(
      `select id, time_zone from public.athletes where workspace_id = $1 and user_id = auth.uid() and state = 'active'`, [wid],
    );
    const me = a.rows[0];
    if (!me) throw notVisible();
    const today = todayIn(me.time_zone, now);
    const first = addDays(today, -FLAG_PAST_DAYS), last = addDays(today, FLAG_FUTURE_DAYS);
    if (v.add.some((d) => d < first || d > last)) throw invalid([{ path: 'add', rule: 'Un jour entre hier et les quatre prochains mois' }]);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'day_flags.update', key: meta.idempotencyKey, body: v }, async () => {
      if (v.add.length) {
        await tx.query(
          `insert into public.athlete_day_flags (workspace_id, athlete_id, day)
           select $1, $2, d::date from unnest($3::text[]) as d on conflict do nothing`, [wid, me.id, v.add],
        );
      }
      if (v.remove.length) {
        await tx.query(`delete from public.athlete_day_flags where workspace_id = $1 and athlete_id = $2 and day = any($3::date[])`, [wid, me.id, v.remove]);
      }
      await tx.query(`delete from public.athlete_day_flags where workspace_id = $1 and athlete_id = $2 and day < $3::date`, [wid, me.id, addDays(today, -KEEP_PAST_DAYS)]);
      return { status: 200, body: { days: await readDays(tx, wid, me.id, first, addDays(today, 365)) } };
    });
  });
}

async function readDays(tx: Tx, wid: string, aid: string, from: LocalDate, to: LocalDate): Promise<LocalDate[]> {
  const r = await tx.query<{ day: string }>(
    `select to_char(day, 'YYYY-MM-DD') as day from public.athlete_day_flags
     where workspace_id = $1 and athlete_id = $2 and day between $3::date and $4::date order by day`, [wid, aid, from, to],
  );
  return r.rows.map((x) => x.day);
}

/** Jours signalés d’un élève entre deux dates : l’élève elle-même ou son coach affecté (droits en base). */
export async function dayFlags(userId: string, wid: string, aid: string, from: LocalDate, to: LocalDate): Promise<LocalDate[]> {
  return readAs(userId, (tx) => readDays(tx, wid, aid, from, to));
}

/** Jours signalés de plusieurs élèves (séance de groupe) : seulement ceux que le coach suit (droits en base). */
export async function dayFlagsOf(userId: string, wid: string, athleteIds: string[], from: LocalDate, to: LocalDate): Promise<Record<string, LocalDate[]>> {
  if (!athleteIds.length) return {};
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ athlete_id: string; day: string }>(
      `select athlete_id, to_char(day, 'YYYY-MM-DD') as day from public.athlete_day_flags
       where workspace_id = $1 and athlete_id = any($2::uuid[]) and day between $3::date and $4::date order by day`, [wid, athleteIds, from, to],
    );
    const out: Record<string, LocalDate[]> = {};
    for (const x of r.rows) (out[x.athlete_id] ??= []).push(x.day);
    return out;
  });
}
