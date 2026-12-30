import { workoutStatus, type Block, type OverviewSession, type ResultState, type Sport, type WorkoutStatus } from '@coachos/domain';
import { readAs } from '../db/client';

/** Une séance du programme, version de travail du coach, avec son déroulé (décision 2026-12-30-programme-vue-ensemble). */
export interface ProgramSession extends OverviewSession {
  title: string;
  status: WorkoutStatus;
  instructions: string | null;
  result: ResultState | null;
  doneSeconds: number | null;
}

/** Au-delà, la page dit qu’elle s’arrête là ; un an passé et un an à venir à 6 séances par semaine tiennent dedans. */
export const PROGRAM_SESSIONS_MAX = 700;

/**
 * Toutes les séances d’un élève entre deux dates, dans l’ordre des jours. Droits en base (RLS) : un coach ne lit que ses
 * élèves suivis ; un élève ne lit jamais une version de travail. Les séances annulées ne comptent pas dans le programme.
 */
export async function programSessions(userId: string, wid: string, aid: string, from: string, to: string): Promise<{ sessions: ProgramSession[]; earlier: boolean }> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{
      id: string; local_date: string; sport_code: Sport; title: string; duration_seconds: number | null; intervals: unknown; instructions: string | null;
      working_revision: number; published_revision: number | null; result_state: ResultState | null; done_seconds: number | null;
    }>(
      `select w.id, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sport_code, r.title, r.duration_seconds, r.intervals, r.instructions,
              w.working_revision, w.published_revision, res.state as result_state, res.duration_seconds as done_seconds
       from public.workouts w
       join public.workout_revisions r
         on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
       left join public.workout_results res
         on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
       where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date between $3::date and $4::date and not r.canceled
       order by r.local_date, r.sort_order, w.created_at, w.id
       limit $5`,
      [wid, aid, from, to, PROGRAM_SESSIONS_MAX],
    );
    // Y a-t-il des séances avant la période affichée ? (« Voir les semaines d’avant »)
    const e = await tx.query<{ earlier: boolean }>(
      `select exists (
         select 1 from public.workouts w
         join public.workout_revisions r
           on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
         where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date < $3::date and not r.canceled) as earlier`,
      [wid, aid, from],
    );
    const sessions = r.rows.map((x) => ({
      id: x.id, localDate: x.local_date, sport: x.sport_code, title: x.title, durationSeconds: x.duration_seconds,
      blocks: (Array.isArray(x.intervals) ? x.intervals : []) as Block[], instructions: x.instructions,
      status: workoutStatus(x.working_revision, x.published_revision), published: x.working_revision === x.published_revision,
      result: x.result_state, done: x.result_state === 'completed' || x.result_state === 'partial', doneSeconds: x.done_seconds,
    }));
    return { sessions, earlier: e.rows[0]?.earlier ?? false };
  });
}
