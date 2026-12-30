import {
  backgroundFacts, backgroundGoalKey, currentBackground, gymMachine, MACHINE_EXERCISES, MUSCLES, strengthLogSchema, toNotation,
  type Background, type BilanAnswers, type Block, type Sport, type StrengthEntry,
} from '@coachos/domain';
import { z } from 'zod';
import { commandAs, readAs } from '../db/client';
import { requireCoach } from '../commands/portfolio';

/**
 * IA-0 · Outils en lecture donnés au modèle (MARCHE_IA.md, règle 2 « nos droits, pas ceux de l’IA »).
 * Chaque outil s’exécute au serveur, dans une transaction de l’acteur sous RLS (`readAs` : rôle authenticated),
 * filtré sur l’espace de l’appel ; un élève n’est visible que par son coach affecté (private.assigned).
 * Le modèle ne reçoit jamais d’identifiant réutilisable : les élèves sont désignés par une référence courte (« E1 »)
 * propre à l’appel, et aucun nom ni prénom n’est rendu. Jamais de Strava, de santé, de note privée ni de message.
 */

/** Références courtes d’élèves, valables le temps d’un appel. */
export class AthleteRefs {
  private byRef = new Map<string, string>();
  private byId = new Map<string, string>();
  /** Référence d’un élève (créée au besoin). */
  ref(athleteId: string): string {
    let r = this.byId.get(athleteId);
    if (!r) { r = `E${this.byId.size + 1}`; this.byId.set(athleteId, r); this.byRef.set(r, athleteId); }
    return r;
  }
  id(ref: string): string | null { return this.byRef.get(ref.trim().toUpperCase()) ?? null; }
}

export interface AiScope { actorId: string; workspaceId: string; refs: AthleteRefs }

/** Ouvre la portée des outils : l’acteur doit être coach de l’espace (refus sinon, rien n’est lu). */
export async function openScope(actorId: string, workspaceId: string, refs = new AthleteRefs()): Promise<AiScope> {
  await commandAs(actorId, (tx) => requireCoach(tx, workspaceId));
  return { actorId, workspaceId, refs };
}

export interface AiReadTool<I = unknown> {
  name: string;
  description: string;
  /** Validation complète au serveur (bornes, motifs), avant toute lecture. */
  input: z.ZodType<I>;
  /**
   * Schéma envoyé au modèle (mode strict) : types et énumérations seulement, car l’API refuse en strict les bornes
   * de longueur et les motifs ; `input` reste la seule source de vérité.
   */
  wire: z.ZodObject;
  run: (scope: AiScope, input: I) => Promise<unknown>;
}

const MAX_ITEMS = 60;
const refSchema = z.string().trim().regex(/^E\d{1,3}$/i);
const refWire = z.string().describe('Référence courte de l’élève, par exemple « E1 »');
const notFound = { introuvable: true, aide: 'Aucun élève visible sous cette référence.' };

const listerExercices: AiReadTool<{ recherche: string | null; muscle: (typeof MUSCLES)[number] | null }> = {
  name: 'listerExercices',
  description: 'Exercices disponibles : la bibliothèque du coach (exercices de l’espace) et les machines de salle disponibles chez Basic-Fit. Filtre facultatif par mot du nom et par groupe musculaire.',
  input: z.object({ recherche: z.string().trim().max(60).nullable(), muscle: z.enum(MUSCLES).nullable() }).strict(),
  wire: z.object({
    recherche: z.string().nullable().describe('Mot à chercher dans le nom, ou null'),
    muscle: z.enum(MUSCLES).nullable().describe('Groupe musculaire, ou null'),
  }).strict(),
  run: async (scope, { recherche, muscle }) => {
    const q = recherche?.toLowerCase() || null;
    const keep = (name: string, m: string) => (!q || name.toLowerCase().includes(q)) && (!muscle || m === muscle);
    const rows = await readAs(scope.actorId, (tx) => tx.query<{ name: string; muscle: string; equipment: string[]; starter_key: string | null }>(
      'select name, muscle, equipment, starter_key from public.exercises where workspace_id = $1 and not archived order by lower(name), id', [scope.workspaceId],
    ));
    const bibliotheque = rows.rows.filter((x) => keep(x.name, x.muscle)).slice(0, MAX_ITEMS)
      .map((x) => ({ nom: x.name, muscle: x.muscle, materiel: x.equipment ?? [], machine: x.starter_key && MACHINE_EXERCISES.some((e) => e.key === x.starter_key) ? x.starter_key : null }));
    const machines = MACHINE_EXERCISES.filter((e) => gymMachine(e.machine)?.chains['basic-fit-be'] && keep(e.name, e.muscle)).slice(0, MAX_ITEMS)
      .map((e) => ({ cle: e.key, nom: e.name, machine: gymMachine(e.machine)!.name, muscle: e.muscle, niveau: e.level, alternative: e.alternative }));
    return { bibliotheque, machines };
  },
};

const lireGroupe: AiReadTool<{ nom: string }> = {
  name: 'lireGroupe',
  description: 'Membres d’un groupe d’élèves du coach (par son nom) : référence courte, sport et niveau de chacun, sans nom. Si le groupe n’existe pas, rend la liste des groupes.',
  input: z.object({ nom: z.string().trim().min(1).max(60) }).strict(),
  wire: z.object({ nom: z.string().describe('Nom du groupe') }).strict(),
  run: async (scope, { nom }) => readAs(scope.actorId, async (tx) => {
    const teams = await tx.query<{ id: string; name: string }>(
      'select id, name from public.teams where workspace_id = $1 and archived_at is null order by sort_order, lower(name)', [scope.workspaceId],
    );
    const team = teams.rows.find((t) => t.name.toLowerCase() === nom.toLowerCase());
    if (!team) return { introuvable: true, groupes: teams.rows.map((t) => t.name).slice(0, MAX_ITEMS) };
    const members = await tx.query<{ athlete_id: string; sport: string | null; declared: string | null; confirmed: string | null }>(
      `select ta.athlete_id, p.sport_code as sport, p.level as declared,
              (select l.level from public.athlete_sport_levels l where l.workspace_id = ta.workspace_id and l.athlete_id = ta.athlete_id and l.sport_code = p.sport_code) as confirmed
         from public.team_athletes ta
         join public.athletes a on a.workspace_id = ta.workspace_id and a.id = ta.athlete_id and a.state <> 'archived'
         left join public.athlete_profiles p on p.workspace_id = ta.workspace_id and p.athlete_id = ta.athlete_id
        where ta.workspace_id = $1 and ta.team_id = $2
        order by a.created_at, a.id`, [scope.workspaceId, team.id],
    );
    return {
      groupe: team.name,
      membres: members.rows.slice(0, MAX_ITEMS).map((m) => ({ eleve: scope.refs.ref(m.athlete_id), sport: m.sport, niveau: m.confirmed ?? m.declared, niveauConfirme: Boolean(m.confirmed) })),
    };
  }),
};

const lireEleve: AiReadTool<{ eleve: string }> = {
  name: 'lireEleve',
  description: 'Profil sportif d’un élève (par sa référence courte) : sport, niveau déclaré et confirmé, expérience, disponibilités, repères VMA, FTP, CSS, objectif (général, ou daté avec distance et chrono visé), bilan (temps récent, repère déclaré, investissement, temps du week-end, goût pour le fractionné), parcours (tranche d’âge, séances souhaitées, courses déjà faites, plus grosse période, côtes, ce qui fait tenir ou décrocher ; déclaré, donc à recouper), résultats de référence des 12 derniers mois (courses et tests saisis par le coach). Ni nom, ni santé, ni note.',
  input: z.object({ eleve: refSchema }).strict(),
  wire: z.object({ eleve: refWire }).strict(),
  run: async (scope, { eleve }) => {
    const aid = scope.refs.id(eleve);
    if (!aid) return notFound;
    return readAs(scope.actorId, async (tx) => {
      const a = await tx.query('select 1 from public.athletes where workspace_id = $1 and id = $2 and state <> \'archived\'', [scope.workspaceId, aid]);
      if (!a.rows.length) return notFound;
      const p = (await tx.query<{ sport_code: string; level: string; experience: string; weekly_sessions: string; weekly_hours: string | null; available_days: number[]; next_event_date: string | Date | null;
        goal_kind: string | null; goal_general: string | null; goal_distance: string | null; goal_target_seconds: number | null;
        recent_hours: string | null; ref_run_distance: string | null; ref_run_seconds: number | null; ref_run_test_m: number | null; ref_ftp_w: number | null;
        ref_swim400_s: number | null; ref_age: string | null; commitment: string | null; weekend_minutes: string | null; intervals_taste: string | null }>(
        `select sport_code, level, experience, weekly_sessions, weekly_hours, available_days, next_event_date, goal_kind, goal_general, goal_distance, goal_target_seconds,
                recent_hours, ref_run_distance, ref_run_seconds, ref_run_test_m, ref_ftp_w, ref_swim400_s, ref_age, commitment, weekend_minutes, intervals_taste
           from public.athlete_profiles where workspace_id = $1 and athlete_id = $2`, [scope.workspaceId, aid],
      )).rows[0];
      const b = (await tx.query<{ answers: Background; goal_for: string | null }>('select answers, goal_for from public.athlete_backgrounds where workspace_id = $1 and athlete_id = $2', [scope.workspaceId, aid])).rows[0];
      const more = p && b ? currentBackground(b.answers, b.goal_for, backgroundGoalKey({ goalKind: p.goal_kind, goalGeneral: p.goal_general, goalDistance: p.goal_distance })) : null;
      const levels = (await tx.query<{ sport_code: string; level: string }>(
        'select sport_code, level from public.athlete_sport_levels where workspace_id = $1 and athlete_id = $2 order by sport_code', [scope.workspaceId, aid],
      )).rows;
      const r = (await tx.query<{ vma_kmh: string | null; ftp_w: number | null; css_sec_per_100: number | null }>(
        'select vma_kmh, ftp_w, css_sec_per_100 from public.athlete_references where workspace_id = $1 and athlete_id = $2', [scope.workspaceId, aid],
      )).rows[0];
      // D-261 : résultats de référence saisis dans CoachOS (coach, ou test validé par lui) ; jamais d’activité importée.
      const perfs = (await tx.query<{ sport_code: string; kind: string; distance_m: number; duration_s: number; done_on: string | Date }>(
        `select sport_code, kind, distance_m, duration_s, done_on from public.athlete_performances
          where workspace_id = $1 and athlete_id = $2 and done_on > current_date - 365 order by done_on desc limit 10`, [scope.workspaceId, aid],
      )).rows;
      return {
        eleve: scope.refs.ref(aid),
        profil: p ? {
          sport: p.sport_code, niveauDeclare: p.level, experience: p.experience, seancesParSemaine: p.weekly_sessions, heuresParSemaine: p.weekly_hours,
          joursDisponibles: p.available_days ?? [], prochainObjectif: p.next_event_date ? isoDate(p.next_event_date) : null,
          // D-244 : objectif guidé, sans le texte libre de l’élève.
          objectif: p.goal_kind ? {
            type: p.goal_kind === 'general' ? 'général' : 'daté', general: p.goal_general, distance: p.goal_distance,
            date: p.next_event_date ? isoDate(p.next_event_date) : null, chronoViseSecondes: p.goal_target_seconds === null ? null : Number(p.goal_target_seconds),
          } : null,
          // D-262 : bilan plus complet (déclaré par l’élève, aucune donnée de santé ni activité importée).
          heuresRecentesParSemaine: p.recent_hours, investissement: p.commitment, tempsWeekEnd: p.weekend_minutes, fractionne: p.intervals_taste,
          repereDeclare: p.ref_run_distance || p.ref_ftp_w || p.ref_swim400_s ? {
            course: p.ref_run_distance ? { distance: p.ref_run_distance, tempsSecondes: p.ref_run_seconds === null ? null : Number(p.ref_run_seconds), metresEn6Minutes: p.ref_run_test_m === null ? null : Number(p.ref_run_test_m) } : null,
            ftpW: p.ref_ftp_w === null ? null : Number(p.ref_ftp_w), nage400mSecondes: p.ref_swim400_s === null ? null : Number(p.ref_swim400_s), anciennete: p.ref_age,
          } : null,
        } : null,
        // Décision 2026-12-30-bilan-approfondi : réponses fermées et chiffres du bilan approfondi, jamais les textes libres.
        parcours: more ? backgroundFacts({ goalKind: p?.goal_kind, goalDistance: p?.goal_distance } as BilanAnswers, more) : null,
        niveauxConfirmes: levels.map((l) => ({ sport: l.sport_code, niveau: l.level })),
        reperes: { vmaKmh: r?.vma_kmh != null ? Number(r.vma_kmh) : null, ftpW: r?.ftp_w ?? null, cssSecPour100m: r?.css_sec_per_100 ?? null },
        resultats: perfs.map((x) => ({ sport: x.sport_code, type: x.kind === 'race' ? 'course' : x.kind === 'test' ? 'test' : 'séance de référence', distanceKm: Math.round(Number(x.distance_m) / 10) / 100, tempsSecondes: Number(x.duration_s), date: isoDate(x.done_on) })),
      };
    });
  },
};

const lireChargesRecentes: AiReadTool<{ eleve: string; exercice: string | null }> = {
  name: 'lireChargesRecentes',
  description: 'Séries réellement faites par un élève en musculation ces 60 derniers jours (D-184) : par exercice, les dernières séances avec répétitions, charge en kg et durée. Filtre facultatif par mot du nom de l’exercice.',
  input: z.object({ eleve: refSchema, exercice: z.string().trim().max(60).nullable() }).strict(),
  wire: z.object({ eleve: refWire, exercice: z.string().nullable().describe('Mot à chercher dans le nom de l’exercice, ou null') }).strict(),
  run: async (scope, { eleve, exercice }) => {
    const aid = scope.refs.id(eleve);
    if (!aid) return notFound;
    return readAs(scope.actorId, async (tx) => {
      const a = await tx.query('select 1 from public.athletes where workspace_id = $1 and id = $2 and state <> \'archived\'', [scope.workspaceId, aid]);
      if (!a.rows.length) return notFound;
      // Seulement le journal des séries : ni le commentaire, ni le ressenti de l’élève.
      const rows = await tx.query<{ created_at: string | Date; strength_log: unknown }>(
        `select created_at, strength_log from public.feedbacks
          where workspace_id = $1 and athlete_id = $2 and created_at >= now() - interval '60 days' and jsonb_array_length(strength_log) > 0
          order by created_at desc limit 20`, [scope.workspaceId, aid],
      );
      const q = exercice?.toLowerCase() || null;
      const byName = new Map<string, { date: string; series: { reps: number | null; kg: number | null; secondes: number | null }[] }[]>();
      for (const row of rows.rows) {
        const log = strengthLogSchema.safeParse(row.strength_log);
        if (!log.success) continue;
        for (const e of log.data as StrengthEntry[]) {
          if (q && !e.name.toLowerCase().includes(q)) continue;
          const list = byName.get(e.name) ?? [];
          if (!byName.has(e.name) && byName.size >= 12) continue;
          if (list.length < 5) list.push({ date: isoDate(row.created_at), series: e.sets.map((x) => ({ reps: x.reps, kg: x.kg, secondes: x.seconds })) });
          byName.set(e.name, list);
        }
      }
      return { eleve: scope.refs.ref(aid), exercices: [...byName].map(([nom, seances]) => ({ exercice: nom, seances })) };
    });
  },
};

const lireSeancesBibliotheque: AiReadTool<{ limite: number }> = {
  name: 'lireSeancesBibliotheque',
  description: 'Séances de la bibliothèque écrites par le coach (IA-2) : titre, sport et déroulé en notation CoachOS, les plus récentes d’abord. Ni consignes libres, ni élèves.',
  input: z.object({ limite: z.number().int().min(1).max(20) }).strict(),
  wire: z.object({ limite: z.number().describe('Nombre de séances, entier de 1 à 20') }).strict(),
  run: async (scope, { limite }) => readAs(scope.actorId, async (tx) => {
    const r = await tx.query<{ title: string; payload: { workout?: { sport?: Sport; intervals?: Block[] | null } } }>(
      `select title, payload from public.templates
        where workspace_id = $1 and kind = 'workout' and not archived and owner_id = auth.uid()
        order by created_at desc, id limit $2`, [scope.workspaceId, limite],
    );
    return {
      seances: r.rows.map((x) => {
        const sport = x.payload.workout?.sport ?? 'running';
        let deroule = '';
        try { deroule = toNotation(x.payload.workout?.intervals ?? [], sport); } catch { deroule = ''; }
        return { titre: x.title, sport, deroule: deroule.slice(0, 600) };
      }),
    };
  }),
};

const lireSeancesPrevues: AiReadTool<{ eleve: string }> = {
  name: 'lireSeancesPrevues',
  description: 'Séances d’un élève (par sa référence courte) au calendrier, des 14 derniers jours aux 12 prochaines semaines : date, sport, titre, publiée ou brouillon, annulée. Pour ne pas doubler ce qui est déjà prévu.',
  input: z.object({ eleve: refSchema }).strict(),
  wire: z.object({ eleve: refWire }).strict(),
  run: async (scope, { eleve }) => {
    const aid = scope.refs.id(eleve);
    if (!aid) return notFound;
    return readAs(scope.actorId, async (tx) => {
      const a = await tx.query('select 1 from public.athletes where workspace_id = $1 and id = $2 and state <> \'archived\'', [scope.workspaceId, aid]);
      if (!a.rows.length) return notFound;
      const r = await tx.query<{ local_date: string; sport_code: string; title: string; published: boolean; canceled: boolean }>(
        `select to_char(r.local_date, 'YYYY-MM-DD') as local_date, r.sport_code, r.title, w.published_revision is not null as published, r.canceled
           from public.workouts w
           join public.workout_revisions r on r.workspace_id = w.workspace_id and r.athlete_id = w.athlete_id and r.workout_id = w.id and r.number = w.working_revision
          where w.workspace_id = $1 and w.athlete_id = $2 and r.local_date between (current_date - 14) and (current_date + 84)
          order by r.local_date, r.sort_order, w.id limit 80`, [scope.workspaceId, aid],
      );
      return { eleve: scope.refs.ref(aid), seances: r.rows.map((x) => ({ date: x.local_date, sport: x.sport_code, titre: x.title, publiee: x.published, annulee: x.canceled })) };
    });
  },
};

const isoDate = (d: string | Date) => (d instanceof Date ? d.toISOString() : new Date(d).toISOString()).slice(0, 10);

/** Les outils en lecture, dans un ordre fixe (le préfixe mis en cache n’en dépend pas d’un appel à l’autre). */
export const READ_TOOLS: readonly AiReadTool<never>[] = [listerExercices, lireGroupe, lireEleve, lireChargesRecentes, lireSeancesBibliotheque, lireSeancesPrevues] as unknown as AiReadTool<never>[];

export type ReadToolName = 'listerExercices' | 'lireGroupe' | 'lireEleve' | 'lireChargesRecentes' | 'lireSeancesBibliotheque' | 'lireSeancesPrevues';
export const READ_TOOL_NAMES: readonly ReadToolName[] = ['listerExercices', 'lireGroupe', 'lireEleve', 'lireChargesRecentes', 'lireSeancesBibliotheque', 'lireSeancesPrevues'];

/** Trace de ce que l’IA a lu (affichée avec le brouillon, gardée dans ai_suggestions). */
export interface ToolCallTrace { name: string; input: unknown; ok: boolean }

/**
 * Exécute un outil : entrée validée par son schéma, refus propre si invalide, trace gardée. Utilisé par le Tool Runner
 * et par la simulation (même chemin, mêmes droits).
 */
export async function invokeTool(scope: AiScope, tool: AiReadTool<never>, input: unknown, trace: ToolCallTrace[]): Promise<string> {
  const p = (tool.input as z.ZodType).safeParse(input);
  if (!p.success) { trace.push({ name: tool.name, input, ok: false }); return JSON.stringify({ erreur: 'Entrée invalide pour cet outil.' }); }
  const out = await tool.run(scope, p.data as never);
  trace.push({ name: tool.name, input: p.data, ok: true });
  return JSON.stringify(out);
}

