import { athleteReferencesSchema, parseWith, todayIn, type Level, type ReferenceDetails, type ReferenceSource, type References, type Sport } from '@coachos/domain';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';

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
      const r = await tx.query<Row>(
        `insert into public.athlete_references(workspace_id, athlete_id, vma_kmh, ftp_w, css_sec_per_100, updated_by,
           vma_source, vma_on, ftp_source, ftp_on, css_source, css_on)
         values ($1, $2, $3::numeric, $5::smallint, $7::smallint, auth.uid(),
           case when $3::numeric is null then null else $8 end, case when $3::numeric is null then null else $9::date end,
           case when $5::smallint is null then null else $8 end, case when $5::smallint is null then null else $9::date end,
           case when $7::smallint is null then null else $8 end, case when $7::smallint is null then null else $9::date end)
         on conflict (workspace_id, athlete_id) do update set
           vma_kmh = excluded.vma_kmh,
           ftp_w = case when $4::boolean then excluded.ftp_w else public.athlete_references.ftp_w end,
           css_sec_per_100 = case when $6::boolean then excluded.css_sec_per_100 else public.athlete_references.css_sec_per_100 end,
           vma_source = case when excluded.vma_kmh is not distinct from public.athlete_references.vma_kmh then public.athlete_references.vma_source else excluded.vma_source end,
           vma_on = case when excluded.vma_kmh is not distinct from public.athlete_references.vma_kmh then public.athlete_references.vma_on else excluded.vma_on end,
           ftp_source = case when not $4::boolean or excluded.ftp_w is not distinct from public.athlete_references.ftp_w then public.athlete_references.ftp_source else excluded.ftp_source end,
           ftp_on = case when not $4::boolean or excluded.ftp_w is not distinct from public.athlete_references.ftp_w then public.athlete_references.ftp_on else excluded.ftp_on end,
           css_source = case when not $6::boolean or excluded.css_sec_per_100 is not distinct from public.athlete_references.css_sec_per_100 then public.athlete_references.css_source else excluded.css_source end,
           css_on = case when not $6::boolean or excluded.css_sec_per_100 is not distinct from public.athlete_references.css_sec_per_100 then public.athlete_references.css_on else excluded.css_on end,
           updated_by = excluded.updated_by,
           revision = public.athlete_references.revision + 1, updated_at = now()
         returning vma_kmh, ftp_w, css_sec_per_100, revision, updated_at`,
        [wid, aid, parsed.value.vmaKmh, parsed.value.ftpW !== undefined, parsed.value.ftpW ?? null, parsed.value.cssSecPer100 !== undefined, parsed.value.cssSecPer100 ?? null, origin, on],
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
      vma_source: ReferenceSource | null; vma_on: string | null; ftp_source: ReferenceSource | null; ftp_on: string | null; css_source: ReferenceSource | null; css_on: string | null }>(
      `select vma_kmh, ftp_w, css_sec_per_100, vma_source, to_char(vma_on, 'YYYY-MM-DD') as vma_on, ftp_source, to_char(ftp_on, 'YYYY-MM-DD') as ftp_on,
              css_source, to_char(css_on, 'YYYY-MM-DD') as css_on
         from public.athlete_references where workspace_id = $1 and athlete_id = $2`, [wid, aid]);
    const x = r.rows[0];
    const none = { source: null, on: null };
    if (!x) return { vmaKmh: null, ftpW: null, cssSecPer100: null, vma: none, ftp: none, css: none };
    return {
      vmaKmh: x.vma_kmh === null ? null : Number(x.vma_kmh), ftpW: x.ftp_w === null ? null : Number(x.ftp_w), cssSecPer100: x.css_sec_per_100 === null ? null : Number(x.css_sec_per_100),
      vma: { source: x.vma_source, on: x.vma_on }, ftp: { source: x.ftp_source, on: x.ftp_on }, css: { source: x.css_source, on: x.css_on },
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

