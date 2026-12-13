import { addDays, comparePeriods, enduranceScore, loadTrend, type LoadTrend, SCORE_HISTORY_WEEKS, summarize, toDoneActivity, weekStart, type Difficulty, type DoneActivity, type EnduranceScore, type GoalState, type LocalDate, type PeriodDelta, type Readiness, type ResultState, type Sport, type StatItem, type StatsSummary , type StrengthEntry } from '@coachos/domain';
import { commandAs } from '../db/client';

// Statistiques d’un élève (D-037) : coach affecté ou élève lui-même. Séances publiées seulement (jamais les brouillons).

export interface NextGoal { title: string; sport: Sport; targetDate: string | null; state: GoalState }

/** Historique séance par séance (D-052) : séances publiées passées de la période, la plus récente d’abord. */
export interface HistoryRow {
  workoutId: string; localDate: string; title: string; canceled: boolean;
  plannedSeconds: number | null; plannedMeters: number | null;
  state: StatItem['state']; doneSeconds: number | null; doneMeters: number | null; rpe: number | null;
}

export async function athleteStats(userId: string, wid: string, aid: string, from: LocalDate, to: LocalDate, today: LocalDate): Promise<{ summary: StatsSummary; previous: StatsSummary; delta: PeriodDelta; goal: NextGoal | null; history: HistoryRow[]; trend: LoadTrend | null } | null> {
  // Période précédente de même durée (D-050), lue dans la même requête.
  const span = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
  const prevFrom = addDays(from, -span), prevTo = addDays(from, -1);
  return commandAs(userId, async (tx) => {
    const ok = await tx.query<{ ok: boolean }>('select (private.assigned($1, $2) or private.own_athlete($1, $2)) as ok', [wid, aid]);
    if (!ok.rows[0]?.ok) return null;
    const rows = await tx.query<{
      workout_id: string; title: string; local_date: string; canceled: boolean; duration_seconds: number | null; distance_m: number | null; sport_code: Sport;
      state: StatItem['state']; done_seconds: number | null; done_meters: number | null; rpe: number | null; overall_feeling: number | null; extra: boolean;
    }>(
      `select w.id as workout_id, r.title, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.canceled, r.duration_seconds, r.distance_m, r.sport_code,
              res.state, res.duration_seconds as done_seconds, res.distance_m as done_meters, f.rpe, f.overall_feeling, w.added_by_athlete as extra
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
       left join public.workout_results res on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
       left join public.feedbacks f on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
       where w.workspace_id = $1 and w.athlete_id = $2 and w.published_revision is not null and r.local_date between $3::date and $4::date`,
      [wid, aid, prevFrom, to],
    );
    const items: StatItem[] = rows.rows.map((x) => ({
      localDate: x.local_date, canceled: x.canceled, plannedSeconds: x.duration_seconds, plannedMeters: x.distance_m,
      state: x.state, doneSeconds: x.done_seconds, doneMeters: x.done_meters, rpe: x.rpe, feeling: x.overall_feeling, sport: x.sport_code, extra: x.extra,
    }));
    const g = await tx.query<{ title: string; sport_code: Sport; target_date: string | null; state: GoalState }>(
      `select title, sport_code, to_char(target_date, 'YYYY-MM-DD') as target_date, state from public.goals
       where workspace_id = $1 and athlete_id = $2 and state = 'planned'
       order by (target_date is null or target_date < $3::date), target_date, created_at desc limit 1`,
      [wid, aid, today],
    );
    const goal = g.rows[0] ? { title: g.rows[0].title, sport: g.rows[0].sport_code, targetDate: g.rows[0].target_date, state: g.rows[0].state } : null;
    const summary = summarize(items, from, to, today);
    const previous = summarize(items, prevFrom, prevTo, today);
    const history: HistoryRow[] = rows.rows
      .filter((x) => x.local_date >= from && x.local_date <= (to < today ? to : today))
      .sort((a, b) => (a.local_date < b.local_date ? 1 : a.local_date > b.local_date ? -1 : 0))
      .map((x) => ({
        workoutId: x.workout_id, localDate: x.local_date, title: x.title, canceled: x.canceled, plannedSeconds: x.duration_seconds, plannedMeters: x.distance_m,
        state: x.state, doneSeconds: x.done_seconds, doneMeters: x.done_meters, rpe: x.rpe,
      }));
    // Forme et fatigue : seulement quand la lecture couvre bien les 28 derniers jours.
    const trend = prevFrom <= addDays(today, -27) && to >= today ? loadTrend(items, today) : null;
    return { summary, previous, delta: comparePeriods(summary, previous), goal, history, trend };
  });
}

/**
 * D-096 (M4) · Séances avec séries et charges réalisées (retours envoyés), pour la progression par exercice.
 * Lecture réservée au coach affecté et à l’élève lui-même (contrôle explicite, comme les statistiques).
 */
export async function strengthHistory(userId: string, wid: string, aid: string): Promise<{ date: string; log: StrengthEntry[] }[]> {
  return commandAs(userId, async (tx) => {
    const ok = await tx.query<{ ok: boolean }>('select (private.assigned($1, $2) or private.own_athlete($1, $2)) as ok', [wid, aid]);
    if (!ok.rows[0]?.ok) return [];
    const r = await tx.query<{ local_date: string; strength_log: StrengthEntry[] }>(
      `select to_char(r.local_date, 'YYYY-MM-DD') as local_date, f.strength_log
       from public.feedbacks f
       join public.workout_results res on res.workspace_id = f.workspace_id and res.athlete_id = f.athlete_id and res.id = f.result_id
       join public.workout_revisions r on r.workspace_id = res.workspace_id and r.athlete_id = res.athlete_id and r.workout_id = res.workout_id and r.number = res.workout_revision
       where f.workspace_id = $1 and f.athlete_id = $2 and jsonb_array_length(f.strength_log) > 0
       order by r.local_date
       limit 200`,
      [wid, aid],
    );
    return r.rows.map((x) => ({ date: x.local_date, log: x.strength_log }));
  });
}

/**
 * D-220 · Séances faites des deux dernières années (période affichée et période d’avant), pour le graphique par sport.
 * Même contrôle que les statistiques : coach affecté ou élève lui-même ; séances publiées seulement.
 */
export async function athleteActivities(userId: string, wid: string, aid: string, today: string): Promise<DoneActivity[] | null> {
  const from = addDays(weekStart(today), -7 * 104);
  return commandAs(userId, async (tx) => {
    const ok = await tx.query<{ ok: boolean }>('select (private.assigned($1, $2) or private.own_athlete($1, $2)) as ok', [wid, aid]);
    if (!ok.rows[0]?.ok) return null;
    const rows = await tx.query<{
      local_date: string; sport_code: DoneActivity['sport']; canceled: boolean; duration_seconds: number | null; distance_m: number | null;
      state: 'completed' | 'partial'; done_seconds: number | null; done_meters: number | null; strength_log: StrengthEntry[] | null;
    }>(
      `select to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sport_code, r.canceled, r.duration_seconds, r.distance_m,
              res.state, res.duration_seconds as done_seconds, res.distance_m as done_meters, f.strength_log
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
       join public.workout_results res on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
       left join public.feedbacks f on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
       where w.workspace_id = $1 and w.athlete_id = $2 and w.published_revision is not null and not r.canceled
         and res.state in ('completed', 'partial') and r.local_date between $3::date and $4::date`,
      [wid, aid, from, addDays(weekStart(today), 6)],
    );
    return rows.rows.flatMap((x) => {
      const a = toDoneActivity({
        localDate: x.local_date, sport: x.sport_code, canceled: x.canceled, state: x.state, plannedSeconds: x.duration_seconds, plannedMeters: x.distance_m,
        doneSeconds: x.done_seconds, doneMeters: x.done_meters, strength: x.strength_log,
      });
      return a ? [a] : [];
    });
  });
}

/**
 * D-238 · Score d’endurance, calculé à la lecture sur un an de séances publiées (rien n’est enregistré).
 * Même contrôle que les statistiques : coach affecté ou élève lui-même.
 */
export async function athleteScore(userId: string, wid: string, aid: string, today: LocalDate): Promise<EnduranceScore | null> {
  return commandAs(userId, async (tx) => {
    const ok = await tx.query<{ ok: boolean }>('select (private.assigned($1, $2) or private.own_athlete($1, $2)) as ok', [wid, aid]);
    if (!ok.rows[0]?.ok) return null;
    const rows = await tx.query<{
      local_date: string; sport_code: Sport; canceled: boolean; duration_seconds: number | null; state: ResultState | null; done_seconds: number | null;
      difficulties: Difficulty[] | null; readiness: Readiness | null;
    }>(
      `select to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sport_code, r.canceled, r.duration_seconds,
              res.state, res.duration_seconds as done_seconds, f.difficulties, f.readiness
       from public.workouts w
       join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.published_revision
       left join public.workout_results res on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
       left join public.feedbacks f on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
       where w.workspace_id = $1 and w.athlete_id = $2 and w.published_revision is not null and not r.canceled
         and r.local_date between $3::date and $4::date`,
      [wid, aid, addDays(weekStart(today), -7 * SCORE_HISTORY_WEEKS), addDays(weekStart(today), 6)],
    );
    return enduranceScore(rows.rows.map((x) => ({
      localDate: x.local_date, sport: x.sport_code, canceled: x.canceled, plannedSeconds: x.duration_seconds, state: x.state, doneSeconds: x.done_seconds,
      difficulties: x.difficulties ?? [], readiness: x.readiness,
    })), today);
  });
}
