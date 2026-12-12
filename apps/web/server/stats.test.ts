import { randomUUID } from 'node:crypto';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { createWorkout } from './commands/workouts';
import { createGoal } from './commands/portfolio';
import { athleteActivities, athleteScore, athleteStats } from './repo/stats';
import { portfolio } from './repo/portfolio';

// D-037 : suivi de l’entraînement, coach affecté ou élève lui-même ; séances publiées seulement.

const today = todayIn(TIME_ZONE);
const from = addDays(weekStart(today), -49);
const to = addDays(weekStart(today), 6);
const stats = (user: string, aid: string) => athleteStats(user, WORKSPACE_A, aid, from, to, today);

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('statistiques d’un élève', () => {
  it('lisibles par le coach affecté et par l’élève lui-même, par personne d’autre', async () => {
    const coach = await stats(USERS.marine, ATHLETES.camille);
    const self = await stats(USERS.camille, ATHLETES.camille);
    expect(coach).not.toBeNull();
    expect(self).toEqual(coach);
    expect(coach!.summary.weeks).toHaveLength(8);
    expect(await stats(USERS.noah, ATHLETES.camille)).toBeNull();
    expect(await stats(USERS.hugo, ATHLETES.camille)).toBeNull();
    expect(await stats(USERS.lea, ATHLETES.camille)).toBeNull();
  });

  it('un brouillon n’entre pas dans les chiffres', async () => {
    const before = await stats(USERS.marine, ATHLETES.camille);
    const meta = { actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille };
    await createWorkout(meta, { data: { localDate: today, timeZone: TIME_ZONE, sport: 'running', title: 'Brouillon', durationSeconds: 3600, intervals: [] } });
    const after = await stats(USERS.marine, ATHLETES.camille);
    expect(after!.summary.plannedSeconds).toBe(before!.summary.plannedSeconds);
    expect(after!.summary.weeks).toEqual(before!.summary.weeks);
  });

  it('la régularité de la liste des élèves = celle du suivi sur 28 jours (D-043)', async () => {
    const p = await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE);
    for (const a of p.roster.filter((x) => x.state === 'active')) {
      const s = await athleteStats(USERS.marine, WORKSPACE_A, a.id, addDays(today, -27), today, today);
      expect({ id: a.id, pct: a.regularity.pct, done: a.regularity.done, due: a.regularity.due })
        .toEqual({ id: a.id, pct: s!.summary.completion, done: s!.summary.done, due: s!.summary.due });
    }
    expect(p.roster.some((a) => a.regularity.due > 0)).toBe(true);
  });

  it('la semaine en pastilles de la liste des élèves : cohérente avec l’historique, brouillons ignorés, fermée aux autres', async () => {
    const monday = weekStart(today);
    const p = await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE);
    for (const a of p.roster.filter((x) => x.state === 'active')) {
      expect(a.week.days.map((d) => d.date)).toEqual(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
      const s = await athleteStats(USERS.marine, WORKSPACE_A, a.id, monday, addDays(monday, 6), today);
      const past = s!.history.filter((h) => !h.canceled && h.localDate >= monday);
      expect({ id: a.id, done: a.week.done }).toEqual({ id: a.id, done: past.filter((h) => h.state === 'completed' || h.state === 'partial').length });
      expect(a.week.days.filter((d) => d.date > today).every((d) => d.state === 'none' || d.state === 'planned')).toBe(true);
    }
    // Le brouillon du jour créé plus haut pour Camille n’ajoute aucune pastille.
    const camille = p.roster.find((a) => a.id === ATHLETES.camille)!;
    const meta = { actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille };
    await createWorkout(meta, { data: { localDate: addDays(monday, 6), timeZone: TIME_ZONE, sport: 'running', title: 'Brouillon de dimanche', durationSeconds: 1800, intervals: [] } });
    const again = (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((a) => a.id === ATHLETES.camille)!;
    expect(again.week).toEqual(camille.week);
    // Un coach d’un autre espace ne lit la semaine de personne ; un élève, au plus la sienne (la page reste réservée aux coachs).
    expect((await portfolio(USERS.hugo, WORKSPACE_A, TIME_ZONE)).roster).toEqual([]);
    expect((await portfolio(USERS.noah, WORKSPACE_A, TIME_ZONE)).roster.map((a) => a.id).filter((id) => id !== ATHLETES.noah)).toEqual([]);
  });

  it('historique séance par séance (D-052) : publiées passées seulement, la plus récente d’abord, cohérent avec le suivi', async () => {
    const s = (await stats(USERS.marine, ATHLETES.camille))!;
    expect(s.history.length).toBeGreaterThan(0);
    expect(s.history.every((h) => h.localDate <= today && h.localDate >= from)).toBe(true);
    expect(s.history.map((h) => h.localDate)).toEqual([...s.history.map((h) => h.localDate)].sort().reverse());
    expect(s.history.some((h) => h.title === 'Brouillon')).toBe(false);
    expect(s.history.filter((h) => !h.canceled && (h.state === 'completed' || h.state === 'partial'))).toHaveLength(s.summary.done);
  });

  it('prochain objectif dans la liste des élèves (D-053) : prévu et à venir seulement', async () => {
    const meta = (extra: { athleteId: string }) => ({ actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, ...extra });
    await createGoal(meta({ athleteId: ATHLETES.noah }), { title: 'Ancien objectif', sport: 'cycling', targetDate: addDays(today, -10) });
    await createGoal(meta({ athleteId: ATHLETES.noah }), { title: 'Gran fondo', sport: 'cycling', targetDate: addDays(today, 40) });
    await createGoal(meta({ athleteId: ATHLETES.noah }), { title: 'Sans date', sport: 'cycling', targetDate: null });
    const noah = (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((a) => a.id === ATHLETES.noah)!;
    expect(noah.nextGoal).toEqual({ title: 'Gran fondo', targetDate: addDays(today, 40) });
  });

  it('graphique par sport (D-220) : élève lui-même et coach affecté seulement, séances faites et publiées', async () => {
    const coach = await athleteActivities(USERS.marine, WORKSPACE_A, ATHLETES.camille, today);
    const self = await athleteActivities(USERS.camille, WORKSPACE_A, ATHLETES.camille, today);
    expect(coach).not.toBeNull();
    expect(self).toEqual(coach);
    expect(coach!.length).toBeGreaterThan(0);
    expect(coach!.every((a) => a.localDate <= addDays(weekStart(today), 6))).toBe(true);
    for (const user of [USERS.noah, USERS.hugo, USERS.lea]) expect(await athleteActivities(user, WORKSPACE_A, ATHLETES.camille, today)).toBeNull();
    // Le coach d’un autre espace ne lit pas les élèves de cet espace, même en visant son propre espace.
    expect(await athleteActivities(USERS.lea, WORKSPACE_A, ATHLETES.noah, today)).toBeNull();
  });

  it('score d’endurance (D-238) : élève lui-même et coach affecté seulement ; un brouillon n’y change rien', async () => {
    const coach = await athleteScore(USERS.marine, WORKSPACE_A, ATHLETES.camille, today);
    expect(coach).not.toBeNull();
    expect(await athleteScore(USERS.camille, WORKSPACE_A, ATHLETES.camille, today)).toEqual(coach);
    for (const user of [USERS.noah, USERS.hugo, USERS.lea]) expect(await athleteScore(user, WORKSPACE_A, ATHLETES.camille, today)).toBeNull();
    expect(await athleteScore(USERS.camille, WORKSPACE_A, ATHLETES.noah, today)).toBeNull();
    // Historique publié et fait : le chiffre apparaît, identique pour l’élève et son coach.
    await (await getDb()).transaction(async (tx) => {
      for (const back of [28, 21, 14, 7]) {
        const id = randomUUID();
        await tx.query('insert into public.workouts(workspace_id, athlete_id, id, working_revision, published_revision) values ($1, $2, $3, 1, 1)', [WORKSPACE_A, ATHLETES.camille, id]);
        await tx.query(
          `insert into public.workout_revisions(workspace_id, athlete_id, workout_id, number, local_date, time_zone, sport_code, title, instructions, duration_seconds)
           values ($1, $2, $3, 1, $4, $5, 'running', 'Footing', '', 2400)`,
          [WORKSPACE_A, ATHLETES.camille, id, addDays(today, -back), TIME_ZONE],
        );
        await tx.query(
          `insert into public.workout_results(workspace_id, athlete_id, workout_id, workout_revision, state, source) values ($1, $2, $3, 1, 'completed', 'manual')`,
          [WORKSPACE_A, ATHLETES.camille, id],
        );
      }
    });
    const scored = await athleteScore(USERS.marine, WORKSPACE_A, ATHLETES.camille, today);
    expect(scored!.score).toBeGreaterThan(0);
    expect(await athleteScore(USERS.camille, WORKSPACE_A, ATHLETES.camille, today)).toEqual(scored);
    const meta = { actorId: USERS.marine, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille };
    await createWorkout(meta, { data: { localDate: addDays(today, -5), timeZone: TIME_ZONE, sport: 'running', title: 'Brouillon', durationSeconds: 3600, intervals: [] } });
    expect(await athleteScore(USERS.marine, WORKSPACE_A, ATHLETES.camille, today)).toEqual(scored);
  });
});
