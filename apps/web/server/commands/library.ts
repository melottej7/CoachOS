import {
  addDays, applyWeekSchema, copyWeekSchema, importLibrarySchema, type ImportLibraryInput, importProgramSchema, type ImportProgramInput, importProgramToAthleteSchema, type ImportProgramToAthleteInput, createBlockTemplateSchema, createTemplateSchema, favoriteSchema, fouleeLibrary, type FouleeMeta, parseWith, starterLibrary, updateTemplateSchema, updateWeekTemplateSchema, weekFromAthleteSchema, weekStart,
  coachosMethodCategory, coachosProgram, coachosSession, copyCoachosProgramSchema, copyCoachosSchema, linkCatalogExercises, templateFromWorkoutSchema,
  type Block, type BlockTemplatePayload, type CoachosMeta, type LibraryCategory, type LibraryWorkout, type TemplateLevel, type WeekDay, type WeekTemplatePayload,
} from '@coachos/domain';
import { commandAs, type Tx } from '../db/client';
import { conflict, invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireAssigned, requireCoach } from './portfolio';
import { ensureCatalogExercises } from './exercises';
import { insertRevision } from './workouts';

// Bibliothèque de séances (CE-B-01, D-035) : table `templates` (kind = 'workout'), visible par son auteur.
// Charge utile : { category, workout } ; la séance n’a ni date, ni élève, ni fuseau.

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

const parse = <T>(schema: Parameters<typeof parseWith>[0], body: unknown): T => {
  const p = parseWith(schema, body);
  if (!p.ok) throw invalid(p.fields);
  return p.value as T;
};

async function insertTemplate(tx: Tx, wid: string, category: LibraryCategory, workout: LibraryWorkout, meta?: FouleeMeta | CoachosMeta, level?: TemplateLevel | null): Promise<{ id: string; revision: number }> {
  // D-214 : le niveau (Débutant, Intermédiaire, Confirmé) vit dans la charge utile ; absent = tous niveaux.
  const payload = { category, workout, ...(level ? { level } : {}), ...(meta ? { meta } : {}) };
  const r = await tx.query<{ id: string; revision: number }>(
    `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'workout', $2, $3::jsonb) returning id, revision`,
    [wid, workout.title, JSON.stringify(payload)],
  );
  return r.rows[0]!;
}

/** createTemplate · C : nouvelle séance de bibliothèque. */
export async function createTemplate(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ category: LibraryCategory; workout: LibraryWorkout; level: TemplateLevel | null }>(createTemplateSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.create', key: meta.idempotencyKey, body }, async () => {
      const t = await insertTemplate(tx, wid, v.category, v.workout, undefined, v.level);
      await audit(tx, wid, meta.actorId, 'template.create', t.id, meta.requestId);
      return { status: 201, body: t };
    });
  });
}

/** updateTemplate · C : l’auteur modifie, reclasse ou archive ; révision attendue (409 sinon). */
export async function updateTemplate(meta: Meta & { templateId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ expectedRevision: number; category?: LibraryCategory; workout?: LibraryWorkout; level?: TemplateLevel | null; archive?: boolean }>(updateTemplateSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.update', key: meta.idempotencyKey, body: { id: meta.templateId, ...v } }, async () => {
      const cur = await tx.query<{ revision: number; payload: { category: LibraryCategory; workout: LibraryWorkout; level?: TemplateLevel } }>(
        `select revision, payload from public.templates where workspace_id = $1 and id = $2 and owner_id = auth.uid() and kind = 'workout' for update`,
        [wid, meta.templateId],
      );
      const t = cur.rows[0];
      if (!t) throw notVisible();
      if (t.revision !== v.expectedRevision) throw conflict('Cette séance a été modifiée ailleurs. Recharge la page.', { revision: t.revision });
      // Les métadonnées (ex. niveaux et phases Foulée, D-068) restent avec la séance modifiée.
      const payload = { ...t.payload, category: v.category ?? t.payload.category, workout: v.workout ?? t.payload.workout };
      // D-214 : null retire le niveau ; absent, il reste.
      if (v.level !== undefined) { if (v.level) payload.level = v.level; else delete payload.level; }
      const r = await tx.query<{ id: string; revision: number }>(
        `update public.templates set title = $3, payload = $4::jsonb, archived = coalesce($5, archived), revision = revision + 1
         where workspace_id = $1 and id = $2 returning id, revision`,
        [wid, meta.templateId, payload.workout.title, JSON.stringify(payload), v.archive ?? null],
      );
      await audit(tx, wid, meta.actorId, 'template.update', meta.templateId, meta.requestId);
      return { status: 200, body: r.rows[0]! };
    });
  });
}

/** setTemplateFavorite · C (D-203) : marquer ou retirer un favori sur une séance type que le coach voit (la sienne, ou partagée). La révision ne bouge pas. */
export async function setTemplateFavorite(meta: Meta & { templateId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ favorite: boolean }>(favoriteSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.favorite', key: meta.idempotencyKey, body: { id: meta.templateId, ...v } }, async () => {
      const r = await tx.query<{ id: string; favorite: boolean }>(
        `update public.templates set favorite = $3
         where workspace_id = $1 and id = $2 and kind = 'workout' and not archived and (owner_id = auth.uid() or shared) returning id, favorite`,
        [wid, meta.templateId, v.favorite],
      );
      if (!r.rows[0]) throw notVisible();
      await audit(tx, wid, meta.actorId, 'template.favorite', meta.templateId, meta.requestId);
      return { status: 200, body: r.rows[0] };
    });
  });
}

/** addStarterLibrary · C : ajoute les séances de départ absentes (même titre = déjà là). */
export async function addStarterLibrary(meta: Meta): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.starter', key: meta.idempotencyKey, body: {} }, async () => {
      const have = new Set((await tx.query<{ title: string }>(
        `select lower(title) as title from public.templates where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and not archived`, [wid],
      )).rows.map((r) => r.title));
      let added = 0;
      for (const s of starterLibrary()) {
        if (have.has(s.workout.title.toLowerCase())) continue;
        await insertTemplate(tx, wid, s.category, s.workout);
        added++;
      }
      await audit(tx, wid, meta.actorId, 'template.starter', wid, meta.requestId);
      return { status: 200, body: { added } };
    });
  });
}

/**
 * addFouleeLibrary · C : bibliothèque Foulée (D-068), 79 familles, 324 séances par paliers, ajoutée à la bibliothèque
 * du coach qui la demande. Les séances déjà présentes (même titre) ne sont pas doublées ; rejouer ne fait rien de plus.
 */
export async function addFouleeLibrary(meta: Meta): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.foulee', key: meta.idempotencyKey, body: {} }, async () => {
      const have = new Set((await tx.query<{ title: string }>(
        `select lower(title) as title from public.templates where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and not archived`, [wid],
      )).rows.map((r) => r.title));
      let added = 0, skipped = 0, updated = 0;
      for (const s of fouleeLibrary()) {
        if (have.has(s.workout.title.toLowerCase())) {
          // Déjà là : repères complétés (meta) et note interne retirée des consignes d’un import précédent (D-077).
          await tx.query(
            `update public.templates set
               payload = jsonb_set(payload || jsonb_build_object('meta', $3::jsonb), '{workout,instructions}',
                 case when payload->'workout'->>'instructions' like 'Bibliothèque Foulée%' then 'null'::jsonb else coalesce(payload->'workout'->'instructions', 'null'::jsonb) end),
               revision = revision + 1
             where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and lower(title) = lower($2) and not archived
               and (payload->'workout'->>'instructions' like 'Bibliothèque Foulée%' or coalesce(payload->'meta'->>'source', '') = 'foulee')
               and (payload->'meta' is distinct from $3::jsonb or payload->'workout'->>'instructions' like 'Bibliothèque Foulée%')`,
            [wid, s.workout.title, JSON.stringify(s.meta)],
          );
          // D-093 : fractions courtes de Z7 à Z6, seulement si la structure est encore celle de l’import (le coach n’y a pas touché).
          if (s.previous) {
            const r = await tx.query(
              `update public.templates set payload = jsonb_set(payload, '{workout,intervals}', $4::jsonb), revision = revision + 1
               where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and lower(title) = lower($2) and not archived
                 and payload->'meta'->>'source' = 'foulee' and payload->'workout'->'intervals' = $3::jsonb`,
              [wid, s.workout.title, JSON.stringify(s.previous), JSON.stringify(s.workout.intervals)],
            );
            updated += r.affectedRows ?? 0;
          }
          skipped++; continue;
        }
        await insertTemplate(tx, wid, s.category, s.workout, s.meta);
        have.add(s.workout.title.toLowerCase());
        added++;
      }
      await audit(tx, wid, meta.actorId, 'template.foulee', wid, meta.requestId);
      return { status: 200, body: { added, skipped, updated } };
    });
  });
}

/**
 * importLibrary · C : séances de la base du coach, lues et vérifiées dans l’aperçu (D-079), ajoutées à sa bibliothèque.
 * Même titre déjà présent = gardée telle quelle (rien n’est écrasé) ; provenance « import » dans les repères.
 */
export async function importLibrary(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<ImportLibraryInput>(importLibrarySchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.import', key: meta.idempotencyKey, body: v }, async () => {
      const have = new Set((await tx.query<{ title: string }>(
        `select lower(title) as title from public.templates where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and not archived`, [wid],
      )).rows.map((r) => r.title));
      const at = new Date().toISOString();
      let added = 0, skipped = 0;
      for (const it of v.items) {
        const key = it.workout.title.toLowerCase();
        if (have.has(key)) { skipped++; continue; }
        await tx.query(
          `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'workout', $2, $3::jsonb)`,
          [wid, it.workout.title, JSON.stringify({ category: it.category, workout: it.workout, meta: { source: 'import', importedAt: at } })],
        );
        have.add(key);
        added++;
      }
      await audit(tx, wid, meta.actorId, 'template.import', wid, meta.requestId);
      return { status: 200, body: { added, skipped } };
    });
  });
}

/**
 * importProgram · C (D-085) : un ancien programme du coach, lu et vérifié dans l’aperçu, devient un programme type
 * (semaine type de plusieurs semaines, D-083). Rien n’est appliqué à un élève ; provenance « import » gardée.
 */
export async function importProgram(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<ImportProgramInput>(importProgramSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.import-program', key: meta.idempotencyKey, body: v }, async () => {
      const days = [...v.days].sort((a, b) => a.offset - b.offset);
      const t = await tx.query<{ id: string; revision: number }>(
        `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'week', $2, $3::jsonb) returning id, revision`,
        [wid, v.title, JSON.stringify({ days, weeks: v.weeks, notes: v.notes, meta: { source: 'import', importedAt: new Date().toISOString() } })],
      );
      await audit(tx, wid, meta.actorId, 'template.import-program', t.rows[0]!.id, meta.requestId);
      return { status: 201, body: { ...t.rows[0]!, sessions: days.length, weeks: v.weeks } };
    });
  });
}

/** templateFromWorkout · C : enregistre dans la bibliothèque la version de travail d’une séance d’un élève affecté. */
export async function templateFromWorkout(meta: Meta & { athleteId: string; workoutId: string }, body: unknown): Promise<StoredResponse> {
  const { category, level } = parse<{ category: LibraryCategory; level: TemplateLevel | null }>(templateFromWorkoutSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, meta.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.from-workout', key: meta.idempotencyKey, body: { sid: meta.workoutId, category, level } }, async () => {
      const r = await tx.query<{ sport_code: LibraryWorkout['sport']; title: string; instructions: string | null; duration_seconds: number | null; distance_m: number | null; intervals: LibraryWorkout['intervals'] }>(
        `select r.sport_code, r.title, nullif(r.instructions, '') as instructions, r.duration_seconds, r.distance_m, r.intervals
         from public.workouts w join public.workout_revisions r
           on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
         where w.workspace_id = $1 and w.athlete_id = $2 and w.id = $3`,
        [wid, meta.athleteId, meta.workoutId],
      );
      const x = r.rows[0];
      if (!x) throw notVisible();
      const t = await insertTemplate(tx, wid, category, {
        sport: x.sport_code, title: x.title, instructions: x.instructions, durationSeconds: x.duration_seconds, distanceM: x.distance_m, intervals: x.intervals ?? [],
      }, undefined, level);
      await audit(tx, wid, meta.actorId, 'template.from-workout', t.id, meta.requestId);
      return { status: 201, body: t };
    });
  });
}

/**
 * copyCoachosSession · C (D-214) : copie une séance CoachOS dans les séances types du coach, pour la modifier. Ses exercices
 * rejoignent la bibliothèque du coach (dessins et conseils suivent) et y sont reliés. Déjà copiée et active : rien de plus,
 * la copie existante est rendue.
 */
export async function copyCoachosSession(meta: Meta, body: unknown): Promise<StoredResponse> {
  const { sessionId } = parse<{ sessionId: string }>(copyCoachosSchema, body);
  const s = coachosSession(sessionId);
  if (!s) throw invalid([{ path: 'sessionId', rule: 'Séance CoachOS inconnue' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.coachos', key: meta.idempotencyKey, body: { sessionId } }, async () => {
      const have = await tx.query<{ id: string; revision: number }>(
        `select id, revision from public.templates where workspace_id = $1 and owner_id = auth.uid() and kind = 'workout' and not archived
           and payload->'meta'->>'source' = 'coachos' and payload->'meta'->>'session' = $2 limit 1`, [wid, s.id],
      );
      if (have.rows[0]) return { status: 200, body: { ...have.rows[0], existing: true } };
      const { items } = await ensureCatalogExercises(tx, wid, s.keys);
      const intervals = linkCatalogExercises(s.workout.intervals as Block[], new Map(items.map((i) => [i.key, i]))) as LibraryWorkout['intervals'];
      const t = await insertTemplate(tx, wid, coachosMethodCategory(s.method), { ...s.workout, intervals }, { source: 'coachos', session: s.id }, s.level);
      await audit(tx, wid, meta.actorId, 'template.coachos', t.id, meta.requestId);
      return { status: 201, body: { ...t, existing: false } };
    });
  });
}

/**
 * copyCoachosProgram · C (décision 2026-12-08-programmes-coachos) : un programme CoachOS devient une semaine type du coach
 * (kind = 'week'), ses exercices reliés à sa bibliothèque. Une seule copie active par programme : la seconde demande
 * renvoie la première. Le coach la donne ensuite à un élève comme toute semaine type, en brouillons.
 */
export async function copyCoachosProgram(meta: Meta, body: unknown): Promise<StoredResponse> {
  const { programId } = parse<{ programId: string }>(copyCoachosProgramSchema, body);
  const p = coachosProgram(programId);
  if (!p) throw invalid([{ path: 'programId', rule: 'Programme CoachOS inconnu' }]);
  const wid = meta.workspaceId;
  const offsets = p.days.map((d) => d.offset);
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.coachos-program', key: meta.idempotencyKey, body: { programId } }, async () => {
      const have = await tx.query<{ id: string; revision: number }>(
        `select id, revision from public.templates where workspace_id = $1 and owner_id = auth.uid() and kind = 'week' and not archived
           and payload->'meta'->>'source' = 'coachos' and payload->'meta'->>'program' = $2 limit 1`, [wid, p.id],
      );
      if (have.rows[0]) return { status: 200, body: { ...have.rows[0], offsets, existing: true } };
      const { items } = await ensureCatalogExercises(tx, wid, p.keys);
      const mine = new Map(items.map((i) => [i.key, i]));
      const days = p.days.map((d) => ({ ...d, workout: { ...d.workout, intervals: linkCatalogExercises(d.workout.intervals as Block[], mine) as LibraryWorkout['intervals'] } }));
      const t = await tx.query<{ id: string; revision: number }>(
        `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'week', $2, $3::jsonb) returning id, revision`,
        [wid, p.title, JSON.stringify({ days, weeks: p.weeks, notes: p.notes, meta: { source: 'coachos', program: p.id } })],
      );
      await audit(tx, wid, meta.actorId, 'template.coachos-program', t.rows[0]!.id, meta.requestId);
      return { status: 201, body: { ...t.rows[0]!, offsets, existing: false } };
    });
  });
}

// ---------- Semaines types (CE-B-02, D-051) ----------

/**
 * weekFromAthlete · C : enregistre la semaine d’un élève affecté comme semaine type (kind = 'week').
 * Chaque séance non annulée de la semaine (version de travail) devient un jour de la semaine type.
 */
export async function weekFromAthlete(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<{ athleteId: string; monday: string; title: string; weeks: number }>(weekFromAthleteSchema, body);
  if (weekStart(v.monday) !== v.monday) throw invalid([{ path: 'monday', rule: 'La semaine commence un lundi' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, v.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.week-from-athlete', key: meta.idempotencyKey, body: v }, async () => {
      const days = await weekDays(tx, wid, v.athleteId, v.monday, v.weeks);
      if (!days.length) throw invalid([{ path: 'monday', rule: v.weeks > 1 ? 'Aucune séance sur ces semaines' : 'Aucune séance cette semaine' }]);
      const t = await tx.query<{ id: string; revision: number }>(
        `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'week', $2, $3::jsonb) returning id, revision`,
        [wid, v.title, JSON.stringify({ days, weeks: v.weeks } satisfies WeekTemplatePayload)],
      );
      await audit(tx, wid, meta.actorId, 'template.week-from-athlete', t.rows[0]!.id, meta.requestId);
      return { status: 201, body: { ...t.rows[0]!, sessions: days.length } };
    });
  });
}

/** Séances non annulées d’une semaine (version de travail), en jours décalés depuis le lundi. */
export async function weekDays(tx: Tx, wid: string, aid: string, monday: string, weeks: number): Promise<WeekDay[]> {
  const r = await tx.query<{ local_date: string; sport_code: LibraryWorkout['sport']; title: string; instructions: string | null; duration_seconds: number | null; distance_m: number | null; intervals: LibraryWorkout['intervals'] }>(
    `select to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sport_code, r.title, nullif(r.instructions, '') as instructions, r.duration_seconds, r.distance_m, r.intervals
     from public.workouts w join public.workout_revisions r
       on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
     where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date between $3::date and $4::date and not r.canceled
     order by r.local_date, r.sort_order, w.created_at`,
    [wid, aid, monday, addDays(monday, weeks * 7 - 1)],
  );
  return r.rows.map((x) => ({
    offset: Math.round((Date.parse(`${x.local_date}T12:00:00Z`) - Date.parse(`${monday}T12:00:00Z`)) / 86_400_000),
    workout: { sport: x.sport_code, title: x.title, instructions: x.instructions, durationSeconds: x.duration_seconds, distanceM: x.distance_m, intervals: x.intervals ?? [] },
  }));
}

/**
 * copyWeek · C (décision 2026-12-08-audit-interface) : « Refaire la semaine passée » ou « Copier sur la semaine suivante ».
 * Un brouillon par séance non annulée de la semaine source, aux mêmes jours de la semaine cible ; rien n’est publié,
 * les séances déjà prévues ne sont pas touchées.
 */
export async function copyWeek(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ from: string; to: string }>(copyWeekSchema, body);
  if (weekStart(v.from) !== v.from) throw invalid([{ path: 'from', rule: 'La semaine commence un lundi' }]);
  if (weekStart(v.to) !== v.to) throw invalid([{ path: 'to', rule: 'La semaine commence un lundi' }]);
  if (v.from === v.to) throw invalid([{ path: 'to', rule: 'Choisis une autre semaine' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, meta.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'calendar.week-copy', key: meta.idempotencyKey, body: { aid: meta.athleteId, ...v } }, async () => {
      const a = await tx.query<{ time_zone: string; state: string }>('select time_zone, state from public.athletes where workspace_id = $1 and id = $2', [wid, meta.athleteId]);
      if (!a.rows[0] || a.rows[0].state === 'archived') throw notVisible();
      const days = await weekDays(tx, wid, meta.athleteId, v.from, 1);
      if (!days.length) throw invalid([{ path: 'from', rule: 'Aucune séance à copier cette semaine-là' }]);
      const created = await placeDays(tx, wid, meta.athleteId, a.rows[0].time_zone, v.to, { days });
      await audit(tx, wid, meta.actorId, 'calendar.week-copy', meta.athleteId, meta.requestId);
      return { status: 201, body: { created } };
    });
  });
}

/** Un brouillon par séance, à partir du lundi donné ; les consignes générales arrivent avec la première (D-091). */
export async function placeDays(tx: Tx, wid: string, aid: string, timeZone: string, monday: string, p: { days: WeekDay[]; notes?: string | null }): Promise<{ workoutId: string; localDate: string }[]> {
  const created: { workoutId: string; localDate: string }[] = [];
  const order = new Map<number, number>();
  const firstOffset = Math.min(...p.days.map((d) => d.offset));
  let notesGiven = false;
  for (const d of p.days) {
    const localDate = addDays(monday, d.offset);
    const sortOrder = order.get(d.offset) ?? 0;
    order.set(d.offset, sortOrder + 1);
    const w = await tx.query<{ id: string }>('insert into public.workouts(workspace_id, athlete_id, working_revision) values ($1, $2, 1) returning id', [wid, aid]);
    const withNotes = p.notes && !notesGiven && d.offset === firstOffset;
    if (withNotes) notesGiven = true;
    const instructions = withNotes ? [`Consignes du programme\n${p.notes}`, d.workout.instructions].filter(Boolean).join('\n\n').slice(0, 5000) : d.workout.instructions;
    await insertRevision(tx, wid, aid, w.rows[0]!.id, 1, { ...d.workout, instructions, localDate, timeZone, sortOrder });
    created.push({ workoutId: w.rows[0]!.id, localDate });
  }
  return created;
}

/**
 * importProgramToAthlete · C (D-234) : le programme lu dans l’aperçu va droit chez un élève affecté, en brouillons.
 * Rien n’est publié, aucune séance prévue n’est touchée ; `keep` garde en plus le programme type dans la bibliothèque.
 */
export async function importProgramToAthlete(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<ImportProgramToAthleteInput>(importProgramToAthleteSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, meta.athleteId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'program.import', key: meta.idempotencyKey, body: { aid: meta.athleteId, ...v } }, async () => {
      const a = await tx.query<{ time_zone: string; state: string }>('select time_zone, state from public.athletes where workspace_id = $1 and id = $2', [wid, meta.athleteId]);
      if (!a.rows[0] || a.rows[0].state === 'archived') throw notVisible();
      const days = [...v.days].sort((x, y) => x.offset - y.offset);
      let templateId: string | null = null;
      if (v.keep) {
        const t = await tx.query<{ id: string }>(
          `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'week', $2, $3::jsonb) returning id`,
          [wid, v.title, JSON.stringify({ days, weeks: v.weeks, notes: v.notes, meta: { source: 'import', importedAt: new Date().toISOString() } })],
        );
        templateId = t.rows[0]!.id;
      }
      const created = await placeDays(tx, wid, meta.athleteId, a.rows[0].time_zone, v.monday, { days, notes: v.notes });
      await audit(tx, wid, meta.actorId, 'program.import', meta.athleteId, meta.requestId);
      return { status: 201, body: { created, templateId } };
    });
  });
}

/**
 * applyWeekTemplate · C : un brouillon par séance de la semaine type, aux jours correspondants de la semaine choisie,
 * dans le fuseau de l’élève. Rien n’est publié ; les séances déjà présentes ne sont pas touchées.
 */
export async function applyWeekTemplate(meta: Meta & { templateId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ athleteId: string; monday: string }>(applyWeekSchema, body);
  if (weekStart(v.monday) !== v.monday) throw invalid([{ path: 'monday', rule: 'La semaine commence un lundi' }]);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, v.athleteId);
    const t = await tx.query<{ payload: WeekTemplatePayload; archived: boolean }>(
      `select payload, archived from public.templates where workspace_id = $1 and id = $2 and kind = 'week' and owner_id = auth.uid()`,
      [wid, meta.templateId],
    );
    const tpl = t.rows[0];
    if (!tpl) throw notVisible();
    if (tpl.archived) throw invalid([{ path: 'templateId', rule: 'Cette semaine type est archivée' }]);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.week-apply', key: meta.idempotencyKey, body: { id: meta.templateId, ...v } }, async () => {
      const a = await tx.query<{ time_zone: string; state: string }>('select time_zone, state from public.athletes where workspace_id = $1 and id = $2', [wid, v.athleteId]);
      if (!a.rows[0] || a.rows[0].state === 'archived') throw notVisible();
      const created = await placeDays(tx, wid, v.athleteId, a.rows[0].time_zone, v.monday, tpl.payload);
      await audit(tx, wid, meta.actorId, 'template.week-apply', meta.templateId, meta.requestId);
      return { status: 201, body: { created } };
    });
  });
}

/** updateWeekTemplate · C : l’auteur renomme ou archive une semaine type ; révision attendue. */
export async function updateWeekTemplate(meta: Meta & { templateId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ expectedRevision: number; title?: string; archive?: boolean }>(updateWeekTemplateSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.week-update', key: meta.idempotencyKey, body: { id: meta.templateId, ...v } }, async () => {
      const cur = await tx.query<{ revision: number }>(
        `select revision from public.templates where workspace_id = $1 and id = $2 and owner_id = auth.uid() and kind = 'week' for update`, [wid, meta.templateId],
      );
      if (!cur.rows[0]) throw notVisible();
      if (cur.rows[0].revision !== v.expectedRevision) throw conflict('Cette semaine type a été modifiée ailleurs. Recharge la page.', { revision: cur.rows[0].revision });
      const r = await tx.query<{ id: string; revision: number }>(
        `update public.templates set title = coalesce($3, title), archived = coalesce($4, archived), revision = revision + 1
         where workspace_id = $1 and id = $2 returning id, revision`,
        [wid, meta.templateId, v.title ?? null, v.archive ?? null],
      );
      await audit(tx, wid, meta.actorId, 'template.week-update', meta.templateId, meta.requestId);
      return { status: 200, body: r.rows[0]! };
    });
  });
}

// ---------- Blocs réutilisables (D-074) ----------

/** createBlockTemplate · C : enregistre une partie de séance comme bloc de la bibliothèque du coach. */
export async function createBlockTemplate(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse<BlockTemplatePayload>(createBlockTemplateSchema, body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.block', key: meta.idempotencyKey, body }, async () => {
      const r = await tx.query<{ id: string }>(
        `insert into public.templates(workspace_id, owner_id, kind, title, payload) values ($1, auth.uid(), 'block', $2, $3::jsonb) returning id`,
        [wid, v.title, JSON.stringify({ sport: v.sport, blocks: v.blocks })],
      );
      await audit(tx, wid, meta.actorId, 'template.block', r.rows[0]!.id, meta.requestId);
      return { status: 201, body: { id: r.rows[0]!.id } };
    });
  });
}

/** archiveBlockTemplate · C : retire un de ses blocs (archivé, les séances qui l’ont utilisé ne changent pas). */
export async function archiveBlockTemplate(meta: Meta & { templateId: string }): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'template.block.archive', key: meta.idempotencyKey, body: { id: meta.templateId } }, async () => {
      const r = await tx.query(`update public.templates set archived = true, revision = revision + 1 where workspace_id = $1 and id = $2 and owner_id = auth.uid() and kind = 'block' and not archived returning id`, [wid, meta.templateId]);
      if (!r.rows.length) throw notVisible();
      await audit(tx, wid, meta.actorId, 'template.block.archive', meta.templateId, meta.requestId);
      return { status: 200, body: { id: meta.templateId } };
    });
  });
}

