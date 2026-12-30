import { cache } from 'react';
import { cardProfile, overviewMinutes, workoutStatus, type Block, type Change, type ActivityFormat, type ActivityLap, type Difficulty, type FeedbackActivity, type Readiness, type ResultState, type Sport, type WorkoutStatus , type StrengthEntry, type WodScore } from '@coachos/domain';
import { readAs, type Tx } from '../db/client';

// Lectures du coach, toutes sous RLS (affectation active obligatoire).

export interface RosterAthlete {
  id: string;
  displayName: string;
  timeZone: string;
  state: 'invited' | 'active' | 'archived';
  openReviews: number;
}

export async function listAssignedAthletes(userId: string, wid: string): Promise<RosterAthlete[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ id: string; display_name: string; time_zone: string; state: RosterAthlete['state']; open_reviews: number }>(
      `select a.id, a.display_name, a.time_zone, a.state,
         (select count(*)::int from public.review_items ri
           where ri.workspace_id = a.workspace_id and ri.athlete_id = a.id and ri.state = 'open') as open_reviews
       from public.athletes a
       where a.workspace_id = $1 and a.state <> 'archived'
       order by a.display_name, a.id`,
      [wid],
    );
    return r.rows.map((x) => ({ id: x.id, displayName: x.display_name, timeZone: x.time_zone, state: x.state, openReviews: x.open_reviews }));
  });
}

/** Groupes ouverts qui ont au moins un élève suivi, pour une séance de groupe (« Pour le groupe … »). */
export async function teamsWithMembers(userId: string, wid: string): Promise<{ id: string; name: string }[]> {
  return readAs(userId, async (tx) => (await tx.query<{ id: string; name: string }>(
    `select t.id, t.name from public.teams t
     where t.workspace_id = $1 and t.archived_at is null
       and exists (select 1 from public.team_athletes ta join public.athletes a on a.workspace_id = ta.workspace_id and a.id = ta.athlete_id
                   where ta.workspace_id = t.workspace_id and ta.team_id = t.id and a.state <> 'archived')
     order by t.sort_order, t.name`, [wid])).rows);
}

export interface CoachWorkoutCard {
  id: string;
  localDate: string;
  sortOrder: number;
  sport: Sport;
  title: string;
  durationSeconds: number | null;
  /** Durée prévue en minutes : celle enregistrée, sinon celle du déroulé ; null si elle ne se calcule pas. */
  minutes: number | null;
  /** Bande de zones du déroulé, vide sans zone connue. */
  profile: [zone: number, seconds: number][];
  workingRevision: number;
  publishedRevision: number | null;
  status: WorkoutStatus;
  /** Annulée dans la version de travail. */
  canceled: boolean;
  /** Décision 2026-12-08-prevu-realise : durée et distance réalisées, pour les lire à côté du prévu. */
  feedback: { state: ResultState; reviewed: boolean; doneSeconds: number | null; doneMeters: number | null } | null;
  /** D-255 : activité ajoutée par l’élève lui-même. */
  addedByAthlete: boolean;
  /** D-258 : déplacée par l’élève, pas encore republiée par le coach. */
  movedByAthlete: boolean;
  /** Décision 2026-12-08-vue-par-eleve : l’élève a ouvert la version publiée actuelle. */
  seen: boolean;
}

/** D-257 : une course = un objectif daté de l’élève, montré sur son jour dans la semaine du coach. */
export interface RaceCard { id: string; title: string; sport: Sport; localDate: string; achieved: boolean }

/** Courses (objectifs datés, non abandonnés) entre deux dates ; droits en base (objectifs des élèves suivis). */
export async function weekRaces(userId: string, wid: string, aid: string, from: string, to: string): Promise<RaceCard[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ id: string; title: string; sport_code: Sport; local_date: string; state: string }>(
      `select id, title, sport_code, to_char(target_date, 'YYYY-MM-DD') as local_date, state
       from public.goals
       where workspace_id = $1 and athlete_id = $2 and target_date between $3::date and $4::date and state <> 'canceled'
       order by target_date, created_at`,
      [wid, aid, from, to],
    );
    return r.rows.map((g) => ({ id: g.id, title: g.title, sport: g.sport_code, localDate: g.local_date, achieved: g.state === 'achieved' }));
  });
}

/**
 * D-212 (journée réelle) : sport le plus fréquent des 10 dernières séances non annulées de l’élève, le plus récent en cas d’égalité.
 * Sert de sport proposé pour une nouvelle séance quand le bilan ne le dit pas (un cycliste sans bilan n’ouvre plus sur « Course à pied »).
 */
export async function usualSport(userId: string, wid: string, aid: string): Promise<Sport | null> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ sport_code: Sport }>(
      `select r.sport_code
       from public.workouts w
       join public.workout_revisions r
         on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
       where w.workspace_id = $1 and w.athlete_id = $2 and not r.canceled
       order by r.local_date desc, w.created_at desc, w.id desc
       limit 10`,
      [wid, aid],
    );
    return mostFrequent(r.rows.map((x) => x.sport_code));
  });
}

/** Valeur la plus fréquente ; à égalité, celle qui apparaît la première (la plus récente). */
export function mostFrequent<T>(xs: T[]): T | null {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let best: T | null = null;
  for (const x of xs) if (best === null || n.get(x)! > n.get(best)!) best = x;
  return best;
}

export async function coachWeek(userId: string, wid: string, aid: string, from: string, to: string): Promise<CoachWorkoutCard[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{
      id: string; local_date: string; sort_order: number; sport_code: Sport; title: string; duration_seconds: number | null;
      working_revision: number; published_revision: number | null; result_state: ResultState | null; reviewed_at: Date | null; canceled: boolean; added_by_athlete: boolean; moved_by_athlete: boolean; athlete_seen_revision: number | null; done_seconds: number | null; done_m: number | string | null; intervals: Block[] | null;
    }>(
      `select w.id, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sort_order, r.sport_code, r.title, r.duration_seconds, r.canceled, r.intervals,
              w.working_revision, w.published_revision, res.state as result_state, f.reviewed_at, w.added_by_athlete, w.moved_by_athlete, w.athlete_seen_revision,
              res.duration_seconds as done_seconds, res.distance_m as done_m
       from public.workouts w
       join public.workout_revisions r
         on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
       left join public.workout_results res
         on res.workspace_id = w.workspace_id and res.athlete_id = w.athlete_id and res.workout_id = w.id
       left join public.feedbacks f
         on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
       where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date between $3::date and $4::date
       order by r.local_date, r.sort_order, w.created_at, w.id`,
      [wid, aid, from, to],
    );
    return r.rows.map((x) => ({ ...x, blocks: Array.isArray(x.intervals) ? x.intervals : [] })).map((x) => ({
      id: x.id,
      localDate: x.local_date,
      sortOrder: x.sort_order,
      sport: x.sport_code,
      title: x.title,
      durationSeconds: x.duration_seconds,
      minutes: overviewMinutes({ durationSeconds: x.duration_seconds, blocks: x.blocks, sport: x.sport_code }),
      profile: cardProfile(x.blocks, x.sport_code),
      workingRevision: x.working_revision,
      publishedRevision: x.published_revision,
      status: workoutStatus(x.working_revision, x.published_revision),
      canceled: x.canceled,
      feedback: x.result_state ? { state: x.result_state, reviewed: x.reviewed_at !== null, doneSeconds: x.done_seconds, doneMeters: x.done_m === null ? null : Number(x.done_m) } : null,
      addedByAthlete: x.added_by_athlete,
      movedByAthlete: x.moved_by_athlete && x.working_revision === x.published_revision,
      seen: x.published_revision !== null && (x.athlete_seen_revision ?? 0) >= x.published_revision,
    }));
  });
}

/** D-269 : une séance qui attend sa publication (brouillon, modification ou annulation pas encore vue par l’élève). */
export interface DraftToPublish { id: string; revision: number; title: string; localDate: string; changed: boolean; canceled: boolean }

/**
 * D-269 : tout ce qui attend d’être publié pour un élève à partir d’une date (« tout le programme »), dans l’ordre des jours.
 * Comme au calendrier, une séance annulée jamais publiée n’a rien à montrer. Droits en base (séances des élèves suivis).
 */
export async function athleteDraftsFrom(userId: string, wid: string, aid: string, from: string, limit = 400): Promise<DraftToPublish[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ id: string; working_revision: number; published_revision: number | null; title: string; local_date: string; canceled: boolean }>(
      `select w.id, w.working_revision, w.published_revision, r.title, to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.canceled
       from public.workouts w
       join public.workout_revisions r
         on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
       where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date >= $3::date
         and w.published_revision is distinct from w.working_revision
         and not (r.canceled and w.published_revision is null)
       order by r.local_date, r.sort_order, w.created_at, w.id
       limit $4`,
      [wid, aid, from, limit],
    );
    return r.rows.map((x) => ({
      id: x.id, revision: x.working_revision, title: x.title, localDate: x.local_date,
      changed: x.published_revision !== null, canceled: x.canceled,
    }));
  });
}

export interface RevisionView {
  number: number;
  localDate: string;
  timeZone: string;
  sport: Sport;
  title: string;
  instructions: string;
  durationSeconds: number | null;
  distanceM: number | null;
  canceled: boolean;
  intervals: Block[];
}

const revisionColumns = `number, to_char(local_date, 'YYYY-MM-DD') as local_date, time_zone, sport_code, title, instructions,
  duration_seconds, distance_m, canceled, intervals`;

type RevisionRow = {
  number: number; local_date: string; time_zone: string; sport_code: Sport; title: string; instructions: string;
  duration_seconds: number | null; distance_m: number | null; canceled: boolean; intervals: Block[] | null;
};

export const toRevision = (x: RevisionRow): RevisionView => ({
  number: x.number,
  localDate: x.local_date,
  timeZone: x.time_zone,
  sport: x.sport_code,
  title: x.title,
  instructions: x.instructions,
  durationSeconds: x.duration_seconds,
  distanceM: x.distance_m,
  canceled: x.canceled,
  intervals: Array.isArray(x.intervals) ? x.intervals : [],
});

export interface FeedbackView {
  id: string;
  revision: number;
  observedRevision: number;
  state: ResultState;
  durationSeconds: number | null;
  distanceM: number | null;
  rpe: number | null;
  comment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  overallFeeling: number | null;
  /** D-088 : « à 100 % en ce moment ? » ; null = pas répondu. */
  readiness: Readiness | null;
  /** D-090 : chrono du test saisi par l’élève. */
  testSeconds: number | null;
  /** D-263 : distance du test de 6 minutes, puissance du test de 20 minutes, temps du 200 m après le 400 m. */
  testMeters: number | null; testWatts: number | null; testSeconds200: number | null;
  difficulties: Difficulty[];
  changes: Change[];
  actualSport: Sport | null;
  repeatsDone: number[];
  /** D-096 (M4) : séries et charges réalisées. */
  strengthLog: StrengthEntry[];
  /** Score d’une séance chronométrée (AMRAP, For time). */
  wodScore: WodScore | null;
  /** Mesures lues dans un fichier de montre (D-048) ; null = saisies à la main. */
  measureFile: ActivityFormat | null;
  /** Activités de la montre rattachées (CE-X-03, D-064), dans l’ordre de début. */
  activities: FeedbackActivity[];
}

export interface CoachWorkoutDetail {
  id: string;
  athlete: { id: string; displayName: string; timeZone: string; joined: boolean };
  status: WorkoutStatus;
  working: RevisionView;
  published: RevisionView | null;
  feedback: FeedbackView | null;
  reviewItemId: string | null;
  /** D-255 : séance faite par l’élève hors programme (décision 2026-12-10-seance-libre-rapide : « Hors programme »). */
  addedByAthlete: boolean;
}

export async function coachWorkout(userId: string, wid: string, aid: string, sid: string): Promise<CoachWorkoutDetail | null> {
  return readAs(userId, async (tx) => {
    const w = await tx.query<{ working_revision: number; published_revision: number | null; display_name: string; time_zone: string; added_by_athlete: boolean; state: string }>(
      `select w.working_revision, w.published_revision, a.display_name, a.time_zone, w.added_by_athlete, a.state
       from public.workouts w join public.athletes a on a.workspace_id = w.workspace_id and a.id = w.athlete_id
       where w.workspace_id = $1 and w.athlete_id = $2 and w.id = $3`,
      [wid, aid, sid],
    );
    const head = w.rows[0];
    if (!head) return null;
    const revs = await tx.query<RevisionRow>(
      `select ${revisionColumns} from public.workout_revisions
       where workspace_id = $1 and athlete_id = $2 and workout_id = $3 and number = any($4::int[])`,
      [wid, aid, sid, [head.working_revision, head.published_revision ?? head.working_revision]],
    );
    const byNumber = new Map(revs.rows.map((x) => [x.number, toRevision(x)]));
    const feedback = await readFeedback(tx, wid, aid, sid);
    const item = feedback
      ? await tx.query<{ id: string }>(
          `select id from public.review_items where workspace_id = $1 and athlete_id = $2 and kind = 'feedback' and source_ref = $3`,
          [wid, aid, feedback.id],
        )
      : null;
    return {
      id: sid,
      athlete: { id: aid, displayName: head.display_name, timeZone: head.time_zone, joined: head.state === 'active' },
      status: workoutStatus(head.working_revision, head.published_revision),
      working: byNumber.get(head.working_revision)!,
      published: head.published_revision === null ? null : byNumber.get(head.published_revision)!,
      feedback,
      reviewItemId: item?.rows[0]?.id ?? null,
      addedByAthlete: Boolean(head.added_by_athlete),
    };
  });
}

export async function readFeedback(
  tx: Tx,
  wid: string,
  aid: string,
  sid: string,
): Promise<FeedbackView | null> {
  const r = await tx.query<{
    id: string; revision: number; workout_revision: number; state: ResultState; duration_seconds: number | null;
    distance_m: number | null; rpe: number | null; comment: string | null; reviewed_at: Date | null; created_at: Date;
    overall_feeling: number | null; difficulties: Difficulty[] | null; readiness: Readiness | null; test_seconds: number | null;
    test_meters: number | null; test_watts: number | null; test_seconds_200: number | null;
    changes: Change[] | null; actual_sport: Sport | null; repeats_done: number[] | null; measure_file: ActivityFormat | null; strength_log: StrengthEntry[] | null; wod_score: WodScore | null;
  }>(
    `select f.id, f.revision, res.workout_revision, res.state, res.duration_seconds, res.distance_m, f.rpe, f.comment,
            f.reviewed_at, f.created_at, f.overall_feeling, f.difficulties, f.changes, f.actual_sport, f.repeats_done, res.measure_file, f.readiness, f.test_seconds, f.test_meters, f.test_watts, f.test_seconds_200, f.strength_log, f.wod_score
     from public.workout_results res
     join public.feedbacks f on f.workspace_id = res.workspace_id and f.athlete_id = res.athlete_id and f.result_id = res.id
     where res.workspace_id = $1 and res.athlete_id = $2 and res.workout_id = $3`,
    [wid, aid, sid],
  );
  const x = r.rows[0];
  if (!x) return null;
  const acts = await tx.query<{ format: ActivityFormat; sport_code: Sport | null; started_at: Date | null; duration_seconds: number | null; distance_m: number | null; elevation_m: number | null; external_id: string | null; laps: ActivityLap[] | null }>(
    `select format, sport_code, started_at, duration_seconds, distance_m, elevation_m, external_id, laps from public.workout_activities
     where workspace_id = $1 and athlete_id = $2 and workout_id = $3 order by started_at nulls last, created_at`,
    [wid, aid, sid],
  );
  return {
    activities: acts.rows.map((a) => ({
      format: a.format, sport: a.sport_code, startedAt: a.started_at ? new Date(a.started_at).toISOString() : null, seconds: a.duration_seconds, distanceM: a.distance_m,
      elevationM: a.elevation_m, externalId: a.external_id, laps: Array.isArray(a.laps) ? a.laps : [],
    })),
    id: x.id,
    revision: x.revision,
    observedRevision: x.workout_revision,
    state: x.state,
    durationSeconds: x.duration_seconds,
    distanceM: x.distance_m,
    rpe: x.rpe,
    comment: x.comment,
    reviewedAt: x.reviewed_at?.toISOString() ?? null,
    createdAt: x.created_at.toISOString(),
    overallFeeling: x.overall_feeling,
    readiness: x.readiness,
    testSeconds: x.test_seconds,
    testMeters: x.test_meters, testWatts: x.test_watts, testSeconds200: x.test_seconds_200,
    difficulties: x.difficulties ?? [],
    changes: x.changes ?? [],
    actualSport: x.actual_sport,
    repeatsDone: (x.repeats_done ?? []).map(Number),
    strengthLog: x.strength_log ?? [],
    wodScore: x.wod_score,
    measureFile: x.measure_file,
  };
}

// ---- File de revue (X10, X11) ----

export interface ReviewRow {
  id: string;
  athleteId: string;
  athleteName: string;
  workoutId: string | null;
  title: string | null;
  localDate: string | null;
  resultState: ResultState | null;
  rpe: number | null;
  hasComment: boolean;
  createdAt: string;
  /** Groupes de l’élève (filtre de la file, C09-08). */
  teamIds: string[];
  /** Reporté jusqu’à cette date (D-082) ; null dans la file active. */
  snoozedUntil: string | null;
  /** D-088 : réponse à « à 100 % en ce moment ? ». */
  readiness: Readiness | null;
  /** Version du retour lue, exigée pour le marquer traité (bilan produit : traitement groupé). */
  revision: number | null;
  /** D-212 : pourquoi et ce qui a changé, lisibles dès la file (« En partie » ou « Pas faite » en un toucher). */
  difficulties: Difficulty[];
  changes: Change[];
  /** Audit UX du 13 décembre : les premiers mots de l’élève, cités tels quels sur l’Accueil. */
  excerpt: string | null;
}

/** Cas ouverts, triés par rang, échéance puis id (PRD §24). Seuls les retours sans revue (C09-01). */
export async function openReviews(userId: string, wid: string, athleteId?: string, which: 'active' | 'snoozed' = 'active'): Promise<ReviewRow[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{
      id: string; athlete_id: string; display_name: string; workout_id: string | null; title: string | null; local_date: string | null;
      state: ResultState | null; rpe: number | null; has_comment: boolean; created_at: Date; team_ids: string[] | null; snoozed_until: Date | null; readiness: Readiness | null; revision: number | null;
      difficulties: Difficulty[] | null; changes: Change[] | null; excerpt: string | null;
    }>(
      `select ri.id, ri.athlete_id, a.display_name, res.workout_id, rev.title, to_char(rev.local_date, 'YYYY-MM-DD') as local_date,
              res.state, f.rpe, (f.comment is not null) as has_comment, left(f.comment, 160) as excerpt, ri.created_at, f.readiness, f.revision, f.difficulties, f.changes,
              (select array_agg(ta.team_id) from public.team_athletes ta where ta.workspace_id = ri.workspace_id and ta.athlete_id = ri.athlete_id) as team_ids,
              case when ri.state = 'snoozed' and ri.due_at > now() then ri.due_at end as snoozed_until
       from public.review_items ri
       join public.athletes a on a.workspace_id = ri.workspace_id and a.id = ri.athlete_id
       left join public.feedbacks f on f.workspace_id = ri.workspace_id and f.athlete_id = ri.athlete_id and f.id = ri.source_ref
       left join public.workout_results res on res.workspace_id = f.workspace_id and res.athlete_id = f.athlete_id and res.id = f.result_id
       left join public.workout_revisions rev on rev.workspace_id = res.workspace_id and rev.athlete_id = res.athlete_id
            and rev.workout_id = res.workout_id and rev.number = res.workout_revision
       where ri.workspace_id = $1 and ri.kind = 'feedback' and f.reviewed_at is null and a.state <> 'archived'
         and ($2::uuid is null or ri.athlete_id = $2::uuid)
         -- D-082 : un cas reporté revient seul dans la file à sa date.
         and (case when $3 = 'snoozed' then ri.state = 'snoozed' and ri.due_at > now()
                   else ri.state = 'open' or (ri.state = 'snoozed' and ri.due_at <= now()) end)
       order by ri.rank, coalesce(ri.due_at, ri.created_at), ri.id`,
      [wid, athleteId ?? null, which],
    );
    return r.rows.map((x) => ({
      id: x.id,
      athleteId: x.athlete_id,
      athleteName: x.display_name,
      workoutId: x.workout_id,
      title: x.title,
      localDate: x.local_date,
      resultState: x.state,
      rpe: x.rpe,
      hasComment: x.has_comment,
      createdAt: x.created_at.toISOString(),
      teamIds: x.team_ids ?? [],
      snoozedUntil: x.snoozed_until ? x.snoozed_until.toISOString() : null,
      readiness: x.readiness,
      revision: x.revision,
      difficulties: x.difficulties ?? [],
      changes: x.changes ?? [],
      excerpt: x.excerpt,
    }));
  });
}

async function openReviewCountUncached(userId: string, wid: string): Promise<number> {
  return (await openReviews(userId, wid)).length;
}

/** D-272 · Retours à traiter par élève, pour la boîte « Messages » : combien, et le titre du premier de la file. */
export async function pendingReviewsByAthlete(userId: string, wid: string): Promise<{ total: number; byAthlete: Map<string, { count: number; title: string | null }> }> {
  const all = await openReviews(userId, wid);
  const byAthlete = new Map<string, { count: number; title: string | null }>();
  for (const r of all) { const x = byAthlete.get(r.athleteId); if (x) x.count += 1; else byAthlete.set(r.athleteId, { count: 1, title: r.title ?? null }); }
  return { total: all.length, byAthlete };
}

export interface ReviewDetail {
  id: string;
  state: 'open' | 'snoozed' | 'done';
  athleteId: string;
  athleteName: string;
  workoutId: string | null;
  snoozedUntil: string | null;
}

/** Résout un cas vers sa source. null = cas non visible (404 uniforme). */
export async function reviewItem(userId: string, wid: string, rid: string): Promise<ReviewDetail | null> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ id: string; state: ReviewDetail['state']; athlete_id: string; display_name: string; workout_id: string | null; due_at: Date | null }>(
      `select ri.id, ri.state, ri.athlete_id, a.display_name, res.workout_id, ri.due_at
       from public.review_items ri
       join public.athletes a on a.workspace_id = ri.workspace_id and a.id = ri.athlete_id
       left join public.feedbacks f on f.workspace_id = ri.workspace_id and f.athlete_id = ri.athlete_id and f.id = ri.source_ref
       left join public.workout_results res on res.workspace_id = f.workspace_id and res.athlete_id = f.athlete_id and res.id = f.result_id
       where ri.workspace_id = $1 and ri.id = $2`,
      [wid, rid],
    );
    const x = r.rows[0];
    return x ? { id: x.id, state: x.state, athleteId: x.athlete_id, athleteName: x.display_name, workoutId: x.workout_id,
      snoozedUntil: x.state === 'snoozed' && x.due_at && x.due_at.getTime() > Date.now() ? x.due_at.toISOString() : null } : null;
  });
}

/** Révision observée par l’athlète au moment du retour (peut différer de la version publiée actuelle). */
export async function revisionByNumber(userId: string, wid: string, aid: string, sid: string, n: number): Promise<RevisionView | null> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<RevisionRow>(
      `select ${revisionColumns} from public.workout_revisions where workspace_id = $1 and athlete_id = $2 and workout_id = $3 and number = $4`,
      [wid, aid, sid, n],
    );
    return r.rows[0] ? toRevision(r.rows[0]) : null;
  });
}

export interface FirstSteps { published: boolean; reviewed: boolean }

/** D-169 : premiers pas d’un nouveau coach — une séance publiée, un retour traité. Lecture sous RLS. */
export async function firstSteps(userId: string, wid: string): Promise<FirstSteps> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<FirstSteps>(
      `select exists(select 1 from public.workouts where workspace_id = $1 and published_revision is not null) as published,
              exists(select 1 from public.feedbacks where workspace_id = $1 and reviewed_at is not null) as reviewed`,
      [wid],
    );
    return r.rows[0] ?? { published: false, reviewed: false };
  });
}

/** Bilan produit · élèves retirés de l’espace (archivés), pour les rétablir ; réservé au propriétaire. */
export async function archivedAthletes(userId: string, wid: string): Promise<{ id: string; name: string }[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ id: string; display_name: string }>(
      `select a.id, a.display_name from public.athletes a
       where a.workspace_id = $1 and a.state = 'archived' and private.current_owner($1)
       order by a.display_name, a.id`,
      [wid],
    );
    return r.rows.map((x) => ({ id: x.id, name: x.display_name }));
  });
}

/** Vitesse : lu une seule fois par rendu, même si le cadre et la page le demandent tous deux (React cache, propre à chaque requête). */
export const openReviewCount = cache(openReviewCountUncached);
