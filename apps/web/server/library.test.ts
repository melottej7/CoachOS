import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { ATHLETES, USERS, WORKSPACE_A } from './db/fixtures';
import { SEED_WORKOUTS } from './db/seed';
import { AppError } from './errors';
import { addStarterLibrary, applyWeekTemplate, copyCoachosProgram, copyCoachosSession, createTemplate, setTemplateFavorite, templateFromWorkout, updateTemplate, updateWeekTemplate, weekFromAthlete } from './commands/library';
import { athleteLevels, listLibrary, listWeekTemplates, readTemplate } from './repo/library';
import { listExercises } from './repo/exercises';
import { coachWeek } from './repo/coach';
import { athleteSchedule } from './repo/athlete';
import { addDays, coachosProgram, coachosSession, coachosSessions, moveItem, todayIn, weekStart, type Block, type Step } from '@coachos/domain';
import { TIME_ZONE } from './db/fixtures';

// Bibliothèque de séances (D-035).

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const workout = { sport: 'running', title: '  Fractionné 10 × 400 m ', intervals: [{ type: 'repeat', times: 10, steps: [{ type: 'step', phase: 'work', measure: { kind: 'distance', meters: 400 }, intensity: { kind: 'zone', zone: 6 } }] }] };

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('bibliothèque de séances', () => {
  it('le coach crée, modifie et archive ; révision attendue ; personne d’autre n’y touche', async () => {
    const r = await createTemplate(meta(USERS.marine), { category: 'intervals', workout });
    const { id } = r.body as { id: string };
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.workout.title).toBe('Fractionné 10 × 400 m');
    expect(await readTemplate(USERS.hugo, WORKSPACE_A, id)).toBeNull();
    expect(await readTemplate(USERS.camille, WORKSPACE_A, id)).toBeNull();
    expect(await codeOf(createTemplate(meta(USERS.camille), { workout }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 9, category: 'tempo' }))).toBe('CONFLICT_OR_QUOTA');
    await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 1, workout: { ...workout, title: '12 × 400 m' } });
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.workout.title).toBe('12 × 400 m');
    await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 2, archive: true });
    expect((await listLibrary(USERS.marine, WORKSPACE_A)).some((t) => t.id === id)).toBe(false);
  });

  it('aperçu (D-221) : renommer sur place et changer l’ordre des exercices ; révision suivie ; personne d’autre n’y touche', async () => {
    const base = coachosSessions().find((x) => x.workout.intervals.length >= 3)!.workout;
    const { id } = (await createTemplate(meta(USERS.marine), { category: 'strength', workout: base })).body as { id: string };
    const ordered = moveItem(base.intervals, 0, 2);
    const r = await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 1, workout: { ...base, title: 'Bas du corps · ma version', intervals: ordered } });
    expect(r.body).toMatchObject({ id, revision: 2 });
    const t = await readTemplate(USERS.marine, WORKSPACE_A, id);
    expect(t?.workout.title).toBe('Bas du corps · ma version');
    expect(t?.workout.intervals).toEqual(ordered);
    expect(t?.workout.intervals).not.toEqual(base.intervals);
    // Deux gestes qui se suivent : le second part de la révision rendue par le premier ; une révision périmée est refusée.
    await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 2, workout: { ...base, title: 'Bas du corps · ma version', intervals: moveItem(ordered, 2, 0) } });
    expect(await codeOf(updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 2, workout: { ...base, intervals: ordered } }))).toBe('CONFLICT_OR_QUOTA');
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.workout.intervals).toEqual(base.intervals);
    // Droits : l’élève de l’espace, le coach et l’élève d’un autre espace ne renomment ni ne réordonnent ; rien ne change.
    for (const who of [USERS.camille, USERS.hugo, USERS.lea]) {
      expect(await codeOf(updateTemplate({ ...meta(who), templateId: id }, { expectedRevision: 3, workout: { ...base, title: 'Piraté', intervals: ordered } }))).toBe('RESOURCE_NOT_VISIBLE');
    }
    expect(await readTemplate(USERS.marine, WORKSPACE_A, id)).toMatchObject({ revision: 3, workout: { title: 'Bas du corps · ma version' } });
  });

  it('favori (D-203) : le coach marque et retire sa séance type, la révision ne bouge pas ; personne d’autre n’y touche', async () => {
    const { id } = (await createTemplate(meta(USERS.marine), { category: 'tempo', workout: { sport: 'running', title: 'Favorite à tester', intervals: [] } })).body as { id: string };
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(false);
    const on = await setTemplateFavorite({ ...meta(USERS.marine), templateId: id }, { favorite: true });
    expect(on).toMatchObject({ status: 200, body: { id, favorite: true } });
    expect(await readTemplate(USERS.marine, WORKSPACE_A, id)).toMatchObject({ favorite: true, revision: 1 });
    expect((await listLibrary(USERS.marine, WORKSPACE_A)).find((t) => t.id === id)?.favorite).toBe(true);
    // Droits : l’élève de l’espace, le coach et l’élève d’un autre espace sont refusés ; l’étoile reste.
    for (const who of [USERS.camille, USERS.hugo, USERS.lea]) {
      expect(await codeOf(setTemplateFavorite({ ...meta(who), templateId: id }, { favorite: false }))).toBe('RESOURCE_NOT_VISIBLE');
    }
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(true);
    expect(await codeOf(setTemplateFavorite({ ...meta(USERS.marine), templateId: id }, {}))).toBe('INVALID_FIELDS');
    expect(await codeOf(setTemplateFavorite({ ...meta(USERS.marine), templateId: randomUUID() }, { favorite: true }))).toBe('RESOURCE_NOT_VISIBLE');
    // Modifier la séance garde l’étoile ; archivée, elle ne se marque plus.
    await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 1, category: 'threshold' });
    expect((await readTemplate(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(true);
    await updateTemplate({ ...meta(USERS.marine), templateId: id }, { expectedRevision: 2, archive: true });
    expect(await codeOf(setTemplateFavorite({ ...meta(USERS.marine), templateId: id }, { favorite: false }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('séances de départ ajoutées une seule fois ; une séance d’élève entre dans la bibliothèque', async () => {
    const first = (await addStarterLibrary(meta(USERS.marine))).body as { added: number };
    expect(first.added).toBeGreaterThan(5);
    expect(((await addStarterLibrary(meta(USERS.marine))).body as { added: number }).added).toBe(0);
    const t = (await templateFromWorkout({ ...meta(USERS.marine), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleYesterday }, { category: 'endurance' })).body as { id: string };
    expect((await readTemplate(USERS.marine, WORKSPACE_A, t.id))).toMatchObject({ category: 'endurance', workout: { title: 'Endurance fondamentale' } });
    expect(await codeOf(templateFromWorkout({ ...meta(USERS.hugo), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleYesterday }, {}))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('niveau (D-214) : donné à la création, à l’enregistrement depuis un élève, changé puis retiré', async () => {
    const c = (await createTemplate(meta(USERS.marine), { category: 'strength', level: 'beginner', workout: { sport: 'strength', title: 'Full body niveau 1', intervals: [] } })).body as { id: string };
    expect((await readTemplate(USERS.marine, WORKSPACE_A, c.id))?.level).toBe('beginner');
    expect(await codeOf(createTemplate(meta(USERS.marine), { level: 'expert', workout }))).toBe('INVALID_FIELDS');
    await updateTemplate({ ...meta(USERS.marine), templateId: c.id }, { expectedRevision: 1, category: 'other' });
    expect((await readTemplate(USERS.marine, WORKSPACE_A, c.id))?.level).toBe('beginner'); // absent : le niveau reste
    await updateTemplate({ ...meta(USERS.marine), templateId: c.id }, { expectedRevision: 2, level: 'advanced' });
    expect((await readTemplate(USERS.marine, WORKSPACE_A, c.id))?.level).toBe('advanced');
    await updateTemplate({ ...meta(USERS.marine), templateId: c.id }, { expectedRevision: 3, level: null });
    expect((await readTemplate(USERS.marine, WORKSPACE_A, c.id))?.level).toBeNull();
    const f = (await templateFromWorkout({ ...meta(USERS.marine), athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleYesterday }, { category: 'endurance', level: 'intermediate' })).body as { id: string };
    expect(await readTemplate(USERS.marine, WORKSPACE_A, f.id)).toMatchObject({ level: 'intermediate', category: 'endurance' });
    // Niveau de l’élève : lu par son coach seulement.
    const lv = await athleteLevels(USERS.marine, WORKSPACE_A, ATHLETES.camille);
    expect(lv).toHaveProperty('bySport');
    expect(await athleteLevels(USERS.hugo, WORKSPACE_A, ATHLETES.camille)).toEqual({ bySport: {}, fallback: null });
  });

  it('séance CoachOS (D-214) : copiée une fois, exercices ajoutés et reliés ; jamais par un élève ni un autre espace', async () => {
    const id = 'coachos-fb-machines-a';
    const src = coachosSession(id)!;
    const r = await copyCoachosSession(meta(USERS.marine), { sessionId: id });
    expect(r.status).toBe(201);
    const { id: tid } = r.body as { id: string };
    const t = (await readTemplate(USERS.marine, WORKSPACE_A, tid))!;
    expect(t).toMatchObject({ level: 'beginner', category: 'strength', meta: { source: 'coachos', session: id }, workout: { title: src.workout.title, sport: 'strength' } });
    // Chaque exercice de la copie est relié à un exercice du coach, qui garde la clé du catalogue (dessin, conseils).
    const flat = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'repeat' ? flat(b.steps) : [b]));
    const linked = flat(t.workout.intervals as Block[]).flatMap((x) => (x.exercise ? [x.exercise] : []));
    expect(linked.length).toBeGreaterThan(4);
    expect(linked.every((e) => e.id)).toBe(true);
    const mine = await listExercises(USERS.marine, WORKSPACE_A);
    for (const k of src.keys) expect(mine.some((x) => x.starterKey === k)).toBe(true);
    // Deuxième demande : la copie existante, rien de doublé.
    const again = await copyCoachosSession(meta(USERS.marine), { sessionId: id });
    expect(again).toMatchObject({ status: 200, body: { id: tid, existing: true } });
    expect((await listExercises(USERS.marine, WORKSPACE_A)).length).toBe(mine.length);
    // La séance CoachOS d’origine ne change pas quand le coach modifie sa copie.
    await updateTemplate({ ...meta(USERS.marine), templateId: tid }, { expectedRevision: 1, workout: { ...t.workout, title: 'Ma version' } });
    expect(coachosSession(id)!.workout.title).toBe('Full body machines A');
    expect(await codeOf(copyCoachosSession(meta(USERS.marine), { sessionId: 'coachos-nexiste-pas' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyCoachosSession(meta(USERS.marine), { sessionId: tid }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyCoachosSession(meta(USERS.camille), { sessionId: id }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(copyCoachosSession(meta(USERS.hugo), { sessionId: id }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await readTemplate(USERS.hugo, WORKSPACE_A, tid)).toBeNull();
  });

  it('séance CoachOS d’endurance (bibliothèque, tranche 2) : copiée avec son sport, sa catégorie et ses zones ; jamais par un élève', async () => {
    const id = 'coachos-velo-sweet-spot';
    const src = coachosSession(id)!;
    const r = await copyCoachosSession(meta(USERS.marine), { sessionId: id });
    expect(r.status).toBe(201);
    const { id: tid } = r.body as { id: string };
    const t = (await readTemplate(USERS.marine, WORKSPACE_A, tid))!;
    expect(t).toMatchObject({ level: 'intermediate', category: 'tempo', meta: { source: 'coachos', session: id }, workout: { title: src.workout.title, sport: 'cycling' } });
    expect(t.workout.intervals).toEqual(src.workout.intervals);
    const swim = await copyCoachosSession(meta(USERS.marine), { sessionId: 'coachos-nat-css-10x100' });
    const s2 = (await readTemplate(USERS.marine, WORKSPACE_A, (swim.body as { id: string }).id))!;
    expect(s2).toMatchObject({ category: 'threshold', workout: { sport: 'swimming' } });
    expect(await codeOf(copyCoachosSession(meta(USERS.camille), { sessionId: id }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(copyCoachosSession(meta(USERS.hugo), { sessionId: id }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('semaine type (D-051) : enregistrée depuis un élève, appliquée à un autre en brouillons, renommée puis archivée', async () => {
    const monday = weekStart(todayIn(TIME_ZONE));
    const camilleWeek = (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, monday, addDays(monday, 6))).filter((w) => !w.canceled);
    expect(camilleWeek.length).toBeGreaterThan(0);
    const r = await weekFromAthlete(meta(USERS.marine), { athleteId: ATHLETES.camille, monday, title: 'Semaine de reprise' });
    const t = r.body as { id: string; revision: number; sessions: number };
    expect(t.sessions).toBe(camilleWeek.length);
    const [tpl] = await listWeekTemplates(USERS.marine, WORKSPACE_A);
    expect(tpl).toMatchObject({ id: t.id, title: 'Semaine de reprise' });
    expect(tpl!.days.map((d) => d.workout.title).sort()).toEqual(camilleWeek.map((w) => w.title).sort());

    // Appliquée à Noah deux semaines plus tard : brouillons aux mêmes jours, invisibles pour lui.
    const target = addDays(monday, 14);
    const a = await applyWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { athleteId: ATHLETES.noah, monday: target });
    const created = (a.body as { created: { workoutId: string; localDate: string }[] }).created;
    expect(created.map((c) => c.localDate).sort()).toEqual(tpl!.days.map((d) => addDays(target, d.offset)).sort());
    const noahWeek = await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.noah, target, addDays(target, 6));
    expect(noahWeek.filter((w) => created.some((c) => c.workoutId === w.id)).every((w) => w.status === 'draft')).toBe(true);
    expect(await athleteSchedule(USERS.noah, WORKSPACE_A, ATHLETES.noah, target, addDays(target, 6))).toHaveLength(0);

    // Refus : jour autre qu’un lundi, semaine vide, autre espace, élève, élève non suivi.
    expect(await codeOf(weekFromAthlete(meta(USERS.marine), { athleteId: ATHLETES.camille, monday: addDays(monday, 1), title: 'x' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(weekFromAthlete(meta(USERS.marine), { athleteId: ATHLETES.camille, monday: addDays(monday, 70), title: 'x' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(applyWeekTemplate({ ...meta(USERS.hugo), templateId: t.id }, { athleteId: ATHLETES.noah, monday: target }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(applyWeekTemplate({ ...meta(USERS.camille), templateId: t.id }, { athleteId: ATHLETES.camille, monday: target }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(applyWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { athleteId: ATHLETES.lea, monday: target }))).toBe('RESOURCE_NOT_VISIBLE');

    // Renommée, puis archivée : plus applicable ; révision périmée refusée.
    await updateWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { expectedRevision: 1, title: 'Reprise douce' });
    expect(await codeOf(updateWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { expectedRevision: 1, archive: true }))).toBe('CONFLICT_OR_QUOTA');
    await updateWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { expectedRevision: 2, archive: true });
    expect(await listWeekTemplates(USERS.marine, WORKSPACE_A)).toHaveLength(0);
    expect((await listWeekTemplates(USERS.marine, WORKSPACE_A, true))[0]).toMatchObject({ title: 'Reprise douce', archived: true });
    expect(await codeOf(applyWeekTemplate({ ...meta(USERS.marine), templateId: t.id }, { athleteId: ATHLETES.noah, monday: target }))).toBe('INVALID_FIELDS');
    // Les séances de bibliothèque ne sont pas mêlées aux semaines types.
    expect((await listLibrary(USERS.marine, WORKSPACE_A)).some((x) => x.id === t.id)).toBe(false);
  });

  it('bloc de plusieurs semaines (D-083) : enregistré sur 3 semaines, appliqué avec le décalage de chaque semaine', async () => {
    const monday = weekStart(todayIn(TIME_ZONE));
    const span = (await coachWeek(USERS.marine, WORKSPACE_A, ATHLETES.camille, addDays(monday, -7), addDays(monday, 13))).filter((w) => !w.canceled);
    const r = await weekFromAthlete(meta(USERS.marine), { athleteId: ATHLETES.camille, monday: addDays(monday, -7), title: 'Bloc reprise 3 semaines', weeks: 3 });
    expect((r.body as { sessions: number }).sessions).toBe(span.length);
    const tpl = (await listWeekTemplates(USERS.marine, WORKSPACE_A)).find((t) => t.title === 'Bloc reprise 3 semaines')!;
    expect(tpl.weeks).toBe(3);
    expect(Math.max(...tpl.days.map((d) => d.offset))).toBeGreaterThanOrEqual(7);
    const target = addDays(monday, 28);
    const a = await applyWeekTemplate({ ...meta(USERS.marine), templateId: tpl.id }, { athleteId: ATHLETES.noah, monday: target });
    const created = (a.body as { created: { localDate: string }[] }).created;
    expect(created.map((c) => c.localDate).sort()).toEqual(tpl.days.map((d) => addDays(target, d.offset)).sort());
    expect(await codeOf(weekFromAthlete(meta(USERS.marine), { athleteId: ATHLETES.camille, monday, title: 'x', weeks: 53 }))).toBe('INVALID_FIELDS');
  });

  it('programme CoachOS (décision 2026-12-08-programmes-coachos) : copié en semaine type reliée au catalogue, donné en brouillons ; jamais par un élève', async () => {
    const id = 'coachos-prog-cf-debuter-6';
    const p = coachosProgram(id)!;
    const r = await copyCoachosProgram(meta(USERS.marine), { programId: id });
    expect(r.status).toBe(201);
    const { id: tid, offsets } = r.body as { id: string; offsets: number[] };
    expect(offsets).toEqual(p.days.map((d) => d.offset));
    const t = (await listWeekTemplates(USERS.marine, WORKSPACE_A)).find((w) => w.id === tid)!;
    expect(t).toMatchObject({ title: 'Débuter le CrossFit en 6 semaines', weeks: 6, program: id, notes: p.notes });
    expect(t.days).toHaveLength(p.days.length);
    expect(t.days[0]!.workout.instructions).toMatch(/^Semaine 1 sur 6 · Les fondamentaux/);
    // Les exercices du catalogue rejoignent la bibliothèque du coach et la séance s’y relie.
    const named = (t.days.flatMap((d) => d.workout.intervals as Block[]).flatMap((b) => (b.type === 'repeat' ? b.steps : [b])) as Step[]).filter((x) => x.exercise);
    expect(named.length).toBeGreaterThan(10);
    expect(named.filter((x) => x.exercise?.name === 'Overhead squat').every((x) => x.exercise?.id)).toBe(true);
    // Une seule copie active par programme.
    const again = await copyCoachosProgram(meta(USERS.marine), { programId: id });
    expect(again).toMatchObject({ status: 200, body: { id: tid, existing: true } });
    // Donné à Noah à partir d’un lundi : un brouillon par séance, aux bons jours.
    const target = addDays(weekStart(todayIn(TIME_ZONE)), 70);
    const a = await applyWeekTemplate({ ...meta(USERS.marine), templateId: tid }, { athleteId: ATHLETES.noah, monday: target });
    const created = (a.body as { created: { localDate: string }[] }).created;
    expect(created.map((c) => c.localDate)).toEqual(p.days.map((d) => addDays(target, d.offset)));
    expect(await codeOf(copyCoachosProgram(meta(USERS.marine), { programId: 'coachos-prog-nexiste-pas' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyCoachosProgram(meta(USERS.marine), { programId: 'coachos-cf-ref-fran' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(copyCoachosProgram(meta(USERS.camille), { programId: id }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(copyCoachosProgram(meta(USERS.hugo), { programId: id }))).toBe('RESOURCE_NOT_VISIBLE');
  });
});
