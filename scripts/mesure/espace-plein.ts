/**
 * Espace fictif « plein » pour mesurer CoachOS comme un coach l’utilise : 14 élèves, 10 semaines de séances et de retours,
 * des messages. Aucune donnée réelle, base PGlite dans un dossier jetable, jamais Supabase.
 * Usage : npx tsx scripts/mesure/espace-plein.ts .data/mesure/base
 */
import { addDays, coachosSessions, todayIn, weekStart, type Sport } from '@coachos/domain';
import { openDatabase } from '../../apps/web/server/db/client';
import { SEED_WORKOUTS } from '../../apps/web/server/db/seed';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from '../../apps/web/server/db/fixtures';

const dir = process.argv[2];
if (!dir) throw new Error('Dossier de la base attendu.');
const uid = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let x = 42;
const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); // toujours la même suite : mesures comparables
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;

const NAMES = ['Anouk Peeters', 'Bastien Lefèvre', 'Chloé Maes', 'David Renard', 'Élise Fontaine', 'Fabrice Collin', 'Gaëlle Janssens', 'Hélène Dupuis', 'Ismaël Benali', 'Julie Vermeulen', 'Karim Haddad'];
const COMMENTS = ['Jambes un peu lourdes au départ, puis mieux.', 'Super séance, j’ai tenu les allures.', 'Pluie et vent, j’ai coupé les deux dernières répétitions.', 'Très facile aujourd’hui.', 'J’ai eu du mal sur la fin, départ trop rapide.', null, null];
const all = coachosSessions();
const of = (s: Sport) => all.filter((e) => e.workout.sport === s && !/test/i.test(e.workout.title)).slice(0, 26);

async function main() {
  const db = await openDatabase(dir);
  const today = todayIn(TIME_ZONE);
  const start = addDays(weekStart(today), -70);
  const people: { id: string; user: string; sport: Sport; keep: number }[] = [
    { id: ATHLETES.camille, user: USERS.camille, sport: 'running', keep: 0.9 },
    { id: ATHLETES.noah, user: USERS.noah, sport: 'cycling', keep: 0.7 },
  ];
  await db.transaction(async (tx) => {
    let n = 0;
    for (const [i, name] of NAMES.entries()) {
      const p = { id: uid('4', i + 1), user: uid('5', i + 1), sport: (['running', 'trail', 'cycling', 'running'] as const)[i % 4]!, keep: [0.95, 0.85, 0.6, 0.9, 0.3][i % 5]! };
      people.push(p);
      await tx.query('insert into auth.users(id, email) values ($1, $2)', [p.user, `eleve${i}@demo.coachos.test`]);
      await tx.query('insert into public.users(id, display_name) values ($1, $2)', [p.user, name]);
      await tx.query(`insert into public.athletes(workspace_id, id, user_id, display_name, time_zone, state) values ($1, $2, $3, $4, $5, 'active')`, [WORKSPACE_A, p.id, p.user, name, TIME_ZONE]);
      await tx.query(`insert into public.coach_assignments(workspace_id, athlete_id, coach_id, starts_at) values ($1, $2, $3, now() - interval '90 days')`, [WORKSPACE_A, p.id, USERS.marine]);
    }
    // La séance du jour de Camille devient une vraie séance structurée (révision 2), avec sa VMA : l’écran le plus courant.
    const vma = all.find((e) => e.id === 'coachos-course-vma-400')!.workout;
    await tx.query(
      `insert into public.workout_revisions(workspace_id, athlete_id, workout_id, number, local_date, time_zone, sport_code, title, instructions, intervals) values ($1, $2, $3, 2, $4, $5, $6, $7, $8, $9::text::jsonb)`,
      [WORKSPACE_A, ATHLETES.camille, SEED_WORKOUTS.camilleToday, today, TIME_ZONE, vma.sport, vma.title, vma.instructions, JSON.stringify(vma.intervals)]);
    await tx.query('update public.workouts set working_revision = 2, published_revision = 2 where id = $1', [SEED_WORKOUTS.camilleToday]);
    await tx.query(`insert into public.athlete_references(workspace_id, athlete_id, vma_kmh, updated_by) values ($1, $2, 15, $3)`, [WORKSPACE_A, ATHLETES.camille, USERS.marine]);
    for (const [k, p] of people.entries()) {
      const pool = of(p.sport);
      const fixture = p.id === ATHLETES.camille || p.id === ATHLETES.noah;
      const last = k % 6 === 4 ? 70 : 84; // quelques élèves sans semaine suivante
      for (let d = 0; d < last; d++) {
        const date = addDays(start, d);
        const dow = d % 7;
        if (![1, 3, 5, 6].includes(dow) || (dow === 5 && k % 2)) continue;
        const near = Math.abs((Date.parse(date) - Date.parse(today)) / 86400000);
        if (fixture && near <= 1) continue; // le jeu de départ a déjà ses séances d’hier et d’aujourd’hui
        const wid = uid('6', ++n);
        const src = pick(pool);
        const published = !(date > addDays(today, 7) && k % 3 === 0);
        await tx.query('insert into public.workouts(workspace_id, athlete_id, id, working_revision, published_revision) values ($1, $2, $3, 1, $4)', [WORKSPACE_A, p.id, wid, published ? 1 : null]);
        await tx.query(
          `insert into public.workout_revisions(workspace_id, athlete_id, workout_id, number, local_date, time_zone, sport_code, title, instructions, duration_seconds, intervals)
           values ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9, $10::text::jsonb)`,
          [WORKSPACE_A, p.id, wid, date, TIME_ZONE, src.workout.sport, src.workout.title, src.workout.instructions, src.workout.durationSeconds ?? null, JSON.stringify(src.workout.intervals)]);
        if (!published) continue;
        const pub = await tx.query<{ id: string }>(`insert into public.publications(workspace_id, athlete_id, actor_id, kind) values ($1, $2, null, 'publish') returning id`, [WORKSPACE_A, p.id]);
        await tx.query('insert into public.publication_items(workspace_id, athlete_id, publication_id, workout_id, number) values ($1, $2, $3, $4, 1)', [WORKSPACE_A, p.id, pub.rows[0]!.id, wid]);
        if (date >= today || rnd() > p.keep) continue;
        const state = rnd() < 0.82 ? 'completed' : rnd() < 0.7 ? 'partial' : 'missed';
        const at = `${date}T17:${10 + Math.floor(rnd() * 45)}:00Z`;
        const res = await tx.query<{ id: string }>(
          `insert into public.workout_results(workspace_id, athlete_id, workout_id, workout_revision, state, duration_seconds, source, created_at) values ($1, $2, $3, 1, $4, $5, 'manual', $6) returning id`,
          [WORKSPACE_A, p.id, wid, state, state === 'missed' ? null : 2400 + Math.floor(rnd() * 3000), at]);
        const open = date >= addDays(today, -2);
        const fb = await tx.query<{ id: string }>(
          `insert into public.feedbacks(workspace_id, athlete_id, result_id, rpe, comment, reviewed_at, created_at) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [WORKSPACE_A, p.id, res.rows[0]!.id, state === 'missed' ? null : 3 + Math.floor(rnd() * 6), pick(COMMENTS), open ? null : at, at]);
        await tx.query(`insert into public.review_items(workspace_id, athlete_id, kind, state, source_ref, rank, created_at) values ($1, $2, 'feedback', $3, $4, 1, $5)`,
          [WORKSPACE_A, p.id, open ? 'open' : 'done', fb.rows[0]!.id, at]);
      }
      const conv = await tx.query<{ id: string }>(
        `insert into public.conversations(workspace_id, athlete_id, last_activity_at) values ($1, $2, now() - make_interval(hours => $3)) on conflict (workspace_id, athlete_id) do update set last_activity_at = excluded.last_activity_at returning id`,
        [WORKSPACE_A, p.id, k * 7]);
      let read = { id: '', at: '' };
      for (let m = 0; m < 24; m++) {
        const mine = m % 2 === 0;
        const msg = await tx.query<{ id: string; at: string }>(`insert into public.messages(workspace_id, athlete_id, conversation_id, sender_id, body, created_at) values ($1, $2, $3, $4, $5, now() - make_interval(hours => $6)) returning id, created_at::text as at`,
          [WORKSPACE_A, p.id, conv.rows[0]!.id, mine ? USERS.marine : p.user, mine ? 'Bien joué, on garde ce rythme la semaine prochaine.' : 'Merci ! Est-ce que je peux décaler la séance de samedi à dimanche ?', (23 - m) * 30 + k * 7]);
        if (m < 23 || k % 5) read = msg.rows[0]!;
      }
      for (const who of [USERS.marine, p.user]) {
        await tx.query(`insert into public.read_receipts(workspace_id, athlete_id, conversation_id, user_id, read_through_at, read_through_id) values ($1, $2, $3, $4, $5, $6)`, [WORKSPACE_A, p.id, conv.rows[0]!.id, who, read.at, read.id]);
      }
    }
  });
  await db.exec('analyze'); // en ligne, PostgreSQL le fait seul : sans cela, ses plans seraient faux ici
  const c = await db.query<{ a: number; w: number; f: number }>(`select (select count(*)::int from public.athletes) a, (select count(*)::int from public.workouts) w, (select count(*)::int from public.feedbacks where reviewed_at is null) f`);
  console.log(`Espace prêt : ${c.rows[0]!.a} élèves, ${c.rows[0]!.w} séances, ${c.rows[0]!.f} retours à traiter.`);
  await db.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
