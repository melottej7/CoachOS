import { addDays, athleteReferencesSchema, deduceVma, parseWith, todayIn, type Level, type LocalDate, type ReferenceDetails, type ReferenceSource, type References, type RunDone, type Sport, type VmaDeduction } from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { readAthleteProfile } from './athlete-profile';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { readPerformances } from './performances';

// Repères d’entraînement (CE-B-03, D-029) : le coach affecté les fixe, l’athlète les lit.

export interface AthleteReferences extends References {
  revision: number;
  updatedAt: string;
}

type Row = { vma_kmh: string | number | null; ftp_w: number | null; css_sec_per_100: number | null; revision: number; updated_at: Date };
const toRefs = (r: Row): AthleteReferences => ({
  vmaKmh: r.vma_kmh === null ? null : Number(r.vma_kmh),
  ftpW: r.ftp_w === null ? null : Number(r.ftp_w),
  cssSecPer100: r.css_sec_per_100 === null ? null : Number(r.css_sec_per_100),
  revision: r.revision,
  updatedAt: new Date(r.updated_at).toISOString(),
});

async function requireAssignedCoach(tx: Tx, wid: string, aid: string) {
  const r = await tx.query<{ ok: boolean; state: string | null }>(
    `select private.assigned($1, $2) as ok,
            (select state from public.athletes where workspace_id = $1 and id = $2) as state`,
    [wid, aid],
  );
  const row = r.rows[0];
  if (!row?.ok || row.state === 'archived') throw notVisible();
}

/** saveAthleteReferences · C : le coach affecté fixe les repères de l’athlète. */
export async function saveAthleteReferences(
  meta: { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; athleteId: string },
  body: unknown,
): Promise<StoredResponse> {
  const parsed = parseWith(athleteReferencesSchema, body);
  if (!parsed.ok) throw invalid(parsed.fields);
  const { workspaceId: wid, athleteId: aid } = meta;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssignedCoach(tx, wid, aid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'athlete.references', key: meta.idempotencyKey, body }, async () => {
      // D-263 : un repère qui change prend l’origine donnée (coach par défaut) et la date de sa mesure ; les autres gardent les leurs.
      const tz = await tx.query<{ time_zone: string }>('select time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, aid]);
      const on = parsed.value.measuredOn ?? todayIn(tz.rows[0]?.time_zone ?? 'Europe/Brussels');
      const origin: ReferenceSource = parsed.value.origin ?? 'coach';
      // D-270 : la justification suit la VMA (« 10 km en 45:00 le 1 déc. ») ; une VMA changée sans justification l’efface.
      const basis = parsed.value.basis ?? null;
      const r = await tx.query<Row>(
        `insert into public.athlete_references(workspace_id, athlete_id, vma_kmh, ftp_w, css_sec_per_100, updated_by,
           vma_source, vma_on, ftp_source, ftp_on, css_source, css_on, vma_basis)
         values ($1, $2, $3::numeric, $5::smallint, $7::smallint, auth.uid(),
           case when $3::numeric is null then null else $8 end, case when $3::numeric is null then null else $9::date end,
           case when $5::smallint is null then null else $8 end, case when $5::smallint is null then null else $9::date end,
           case when $7::smallint is null then null else $8 end, case when $7::smallint is null then null else $9::date end,
           case when $3::numeric is null then null else $10::text end)
         on conflict (workspace_id, athlete_id) do update set
           vma_kmh = excluded.vma_kmh,
           ftp_w = case when $4::boolean then excluded.ftp_w else public.athlete_references.ftp_w end,
           css_sec_per_100 = case when $6::boolean then excluded.css_sec_per_100 else public.athlete_references.css_sec_per_100 end,
           vma_source = case when excluded.vma_kmh is not distinct from public.athlete_references.vma_kmh then public.athlete_references.vma_source else excluded.vma_source end,
           vma_on = case when excluded.vma_kmh is not distinct from public.athlete_references.vma_kmh then public.athlete_references.vma_on else excluded.vma_on end,
           vma_basis = case when excluded.vma_kmh is not distinct from public.athlete_references.vma_kmh then public.athlete_references.vma_basis else excluded.vma_basis end,
           ftp_source = case when not $4::boolean or excluded.ftp_w is not distinct from public.athlete_references.ftp_w then public.athlete_references.ftp_source else excluded.ftp_source end,
           ftp_on = case when not $4::boolean or excluded.ftp_w is not distinct from public.athlete_references.ftp_w then public.athlete_references.ftp_on else excluded.ftp_on end,
           css_source = case when not $6::boolean or excluded.css_sec_per_100 is not distinct from public.athlete_references.css_sec_per_100 then public.athlete_references.css_source else excluded.css_source end,
           css_on = case when not $6::boolean or excluded.css_sec_per_100 is not distinct from public.athlete_references.css_sec_per_100 then public.athlete_references.css_on else excluded.css_on end,
           updated_by = excluded.updated_by,
           revision = public.athlete_references.revision + 1, updated_at = now()
         returning vma_kmh, ftp_w, css_sec_per_100, revision, updated_at`,
        [wid, aid, parsed.value.vmaKmh, parsed.value.ftpW !== undefined, parsed.value.ftpW ?? null, parsed.value.cssSecPer100 !== undefined, parsed.value.cssSecPer100 ?? null, origin, on, basis],
      );
      await audit(tx, wid, meta.actorId, 'athlete.references', aid, meta.requestId);
      return { status: 200, body: { item: toRefs(r.rows[0]!) } };
    });
  });
}

/** Lecture sous RLS : coach affecté ou athlète du dossier. Repères vides si absents ou non visibles. */
export async function readAthleteReferences(userId: string, wid: string, aid: string): Promise<References> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<Row>(`select vma_kmh, ftp_w, css_sec_per_100, revision, updated_at from public.athlete_references where workspace_id = $1 and athlete_id = $2`, [wid, aid]);
    if (!r.rows[0]) return { vmaKmh: null, ftpW: null, cssSecPer100: null };
    const x = toRefs(r.rows[0]);
    return { vmaKmh: x.vmaKmh, ftpW: x.ftpW ?? null, cssSecPer100: x.cssSecPer100 ?? null };
  });
}

/** D-263 : repères avec leur origine et la date de leur mesure (coach affecté ou athlète du dossier, sous RLS). */
export async function readAthleteReferenceDetails(userId: string, wid: string, aid: string): Promise<ReferenceDetails> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ vma_kmh: string | number | null; ftp_w: number | null; css_sec_per_100: number | null;
      vma_source: ReferenceSource | null; vma_on: string | null; vma_basis: string | null; ftp_source: ReferenceSource | null; ftp_on: string | null; css_source: ReferenceSource | null; css_on: string | null }>(
      `select vma_kmh, ftp_w, css_sec_per_100, vma_source, to_char(vma_on, 'YYYY-MM-DD') as vma_on, vma_basis, ftp_source, to_char(ftp_on, 'YYYY-MM-DD') as ftp_on,
              css_source, to_char(css_on, 'YYYY-MM-DD') as css_on
         from public.athlete_references where workspace_id = $1 and athlete_id = $2`, [wid, aid]);
    const x = r.rows[0];
    const none = { source: null, on: null };
    if (!x) return { vmaKmh: null, ftpW: null, cssSecPer100: null, vma: none, ftp: none, css: none };
    return {
      vmaKmh: x.vma_kmh === null ? null : Number(x.vma_kmh), ftpW: x.ftp_w === null ? null : Number(x.ftp_w), cssSecPer100: x.css_sec_per_100 === null ? null : Number(x.css_sec_per_100),
      vma: { source: x.vma_source, on: x.vma_on, basis: x.vma_basis }, ftp: { source: x.ftp_source, on: x.ftp_on }, css: { source: x.css_source, on: x.css_on },
    };
  });
}

/** D-263 : sport principal et niveau pour « Mes zones » : le niveau confirmé par le coach, sinon celui déclaré au bilan. */
export async function readZoneLevel(userId: string, wid: string, aid: string): Promise<{ sport: Sport | null; level: Level | null; confirmed: boolean }> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<{ sport_code: Sport; level: Level; confirmed: Level | null }>(
      `select p.sport_code, p.level, l.level as confirmed from public.athlete_profiles p
         left join public.athlete_sport_levels l on l.workspace_id = p.workspace_id and l.athlete_id = p.athlete_id and l.sport_code = p.sport_code
        where p.workspace_id = $1 and p.athlete_id = $2`, [wid, aid]);
    const x = r.rows[0];
    return x ? { sport: x.sport_code, level: x.confirmed ?? x.level, confirmed: x.confirmed !== null } : { sport: null, level: null, confirmed: false };
  });
}


/** D-266 : sorties de course réalisées depuis 4 mois, avec durée et distance dites dans le retour (sous RLS). D-270 : et leur titre. */
export async function readRunsDone(userId: string, wid: string, aid: string): Promise<{ runs: RunDone[]; today: LocalDate }> {
  return readAs(userId, async (tx) => {
    const tz = await tx.query<{ time_zone: string }>('select time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, aid]);
    const today = todayIn(tz.rows[0]?.time_zone ?? 'Europe/Brussels');
    const r = await tx.query<{ m: number; s: number; day: string; title: string }>(
      `select res.distance_m as m, res.duration_seconds as s, to_char(rv.local_date, 'YYYY-MM-DD') as day, rv.title
         from public.workout_results res
         join public.workout_revisions rv on rv.workspace_id = res.workspace_id and rv.athlete_id = res.athlete_id
          and rv.workout_id = res.workout_id and rv.number = res.workout_revision
        where res.workspace_id = $1 and res.athlete_id = $2 and res.state in ('completed', 'partial')
          and res.distance_m is not null and res.duration_seconds is not null
          and rv.sport_code in ('running', 'trail') and rv.local_date >= $3::date`,
      [wid, aid, addDays(today, -120)],
    );
    return { runs: r.rows.map((x) => ({ meters: Number(x.m), seconds: Number(x.s), on: x.day, title: x.title })), today };
  });
}

/**
 * D-266 · Repères pour estimer durée et distance d’une séance : la VMA fixée, sinon déduite de ce que l’élève a transmis
 * (résultat, bilan, sorties réalisées). `refs` reste la référence des allures cibles. Jamais envoyé à l’IA (les sorties
 * peuvent venir de Strava).
 */
export async function readEstimateReferences(userId: string, wid: string, aid: string): Promise<{ refs: References; estimate: References; vma: VmaDeduction | null }> {
  const none: References = { vmaKmh: null, ftpW: null, cssSecPer100: null };
  const [refs, profile, perfs, done] = await Promise.all([
    readAthleteReferences(userId, wid, aid).catch(() => none),
    readAthleteProfile(userId, wid, aid).catch(() => null),
    readPerformances(userId, wid, aid).catch(() => []),
    readRunsDone(userId, wid, aid).catch(() => ({ runs: [], today: todayIn('Europe/Brussels') })),
  ]);
  const vma = deduceVma({ fixed: refs.vmaKmh, performances: perfs, bilan: profile, runs: done.runs, today: done.today });
  return { refs, estimate: { ...refs, vmaKmh: vma?.vmaKmh ?? null }, vma };
}
