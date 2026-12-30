import { randomUUID } from 'node:crypto';
import { addDays, dayLoad, formatEstimate, nextSlot, todayIn, weekStart, workDate } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, readAs, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A } from './db/fixtures';
import { AppError } from './errors';
import { confirmLevel, createGoal, createNote, createTeam, deleteNote, setTeamMember, updateGoal, updateTeam } from './commands/portfolio';
import { createAppointment, createTask, saveAutoRuleSettings, snoozeAutoTask, updateAppointment, updateTask } from './commands/tasks';
import { athleteFile, autoRuleSettings, home, portfolio } from './repo/portfolio';
import { confirmBilan, readAthleteProfile, saveAthleteProfile } from './commands/athlete-profile';

// Lots G et H (D-032) : droits, règles et lectures.

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
async function codeOf(p: Promise<unknown>) {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
}
const idOf = (r: { body: unknown }) => (r.body as { id?: string; item?: { id: string } }).id ?? (r.body as { item: { id: string } }).item.id;

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('lot G · groupes, niveaux, objectifs, notes', () => {
  let marathon = '', mardi = '';

  it('D-178 · sans bilan, le sport vient de ses séances ; sans séance, il reste inconnu', async () => {
    const roster = (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster;
    const camille = roster.find((r) => r.id === ATHLETES.camille)!;
    expect(camille.sport).toBeNull();
    expect(camille.sessionSport).toBe('running');
    expect(roster.find((r) => r.name === 'Inès Martin')!.sessionSport).toBeNull();
  });

  it('le propriétaire crée des groupes ; nom unique ; ni élève ni coach d’un autre espace', async () => {
    marathon = idOf(await createTeam(meta(USERS.marine), { name: 'Préparation marathon' }));
    mardi = idOf(await createTeam(meta(USERS.marine), { name: 'Groupe du mardi' }));
    expect(await codeOf(createTeam(meta(USERS.marine), { name: 'préparation MARATHON' }))).toBe('CONFLICT_OR_QUOTA');
    expect(await codeOf(createTeam(meta(USERS.camille), { name: 'Pirates' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createTeam(meta(USERS.hugo), { name: 'Pirates' }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('un élève appartient à deux groupes ; vue d’ensemble ; retrait ; archivage', async () => {
    await setTeamMember({ ...meta(USERS.marine), teamId: marathon, athleteId: ATHLETES.camille }, true);
    await setTeamMember({ ...meta(USERS.marine), teamId: mardi, athleteId: ATHLETES.camille }, true);
    await setTeamMember({ ...meta(USERS.marine), teamId: mardi, athleteId: ATHLETES.noah }, true);
    let p = await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE);
    expect(p.roster.find((a) => a.id === ATHLETES.camille)!.teams.map((t) => t.name).sort()).toEqual(['Groupe du mardi', 'Préparation marathon']);
    expect(p.teams.find((t) => t.id === mardi)).toMatchObject({ members: 2, archived: false });
    await setTeamMember({ ...meta(USERS.marine), teamId: mardi, athleteId: ATHLETES.noah }, false);
    // « Groupe du mardi » placé avant « Préparation marathon ».
    await updateTeam({ ...meta(USERS.marine), teamId: mardi }, { sortOrder: 0 });
    expect((await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).teams.slice(0, 2).map((t) => t.name)).toEqual(['Groupe du mardi', 'Préparation marathon']);
    await updateTeam({ ...meta(USERS.marine), teamId: marathon }, { name: 'Marathon de printemps', sortOrder: 0 });
    await updateTeam({ ...meta(USERS.marine), teamId: mardi }, { archived: true });
    p = await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE);
    expect(p.roster.find((a) => a.id === ATHLETES.camille)!.teams.map((t) => t.name)).toEqual(['Marathon de printemps']);
    expect(p.teams.find((t) => t.id === mardi)!.archived).toBe(true);
    expect(await codeOf(setTeamMember({ ...meta(USERS.marine), teamId: mardi, athleteId: ATHLETES.noah }, true))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    expect(await codeOf(setTeamMember({ ...meta(USERS.hugo), teamId: marathon, athleteId: ATHLETES.camille }, true))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('le dossier d’un élève dit la même chose que la liste, sans lire les autres ; fermé à un autre coach et à l’élève', async () => {
    const listed = (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((a) => a.id === ATHLETES.camille)!;
    const file = await athleteFile(USERS.marine, WORKSPACE_A, ATHLETES.camille, TIME_ZONE);
    expect(file.entry).toEqual(listed);
    expect(listed.heavyReviews).toBeLessThanOrEqual(listed.openReviews);
    const other = await athleteFile(USERS.hugo, WORKSPACE_A, ATHLETES.camille, TIME_ZONE);
    expect(other).toMatchObject({ entry: null, goals: [], notes: [], appointments: [], recentFeedback: [] });
  });

  it('le coach confirme un niveau par sport ; l’élève le lit ; personne d’autre ne l’écrit', async () => {
    const r = await confirmLevel({ ...meta(USERS.marine), athleteId: ATHLETES.camille }, { sport: 'trail', level: 'advanced' });
    expect(r.body).toMatchObject({ item: { sport: 'trail', level: 'advanced' } });
    const seen = await readAs(USERS.camille, (tx) => tx.query('select level from public.athlete_sport_levels where athlete_id = $1', [ATHLETES.camille]));
    expect(seen.rows).toEqual([{ level: 'advanced' }]);
    expect(await codeOf(confirmLevel({ ...meta(USERS.camille), athleteId: ATHLETES.camille }, { sport: 'trail', level: 'competitive' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(confirmLevel({ ...meta(USERS.hugo), athleteId: ATHLETES.camille }, { sport: 'trail', level: 'competitive' }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('objectif visible par l’élève ; atteint ; note privée invisible pour l’élève puis effacée', async () => {
    const g = idOf(await createGoal({ ...meta(USERS.marine), athleteId: ATHLETES.camille }, { title: 'Trail des Fagnes 30 km', sport: 'trail', targetDate: '2027-04-18' }));
    await updateGoal({ ...meta(USERS.marine), athleteId: ATHLETES.camille, goalId: g }, { state: 'achieved' });
    const goals = await readAs(USERS.camille, (tx) => tx.query<{ state: string }>('select state from public.goals where id = $1', [g]));
    expect(goals.rows[0]?.state).toBe('achieved');
    const n = idOf(await createNote({ ...meta(USERS.marine), athleteId: ATHLETES.camille }, { body: 'Préfère les séances le matin.' }));
    const asAthlete = await readAs(USERS.camille, (tx) => tx.query('select id from public.coach_notes'));
    expect(asAthlete.rows).toHaveLength(0);
    expect((await athleteFile(USERS.marine, WORKSPACE_A, ATHLETES.camille, TIME_ZONE)).notes.map((x) => x.body)).toContain('Préfère les séances le matin.');
    expect(await codeOf(deleteNote({ ...meta(USERS.hugo), athleteId: ATHLETES.camille, noteId: n }))).toBe('RESOURCE_NOT_VISIBLE');
    await deleteNote({ ...meta(USERS.marine), athleteId: ATHLETES.camille, noteId: n });
    expect((await athleteFile(USERS.marine, WORKSPACE_A, ATHLETES.camille, TIME_ZONE)).notes).toHaveLength(0);
  });
});

describe('lot H · tâches, suivis automatiques, rendez-vous', () => {
  const today = todayIn(TIME_ZONE);

  it('tâche liée à un élève : transitions vérifiées, conflit de révision, autre espace refusé', async () => {
    const r = await createTask(meta(USERS.marine), { title: 'Appeler Camille pour son objectif', kind: 'call', athleteId: ATHLETES.camille, dueOn: addDays(today, -1), priority: 2 });
    const id = idOf(r);
    const h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks[0]).toMatchObject({ source: 'manual', title: 'Appeler Camille pour son objectif' });
    expect(await codeOf(updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 9, status: 'done' }))).toBe('CONFLICT_OR_QUOTA');
    await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 1, status: 'done' });
    expect(await codeOf(updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 2, status: 'in_progress' }))).toBe('INVALID_FIELDS');
    await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 2, status: 'todo', dueOn: null });
    expect(await codeOf(updateTask({ ...meta(USERS.hugo), taskId: id }, { expectedRevision: 3, status: 'done' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createTask(meta(USERS.hugo), { title: 'x', kind: 'other', athleteId: ATHLETES.camille }))).toBe('RESOURCE_NOT_VISIBLE');
    const hidden = await readAs(USERS.camille, (tx) => tx.query('select id from public.coach_tasks'));
    expect(hidden.rows).toHaveLength(0);
  });

  it('tâche récurrente (CE-H-06) : la clôture crée l’occurrence suivante, une seule fois ; échéance obligatoire', async () => {
    expect(await codeOf(createTask(meta(USERS.marine), { title: 'Bilan mensuel', kind: 'call', recurrence: 'monthly' }))).toBe('INVALID_FIELDS');
    const r = await createTask(meta(USERS.marine), { title: 'Bilan mensuel avec Camille', kind: 'call', athleteId: ATHLETES.camille, dueOn: '2027-01-31', recurrence: 'monthly' });
    const id = idOf(r);
    expect(await codeOf(updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 1, dueOn: null }))).toBe('INVALID_FIELDS');
    const done = await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 1, status: 'done' });
    const next = (done.body as { next: { id: string; dueOn: string; recurrence: string; status: string } }).next;
    expect(next).toMatchObject({ dueOn: '2027-02-28', recurrence: 'monthly', status: 'todo' }); // fin de mois respectée
    const h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.filter((t) => t.title === 'Bilan mensuel avec Camille').map((t) => t.dueOn)).toEqual(['2027-02-28']);
    // Rouvrir puis refaire la même tâche crée une nouvelle occurrence suivante ; une tâche sans récurrence n’en crée pas.
    const plain = await createTask(meta(USERS.marine), { title: 'Une seule fois', kind: 'other', dueOn: '2027-01-10' });
    expect((await updateTask({ ...meta(USERS.marine), taskId: idOf(plain) }, { expectedRevision: 1, status: 'done' })).body).toMatchObject({ next: null });
  });

  it('créneau de travail et durée estimée (D-065) : distincts de l’échéance, dans l’agenda, suivis par la récurrence', async () => {
    expect(formatEstimate(45)).toBe('45 min');
    expect(formatEstimate(90)).toBe('1 h 30');
    expect(formatEstimate(120)).toBe('2 h');
    expect(nextSlot('2027-01-31', '2027-02-28', '2027-01-29')).toBe('2027-02-26');
    expect(workDate({ dueOn: '2027-01-10', slotOn: '2027-01-08' })).toBe('2027-01-08');
    expect(workDate({ dueOn: '2027-01-10', slotOn: '2027-01-12' })).toBe('2027-01-10'); // créneau après l’échéance : l’échéance prime
    expect(workDate({ dueOn: null, slotOn: '2027-01-12' })).toBe('2027-01-12');
    expect(workDate({ dueOn: '2027-01-10', slotOn: '2027-01-05' }, '2027-01-07')).toBe('2027-01-10'); // créneau passé : l’échéance revient
    expect(dayLoad([{ dueOn: '2027-01-10', slotOn: '2027-01-08', estimateMin: 30 }, { dueOn: '2027-01-08', estimateMin: 15 }, { dueOn: '2027-01-07' }], '2027-01-08'))
      .toEqual({ minutes: 45, count: 3, unknown: 1 });
    // Heure sans jour : refusée ; estimation hors bornes : refusée.
    expect(await codeOf(createTask(meta(USERS.marine), { title: 'X', kind: 'other', slotTime: '14:00' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(createTask(meta(USERS.marine), { title: 'X', kind: 'other', estimateMin: 2 }))).toBe('INVALID_FIELDS');
    const slot = addDays(today, 1);
    const r = await createTask(meta(USERS.marine), { title: 'Préparer le bloc de Noah', kind: 'program', athleteId: ATHLETES.noah, dueOn: addDays(today, 3), slotOn: slot, slotTime: '14:30', estimateMin: 45, recurrence: 'weekly' });
    expect((r.body as { item: object }).item).toMatchObject({ slotOn: slot, slotTime: '14:30', estimateMin: 45 });
    const id = idOf(r);
    let h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(slot));
    expect(h.week.find((d) => d.date === slot)!.slots).toEqual([expect.objectContaining({ title: 'Préparer le bloc de Noah', time: '14:30', estimateMin: 45 })]);
    expect(h.tasks.find((t) => t.id === id)).toMatchObject({ slotOn: slot, slotTime: '14:30', estimateMin: 45 });
    // Retirer le jour retire l’heure ; une heure seule ensuite est refusée.
    const up = await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 1, slotOn: null });
    expect((up.body as { item: object }).item).toMatchObject({ slotOn: null, slotTime: null, estimateMin: 45 });
    expect(await codeOf(updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 2, slotTime: '09:00' }))).toBe('INVALID_FIELDS');
    await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 2, slotOn: slot, slotTime: '09:00', estimateMin: 60 });
    // Clôture : l’occurrence suivante garde le même écart créneau/échéance, l’heure et l’estimation.
    const done = await updateTask({ ...meta(USERS.marine), taskId: id }, { expectedRevision: 3, status: 'done' });
    expect((done.body as { next: object }).next).toMatchObject({ dueOn: addDays(today, 10), slotOn: addDays(slot, 7), slotTime: '09:00', estimateMin: 60 });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(slot));
    expect(h.week.flatMap((d) => d.slots).some((x) => x.title === 'Préparer le bloc de Noah' && x.time === '09:00' && h.week.find((d) => d.slots.includes(x))!.date === slot)).toBe(false);
  });

  it('suivis automatiques uniques par règle et objet, reportables, clos quand l’objet est résolu', async () => {
    let h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    const keys = h.tasks.filter((t) => t.source === 'auto').map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    const noahGap = h.tasks.find((t) => t.rule === 'profile_missing' && t.athlete?.id === ATHLETES.noah) ?? h.tasks.find((t) => t.source === 'auto' && t.athlete?.id === ATHLETES.noah);
    expect(noahGap).toBeTruthy();
    await snoozeAutoTask({ ...meta(USERS.marine), sourceRef: noahGap!.ref }, { rule: noahGap!.rule, until: addDays(today, 3) });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.key === noahGap!.key)).toBe(false);
    await snoozeAutoTask({ ...meta(USERS.marine), sourceRef: noahGap!.ref }, { rule: noahGap!.rule, until: null });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => t.key === noahGap!.key)).toBe(true);
    // Objet résolu : Noah envoie son bilan → « Confirmer le bilan » (D-059) ; une fois confirmé, plus de tâche, niveau confirmé avec.
    await saveAthleteProfile({ ...meta(USERS.noah) }, { sport: 'cycling', level: 'intermediate', experience: '1to3', weeklySessions: '2to3' });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.filter((t) => t.rule === 'bilan_confirm' && t.athlete?.id === ATHLETES.noah)).toHaveLength(1);
    expect(h.tasks.some((t) => t.rule === 'level_unconfirmed' && t.athlete?.id === ATHLETES.noah)).toBe(false);
    const prof = await readAthleteProfile(USERS.marine, WORKSPACE_A, ATHLETES.noah);
    await confirmBilan({ ...meta(USERS.marine), athleteId: ATHLETES.noah }, { expectedRevision: prof!.revision });
    h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today));
    expect(h.tasks.some((t) => (t.rule === 'bilan_confirm' || t.rule === 'level_unconfirmed') && t.athlete?.id === ATHLETES.noah)).toBe(false);
    expect((await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((r) => r.id === ATHLETES.noah)!.levels).toEqual([{ sport: 'cycling', level: 'intermediate' }]);
    // Le coach peut toujours fixer un autre niveau ensuite.
    await confirmLevel({ ...meta(USERS.marine), athleteId: ATHLETES.noah }, { sport: 'cycling', level: 'advanced' });
  });

  it('rendez-vous à l’heure locale, dans l’agenda de la semaine ; compte rendu ; autre coach refusé', async () => {
    const day = addDays(today, 1);
    const r = await createAppointment(meta(USERS.marine), {
      athleteId: ATHLETES.camille, title: 'Bilan d’objectif', kind: 'video', startsLocal: `${day}T18:30`, timeZone: TIME_ZONE, durationMin: 30,
      videoUrl: 'https://visio.exemple.test/bilan', prepNotes: 'Revoir les 4 dernières semaines',
    });
    const id = idOf(r);
    const h = await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(day));
    const slot = h.week.find((d) => d.date === day)!.appointments[0]!;
    expect(slot).toMatchObject({ title: 'Bilan d’objectif', localTime: '18:30', athleteName: 'Camille Laurent' });
    await updateAppointment({ ...meta(USERS.marine), appointmentId: id }, { expectedRevision: 1, status: 'done', report: 'Objectif confirmé, 3 séances par semaine.' });
    expect((await athleteFile(USERS.marine, WORKSPACE_A, ATHLETES.camille, TIME_ZONE)).appointments[0]).toMatchObject({ status: 'done', report: 'Objectif confirmé, 3 séances par semaine.' });
    expect(await codeOf(updateAppointment({ ...meta(USERS.hugo), appointmentId: id }, { expectedRevision: 2, status: 'canceled' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(createAppointment(meta(USERS.marine), { athleteId: ATHLETES.lea, title: 'x', kind: 'call', startsLocal: `${day}T10:00`, timeZone: TIME_ZONE, durationMin: 15 }))).toBe('RESOURCE_NOT_VISIBLE');
    const athleteView = await readAs(USERS.camille, (tx) => tx.query('select id from public.appointments'));
    expect(athleteView.rows).toHaveLength(0);
  });

  it('questionnaire reçu → « Planifier l’appel de bienvenue », clos par un rendez-vous, rouvert s’il est annulé (D-038)', async () => {
    const onboarding = async () => (await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today))).tasks.filter((t) => t.rule === 'onboarding_call' && t.athlete?.id === ATHLETES.noah);
    // Noah a rempli son questionnaire dans le test précédent, sans rendez-vous.
    const [task] = await onboarding();
    expect(task).toMatchObject({ kind: 'call', ref: ATHLETES.noah, athlete: { timeZone: TIME_ZONE } });
    const r = await createAppointment(meta(USERS.marine), { athleteId: ATHLETES.noah, title: 'Appel de bienvenue', kind: 'video', startsLocal: `${addDays(today, 2)}T18:00`, timeZone: TIME_ZONE, durationMin: 30 });
    expect(await onboarding()).toHaveLength(0);
    await updateAppointment({ ...meta(USERS.marine), appointmentId: idOf(r) }, { expectedRevision: 1, status: 'canceled' });
    expect(await onboarding()).toHaveLength(1);
    // « Pas besoin d’appel » : mise en attente longue.
    await snoozeAutoTask({ ...meta(USERS.marine), sourceRef: ATHLETES.noah }, { rule: 'onboarding_call', until: addDays(today, 3650) });
    expect(await onboarding()).toHaveLength(0);
  });

  it('réglage des suivis (CE-H-04) : délai pris en compte, règle désactivée puis réactivée, bornes et droits', async () => {
    const tasks = async () => (await home(USERS.marine, WORKSPACE_A, TIME_ZONE, weekStart(today))).tasks;
    expect(await autoRuleSettings(USERS.marine, WORKSPACE_A)).toMatchObject({
      message_reply: { enabled: true, delayDays: 1 }, invite_pending: { enabled: true, delayDays: 3 }, vma_missing: { enabled: true, delayDays: null },
    });
    // Audit UX du 13 décembre : une fiche seule (aucun lien créé) n’a rien à relancer ; le suivi naît avec le lien.
    expect((await tasks()).some((t) => t.rule === 'invite_pending' && t.athlete?.id === ATHLETES.ines)).toBe(false);
    expect((await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((a) => a.id === ATHLETES.ines)!.invite).toBe('none');
    const { issueInvitation } = await import('./commands/invitations');
    await issueInvitation({ ...meta(USERS.marine), workspaceId: WORKSPACE_A, athleteId: ATHLETES.ines, appOrigin: 'http://localhost:3000' }, { email: 'ines@demo.coachos.test', delivery: 'link' });
    expect((await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((a) => a.id === ATHLETES.ines)!.invite).toBe('pending');
    const invite = (await tasks()).find((t) => t.rule === 'invite_pending' && t.athlete?.id === ATHLETES.ines)!;
    expect(invite).toBeTruthy();
    expect(invite.dueOn).toBe(addDays(today, 3));
    const save = (actor: string, rules: unknown[]) => saveAutoRuleSettings(meta(actor), { rules });

    // Délai porté de 3 à 10 jours : échéance décalée de 7 jours ; horizon de 21 jours pour « Préparer les prochaines séances ».
    const r = await save(USERS.marine, [{ rule: 'invite_pending', enabled: true, delayDays: 10 }, { rule: 'no_upcoming', enabled: true, delayDays: 21 }]);
    expect((r.body as { rules: { rule: string; delayDays: number }[] }).rules.find((x) => x.rule === 'invite_pending')!.delayDays).toBe(10);
    let all = await tasks();
    expect(all.find((t) => t.key === invite.key)!.dueOn).toBe(addDays(invite.dueOn!, 7));
    for (const t of all.filter((x) => x.rule === 'no_upcoming')) expect(t.reason).toContain('21 prochains jours');

    // Règle désactivée : plus aucun suivi de ce type ; réactivée : il revient.
    await save(USERS.marine, [{ rule: 'invite_pending', enabled: false, delayDays: 10 }]);
    expect((await tasks()).some((t) => t.rule === 'invite_pending')).toBe(false);
    await save(USERS.marine, [{ rule: 'invite_pending', enabled: true, delayDays: 3 }, { rule: 'no_upcoming', enabled: true, delayDays: 7 }]);
    all = await tasks();
    expect(all.find((t) => t.key === invite.key)!.dueOn).toBe(invite.dueOn);

    // Bornes : délai hors limites, délai sur une règle sans délai, règle en double.
    expect(await codeOf(save(USERS.marine, [{ rule: 'feedback_review', enabled: true, delayDays: 99 }]))).toBe('INVALID_FIELDS');
    expect(await codeOf(save(USERS.marine, [{ rule: 'vma_missing', enabled: true, delayDays: 2 }]))).toBe('INVALID_FIELDS');
    expect(await codeOf(save(USERS.marine, [{ rule: 'invite_pending', enabled: true, delayDays: 3 }, { rule: 'invite_pending', enabled: false, delayDays: 3 }]))).toBe('INVALID_FIELDS');
    // Droits : ni l’élève ni un coach d’un autre espace ; réglage invisible pour l’élève.
    expect(await codeOf(save(USERS.camille, [{ rule: 'invite_pending', enabled: false, delayDays: 3 }]))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(save(USERS.hugo, [{ rule: 'invite_pending', enabled: false, delayDays: 3 }]))).toBe('RESOURCE_NOT_VISIBLE');
    expect((await readAs(USERS.camille, (tx) => tx.query('select 1 from public.auto_rule_settings'))).rows).toHaveLength(0);
  });
});

describe('D-202 · à préparer : les 7 jours après aujourd’hui ; une séance du jour faite n’est plus « prochaine »', () => {
  it('le retour envoyé retire la séance du jour de « prochaine » ; le compte ne regarde que la suite', async () => {
    const { saveFeedback } = await import('./commands/feedback');
    const { SEED_WORKOUTS } = await import('./db/seed');
    const camille = async () => (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.find((r) => r.id === ATHLETES.camille)!;
    const day = todayIn(TIME_ZONE);
    const before = await camille();
    expect(before.nextWorkout).toBe(day);
    await saveFeedback({ actorId: USERS.camille, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A, athleteId: ATHLETES.camille, workoutId: SEED_WORKOUTS.camilleToday } as never,
      { publishedRevision: 1, state: 'completed', durationSeconds: 1800 });
    const after = await camille();
    expect(after.upcoming7).toBe(before.upcoming7);
    expect(after.nextWorkout).not.toBe(day);
    // La séance du jour ne compte jamais dans les 7 jours à préparer : seule la suite compte.
    const sansSuite = (await portfolio(USERS.marine, WORKSPACE_A, TIME_ZONE)).roster.filter((r) => r.state === 'active' && !r.upcoming7);
    for (const r of sansSuite) expect(r.nextWorkout === null || r.nextWorkout === day || r.nextWorkout > addDays(day, 7)).toBe(true);
  });
});

describe('D-274 · « Mon calendrier » du coach : séances et courses de ses élèves, rien d’un autre espace', () => {
  it('le coach voit les séances publiées de ses élèves ; un autre coach et un élève n’en voient pas d’autres', async () => {
    const { listTeamRefs, coachWeekOverview } = await import('./repo/portfolio');
    const pub = await readAs(USERS.marine, (tx) => tx.query<{ d: string; athlete_id: string }>(
      `select to_char(r.local_date, 'YYYY-MM-DD') as d, w.athlete_id from public.workouts w join public.workout_revisions r
         on r.workout_id = w.id and r.athlete_id = w.athlete_id and r.workspace_id = w.workspace_id and r.number = w.published_revision
       where w.workspace_id = $1 and not r.canceled order by r.local_date limit 1`, [WORKSPACE_A]));
    expect(pub.rows.length).toBe(1);
    const day = pub.rows[0]!.d;
    const monday = weekStart(day as never);
    const mine = await coachWeekOverview(USERS.marine, WORKSPACE_A, monday);
    expect((mine.sessions.get(day) ?? []).some((x) => x.athleteId === pub.rows[0]!.athlete_id)).toBe(true);
    const other = await coachWeekOverview(USERS.hugo, WORKSPACE_A, monday);
    expect(other.sessions.size + other.races.size).toBe(0);
    const athlete = await coachWeekOverview(USERS.noah, WORKSPACE_A, monday);
    for (const list of athlete.sessions.values()) for (const x of list) expect(x.athleteId).toBe(ATHLETES.noah);
    expect(await listTeamRefs(USERS.hugo, WORKSPACE_A)).toEqual([]);
  });

  it('chaque séance porte l’état de son dernier retour, pour le résumé du jour (décision 2026-12-08-mon-calendrier-resume)', async () => {
    const { coachWeekOverview } = await import('./repo/portfolio');
    const row = (await readAs(USERS.marine, (tx) => tx.query<{ d: string; workout_id: string; state: string }>(
      `select to_char(r.local_date, 'YYYY-MM-DD') as d, w.id as workout_id,
              (select res.state from public.workout_results res where res.workspace_id = w.workspace_id and res.workout_id = w.id order by res.created_at desc limit 1) as state
       from public.workouts w join public.workout_revisions r
         on r.workout_id = w.id and r.athlete_id = w.athlete_id and r.workspace_id = w.workspace_id and r.number = w.published_revision
       where w.workspace_id = $1 and not r.canceled
         and exists (select 1 from public.workout_results res where res.workspace_id = w.workspace_id and res.workout_id = w.id)
       order by r.local_date limit 1`, [WORKSPACE_A]))).rows[0]!;
    const o = await coachWeekOverview(USERS.marine, WORKSPACE_A, weekStart(row.d as never));
    const s = (o.sessions.get(row.d) ?? []).find((x) => x.workoutId === row.workout_id);
    expect(s?.result).toBe(row.state);
    const none = [...o.sessions.values()].flat().filter((x) => x.result === null);
    for (const x of none) expect(x.workoutId).not.toBe(row.workout_id);
  });

  it('une course datée (objectif) apparaît le jour dit ; une annulée disparaît', async () => {
    const { coachWeekOverview } = await import('./repo/portfolio');
    const g = idOf(await createGoal({ ...meta(USERS.marine), athleteId: ATHLETES.noah }, { title: 'Gravel des Crêtes', sport: 'cycling', targetDate: '2027-05-09' }));
    let o = await coachWeekOverview(USERS.marine, WORKSPACE_A, weekStart('2027-05-09' as never));
    expect(o.races.get('2027-05-09')?.map((r) => r.id)).toContain(g);
    expect((await coachWeekOverview(USERS.hugo, WORKSPACE_A, weekStart('2027-05-09' as never))).races.size).toBe(0);
    await updateGoal({ ...meta(USERS.marine), athleteId: ATHLETES.noah, goalId: g }, { state: 'canceled' });
    o = await coachWeekOverview(USERS.marine, WORKSPACE_A, weekStart('2027-05-09' as never));
    expect(o.races.get('2027-05-09')?.map((r) => r.id) ?? []).not.toContain(g);
  });
});
