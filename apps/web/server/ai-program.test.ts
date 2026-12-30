import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { addDays, todayIn, weekStart } from '@coachos/domain';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { commandAs, openDatabase, setDb } from './db/client';
import { ATHLETES, TIME_ZONE, USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { setAnthropicClient } from './ai/client';
import { continueProgramDraft, proposeProgramDraft, publishAiProgram, reviseProgramDraft, saveAiProgram, type ProgramProposalResponse } from './commands/ai-program';
import { saveMyBackground } from './commands/athlete-background';
import { readAthleteProfile, saveAthleteProfile } from './commands/athlete-profile';

// IA-3 (D-191) : programme rédigé par l’agent pour un élève ou un groupe, relu, enregistré en brouillon.

const meta = (actorId: string, wid = WORKSPACE_A, key = randomUUID()) => ({ actorId, idempotencyKey: key, requestId: randomUUID(), workspaceId: wid });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
const monday = addDays(weekStart(todayIn(TIME_ZONE)), 7);
const athlete = (id: string) => ({ kind: 'athlete' as const, id });
let team = '';
let teamB = '';

const env = { ...process.env };
afterEach(() => {
  setAnthropicClient(null);
  for (const k of ['ANTHROPIC_API_KEY', 'COACHOS_AI']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
});
const count = async (sql: string, args: unknown[]) => Number((await commandAs(USERS.marine, (tx) => tx.query<{ n: string }>(sql, args))).rows[0]!.n);
const publishedOf = (aid: string) => count('select count(*) as n from public.workouts where workspace_id = $1 and athlete_id = $2 and published_revision is not null', [WORKSPACE_A, aid]);
const workoutsOf = (aid: string) => count('select count(*) as n from public.workouts where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, aid]);

beforeAll(async () => {
  setDb(await openDatabase());
  await commandAs(USERS.marine, async (tx) => {
    team = (await tx.query<{ id: string }>(`insert into public.teams(workspace_id, name) values ($1, 'Débutants') returning id`, [WORKSPACE_A])).rows[0]!.id;
    await tx.query('insert into public.team_athletes(workspace_id, team_id, athlete_id) values ($1, $2, $3), ($1, $2, $4)', [WORKSPACE_A, team, ATHLETES.noah, ATHLETES.camille]);
    teamB = (await tx.query<{ id: string }>(`insert into public.teams(workspace_id, name) values ($1, 'Trail') returning id`, [WORKSPACE_B])).rows[0]!.id;
  });
});

describe('programme par l’agent (IA-3)', () => {
  it('élève : brouillon de 4 semaines lu, relu, puis enregistré en brouillon (rien publié), sans doublon à la reprise', async () => {
    const r = (await proposeProgramDraft(meta(USERS.marine), { text: 'Prépare 4 semaines de force pour Camille, 3 séances par semaine, salle Basic-Fit', weeks: 4, startMonday: monday, target: athlete(ATHLETES.camille) })).body as ProgramProposalResponse;
    expect(r).toMatchObject({ source: 'simulation', status: 'ready' });
    expect(r.program.weeks).toHaveLength(4);
    expect(r.program.weeks.every((w) => w.sessions.length === 3 && w.sessions.every((s) => s.ok && s.sport === 'strength'))).toBe(true);
    expect(r.read.map((x) => x.name)).toEqual(['listerExercices', 'lireChargesRecentes']);
    expect(JSON.stringify(r)).not.toMatch(/Camille|Laurent/);
    const row = (await commandAs(USERS.marine, (tx) => tx.query<{ module: string; athlete_id: string; state: string }>('select module, athlete_id, state from public.ai_suggestions where id = $1', [r.suggestionId]))).rows[0]!;
    expect(row).toEqual({ module: 'program', athlete_id: ATHLETES.camille, state: 'ready' });

    const before = await workoutsOf(ATHLETES.camille);
    const publishedBefore = await publishedOf(ATHLETES.camille);
    const sessions = r.program.weeks.flatMap((w) => w.sessions.map((s) => ({ date: s.date, sport: s.sport, title: s.title, notation: s.notation })));
    sessions[0]!.notation = sessions[0]!.notation.replace('3×10', '3×12'); // le coach corrige avant d’enregistrer
    const key = randomUUID();
    const saved = await saveAiProgram(meta(USERS.marine, WORKSPACE_A, key), { suggestionId: r.suggestionId, sessions });
    expect(saved.body).toEqual({ created: 12, kind: 'athlete' });
    expect(await workoutsOf(ATHLETES.camille)).toBe(before + 12);
    expect(await publishedOf(ATHLETES.camille)).toBe(publishedBefore); // rien n’est publié
    await saveAiProgram(meta(USERS.marine, WORKSPACE_A, key), { suggestionId: r.suggestionId, sessions });
    expect(await workoutsOf(ATHLETES.camille)).toBe(before + 12); // reprise : pas de doublon
    expect((await commandAs(USERS.marine, (tx) => tx.query<{ state: string }>('select state from public.ai_suggestions where id = $1', [r.suggestionId]))).rows[0]!.state).toBe('accepted');
    // D-252 : « Publier » juste après : les 12 séances, une seule fois ; ni un autre coach, ni l’élève.
    expect(await codeOf(publishAiProgram(meta(USERS.hugo, WORKSPACE_B), { suggestionId: r.suggestionId }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(publishAiProgram(meta(USERS.camille), { suggestionId: r.suggestionId }))).toBe('RESOURCE_NOT_VISIBLE');
    expect((await publishAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId })).body).toEqual({ published: 12 });
    expect(await publishedOf(ATHLETES.camille)).toBe(publishedBefore + 12);
    expect((await publishAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId })).body).toEqual({ published: 0 });
  });

  it('élève sans historique : « charge à choisir » ; enregistrement refusé si une séance ne se lit pas ou sort des dates', async () => {
    const r = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force, 2 séances par semaine', weeks: 2, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(r.program.weeks[0]!.sessions[0]!.notation).toMatch(/« charge à choisir »/);
    const before = await workoutsOf(ATHLETES.noah);
    const bad = [{ date: monday, sport: 'strength', title: 'A', notation: 'fais au mieux' }, { date: addDays(monday, 30), sport: 'strength', title: 'B', notation: '3×10 squats' }];
    expect(await codeOf(saveAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId, sessions: bad }))).toBe('INVALID_FIELDS');
    expect(await workoutsOf(ATHLETES.noah)).toBe(before);
  });

  it('groupe : un brouillon par membre affecté ; groupe ou élève d’un autre espace refusés ; demande impossible : abstention', async () => {
    const r = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force pour le groupe Débutants, 2 séances par semaine', weeks: 1, startMonday: monday, target: { kind: 'team', id: team } })).body as ProgramProposalResponse;
    expect(r.status).toBe('ready');
    const groupsBefore = await count('select count(*) as n from public.group_sessions where workspace_id = $1', [WORKSPACE_A]);
    const sessions = r.program.weeks.flatMap((w) => w.sessions.map((s) => ({ date: s.date, sport: s.sport, title: s.title, notation: s.notation })));
    expect((await saveAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId, sessions })).body).toEqual({ created: 2, kind: 'team' });
    expect(await count('select count(*) as n from public.group_sessions where workspace_id = $1', [WORKSPACE_A])).toBe(groupsBefore + 2);
    // D-252 : publier le programme du groupe publie la séance de chaque membre (2 séances × 2 élèves).
    expect((await publishAiProgram(meta(USERS.marine), { suggestionId: r.suggestionId })).body).toEqual({ published: 4 });
    expect(await codeOf(proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: { kind: 'team', id: teamB } }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.lea) }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(proposeProgramDraft(meta(USERS.hugo, WORKSPACE_B), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.camille) }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(proposeProgramDraft(meta(USERS.camille), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.camille) }))).toBe('RESOURCE_NOT_VISIBLE');
    // La proposition d’un coach ne s’enregistre pas par un autre.
    expect(await codeOf(saveAiProgram(meta(USERS.hugo, WORKSPACE_B), { suggestionId: r.suggestionId, sessions }))).toBe('RESOURCE_NOT_VISIBLE');
    // Pas encore enregistré : rien à publier.
    const unsaved = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force, 1 séance par semaine', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(await codeOf(publishAiProgram(meta(USERS.marine), { suggestionId: unsaved.suggestionId }))).toBe('INVALID_FIELDS');
    const no = (await proposeProgramDraft(meta(USERS.marine), { text: '10 séances par semaine', weeks: 2, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(no).toMatchObject({ status: 'abstain' });
    expect(no.note).toMatch(/entre 1 et 6/);
  });

  it('D-240 · modifier : simulation, version 2 puis 3, version précédente marquée remplacée ; droits ; retouche introuvable refusée', async () => {
    const r = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force pour Camille, 2 séances par semaine', weeks: 2, startMonday: monday, target: athlete(ATHLETES.camille) })).body as ProgramProposalResponse;
    expect(r).toMatchObject({ version: 1, changes: [] });
    const v2 = (await reviseProgramDraft(meta(USERS.marine), { suggestionId: r.suggestionId, text: 'Camille a mal au dos : pas de soulevé de terre', edits: [] })).body as ProgramProposalResponse;
    expect(v2).toMatchObject({ source: 'simulation', status: 'ready', version: 2, changes: ['l’élève a mal au dos : pas de soulevé de terre'] });
    expect(v2.program.weeks).toHaveLength(2);
    expect(v2.program.weeks[0]!.monday).toBe(monday);
    const v3 = (await reviseProgramDraft(meta(USERS.marine), { suggestionId: v2.suggestionId, text: 'Ajoute du gainage', edits: [] })).body as ProgramProposalResponse;
    expect(v3).toMatchObject({ version: 3, changes: ['l’élève a mal au dos : pas de soulevé de terre', 'Ajoute du gainage'] });
    const states = (await commandAs(USERS.marine, (tx) => tx.query<{ id: string; state: string }>('select id, state from public.ai_suggestions where id = any($1)', [[r.suggestionId, v2.suggestionId, v3.suggestionId]]))).rows;
    expect(Object.fromEntries(states.map((x) => [x.id, x.state]))).toEqual({ [r.suggestionId]: 'updated', [v2.suggestionId]: 'updated', [v3.suggestionId]: 'ready' });
    // La nouvelle version s’enregistre comme une proposition.
    const sessions = v3.program.weeks.flatMap((w) => w.sessions.map((x) => ({ date: x.date, sport: x.sport, title: x.title, notation: x.notation })));
    expect((await saveAiProgram(meta(USERS.marine), { suggestionId: v3.suggestionId, sessions })).body).toEqual({ created: 4, kind: 'athlete' });
    // Droits : un autre coach, un élève, un identifiant inconnu ; retouche hors programme ; texte vide.
    expect(await codeOf(reviseProgramDraft(meta(USERS.hugo, WORKSPACE_B), { suggestionId: r.suggestionId, text: 'Plus de volume' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(reviseProgramDraft(meta(USERS.camille), { suggestionId: r.suggestionId, text: 'Plus de volume' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(reviseProgramDraft(meta(USERS.marine), { suggestionId: randomUUID(), text: 'Plus de volume' }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(reviseProgramDraft(meta(USERS.marine), { suggestionId: r.suggestionId, text: 'Plus de volume', edits: [{ semaine: 2, index: 9, notation: '3×10 squats' }] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(reviseProgramDraft(meta(USERS.marine), { suggestionId: r.suggestionId, text: ' ' }))).toBe('INVALID_FIELDS');
  });

  it('D-250 · programme de 30 semaines : écrit par tranches de 12, modifié, puis enregistré d’un coup ; droits', async () => {
    const body = { text: 'Prépare un marathon pour Noah, 5 séances par semaine', weeks: 30, startMonday: monday, target: athlete(ATHLETES.noah) };
    const r = (await proposeProgramDraft(meta(USERS.marine), body)).body as ProgramProposalResponse;
    expect(r).toMatchObject({ status: 'ready', weeks: 30, written: 12 });
    expect(r.program.weeks.map((w) => w.number)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(r.program.risks.some((x) => /proposée/.test(x.text))).toBe(false); // tranche complète : pas de « 12 pour 30 »
    // Droits : un autre coach, un élève, un identifiant inconnu.
    expect(await codeOf(continueProgramDraft(meta(USERS.hugo, WORKSPACE_B), { suggestionId: r.suggestionId }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(continueProgramDraft(meta(USERS.noah), { suggestionId: r.suggestionId }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(continueProgramDraft(meta(USERS.marine), { suggestionId: randomUUID() }))).toBe('RESOURCE_NOT_VISIBLE');
    const t2 = (await continueProgramDraft(meta(USERS.marine), { suggestionId: r.suggestionId })).body as ProgramProposalResponse;
    expect(t2).toMatchObject({ status: 'ready', weeks: 30, written: 24, version: 1 });
    expect(t2.program.weeks[12]!.monday).toBe(addDays(monday, 12 * 7));
    // L’ancienne tranche est remplacée : la reprendre est refusé.
    expect(await codeOf(continueProgramDraft(meta(USERS.marine), { suggestionId: r.suggestionId }))).toBe('INVALID_FIELDS');
    const t3 = (await continueProgramDraft(meta(USERS.marine), { suggestionId: t2.suggestionId })).body as ProgramProposalResponse;
    expect(t3).toMatchObject({ written: 30 });
    expect(t3.program.weeks).toHaveLength(30);
    expect(await codeOf(continueProgramDraft(meta(USERS.marine), { suggestionId: t3.suggestionId }))).toBe('INVALID_FIELDS'); // complet

    // Modifier un programme long : la première tranche est réécrite, la suite repart du programme relu.
    const v2 = (await reviseProgramDraft(meta(USERS.marine), { suggestionId: t3.suggestionId, text: 'Moins de volume', edits: [{ semaine: 20, index: 0, notation: "45' Z2" }] })).body as ProgramProposalResponse;
    expect(v2).toMatchObject({ version: 2, written: 12, weeks: 30 });
    let cur = v2;
    while (cur.written < cur.weeks) cur = (await continueProgramDraft(meta(USERS.marine), { suggestionId: cur.suggestionId })).body as ProgramProposalResponse;
    expect(cur).toMatchObject({ version: 2, written: 30 });

    const sessions = cur.program.weeks.flatMap((w) => w.sessions.map((x) => ({ date: x.date, sport: x.sport, title: x.title, notation: x.notation })));
    expect(sessions.length).toBe(150);
    const before = await workoutsOf(ATHLETES.noah);
    expect((await saveAiProgram(meta(USERS.marine), { suggestionId: cur.suggestionId, sessions })).body).toEqual({ created: 150, kind: 'athlete' });
    expect(await workoutsOf(ATHLETES.noah)).toBe(before + 150);
    expect(await codeOf(proposeProgramDraft(meta(USERS.marine), { ...body, weeks: 53 }))).toBe('INVALID_FIELDS');
  });

  it('D-240 · modifier : 10 modifications au plus', async () => {
    let id = ((await proposeProgramDraft(meta(USERS.marine), { text: 'Force, 1 séance par semaine', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse).suggestionId;
    for (let i = 1; i <= 10; i++) id = ((await reviseProgramDraft(meta(USERS.marine), { suggestionId: id, text: `Précision ${i}` })).body as ProgramProposalResponse).suggestionId;
    expect(await codeOf(reviseProgramDraft(meta(USERS.marine), { suggestionId: id, text: 'Encore une' }))).toBe('INVALID_FIELDS');
  });

  it('Claude (faux runner) : en flux, effort medium, tours plafonnés ; plafond atteint : rien ; modèle indisponible : voie manuelle', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-sans-appel';
    delete process.env.COACHOS_AI;
    const seen: Record<string, unknown>[] = [];
    const runner = (turns: { stop: string; text?: string }[], fail = false) => setAnthropicClient({ beta: { messages: { toolRunner: (params: Record<string, unknown>) => {
      seen.push(params);
      return (async function* run() {
        if (fail) throw new Anthropic.APIConnectionError({ message: 'réseau coupé' });
        for (const t of turns) yield { model: 'claude-opus-5-5', stop_reason: t.stop, usage: { input_tokens: 1000, output_tokens: 500 }, content: t.text ? [{ type: 'text', text: t.text }] : [] };
      })();
    } } } } as unknown as Anthropic);
    runner(Array.from({ length: 8 }, () => ({ stop: 'tool_use' })));
    const capped = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(capped).toMatchObject({ status: 'abstain', program: { weeks: [] } });
    expect(capped.note).toMatch(/n’a pas pu traiter/);
    expect(seen[0]).toMatchObject({ stream: true, max_iterations: 8, output_config: { effort: 'medium' }, max_tokens: 16000 });
    const draft = { status: 'ready', intention: 'Force.', remarque: '', semaines: [{ numero: 1, intention: 'Départ.', seances: [{ jour: 2, sport: 'strength', titre: 'Force A', lignes: ["échauffement 10' RPE3", '3×10 presse à cuisses « charge à choisir »'] }] }] };
    runner([{ stop: 'end_turn', text: JSON.stringify(draft) }]);
    const ok = (await proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(ok).toMatchObject({ source: 'claude', status: 'ready', program: { ok: true } });
    const msg = (seen.at(-1)!.messages as { content: string }[])[0]!.content;
    expect(msg).not.toMatch(/Noah|Dubois|[0-9a-f]{8}-[0-9a-f]{4}-/);
    // D-233 : le texte suit le niveau (mots pour un débutant, zones sinon) ; jamais de RPE, même si l’IA en écrit.
    const run = { status: 'ready', intention: '', remarque: '', semaines: [{ numero: 1, intention: '', seances: [{ jour: 4, sport: 'running', titre: 'Fractionné court', lignes: ["échauffement 10' RPE3", "6×(1' RPE6 + R1' marche)", "calme 8' RPE2"] }] }] };
    const level = (aid: string, lv: string) => commandAs(USERS.marine, async (tx) => {
      await tx.query('update public.athlete_profiles set level = $3 where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, aid, lv]);
      await tx.query('delete from public.athlete_sport_levels where workspace_id = $1 and athlete_id = $2', [WORKSPACE_A, aid]);
      await tx.query(`insert into public.athlete_sport_levels(workspace_id, athlete_id, sport_code, level, confirmed_by)
        select $1, $2, coalesce((select sport_code from public.athlete_profiles where workspace_id = $1 and athlete_id = $2), 'running'), $3, $4`, [WORKSPACE_A, aid, lv, USERS.marine]);
    });
    const write = async (target: { kind: 'athlete' | 'team'; id: string }) => {
      runner([{ stop: 'end_turn', text: JSON.stringify(run) }]);
      const b = (await proposeProgramDraft(meta(USERS.marine), { text: 'Reprise en course', weeks: 1, startMonday: monday, target })).body as ProgramProposalResponse;
      return { notation: b.program.weeks[0]!.sessions[0]!.notation, ok: b.program.weeks[0]!.sessions[0]!.ok, asked: (seen.at(-1)!.messages as { content: string }[])[0]!.content.match(/"ecriture":"(\w+)"/)?.[1] };
    };
    const words = { ok: true, asked: 'mots', notation: "10' facile + 6×(1' soutenu + R1' marche) + 8' très facile" };
    const zones = { ok: true, asked: 'zones', notation: "10' Z2 + 6×(1' Z4 + R1' marche) + 8' Z1" };
    await level(ATHLETES.noah, 'beginner');
    await level(ATHLETES.camille, 'advanced');
    expect(await write(athlete(ATHLETES.noah))).toEqual(words);
    expect(await write(athlete(ATHLETES.camille))).toEqual(zones);
    expect(await write({ kind: 'team', id: team })).toEqual(zones); // groupe mélangé : zones
    await level(ATHLETES.camille, 'beginner');
    expect(await write({ kind: 'team', id: team })).toEqual(words);
    runner([], true);
    expect(await codeOf(proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) }))).toBe('TEMPORARILY_UNAVAILABLE');
    // D-239 : demande détaillée (plusieurs milliers de caractères) et longs textes de l’IA : le programme passe.
    const para = 'Explication détaillée de la progression vers le marathon, semaine après semaine. '.repeat(12);
    runner([{ stop: 'end_turn', text: JSON.stringify({ ...run, intention: para, remarque: para, semaines: [{ ...run.semaines[0], intention: para }] }) }]);
    const detailed = 'Marathon dans 6 semaines, objectif sous 3h20, 45 km la semaine passée, séances dures bien encaissées. '.repeat(60);
    const longOk = (await proposeProgramDraft(meta(USERS.marine), { text: detailed, weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(detailed.length).toBeGreaterThan(5000);
    expect(longOk).toMatchObject({ source: 'claude', status: 'ready', note: para });
    // Sortie hors format : message clair, le champ fautif est journalisé sans contenu.
    const logged: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((m: string) => { logged.push(m); });
    runner([{ stop: 'end_turn', text: JSON.stringify({ ...run, semaines: [{ ...run.semaines[0], seances: [{ ...run.semaines[0]!.seances[0], jour: 9 }] }] }) }]);
    const bad = proposeProgramDraft(meta(USERS.marine), { text: 'Force', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) });
    await expect(bad).rejects.toThrow(/n’a pas le format attendu/);
    spy.mockRestore();
    expect(logged.join('\n')).toMatch(/"code":"output_schema".*"path":"semaines\.0\.seances\.0\.jour"/);

    // D-240 : la modification envoie la demande, le programme relu (retouche du coach comprise) et les modifications.
    const twoSessions = { ...run, intention: 'Reprise.', remarque: 'Bien s’hydrater.', semaines: [{ numero: 1, intention: 'Départ.', seances: [
      { jour: 4, sport: 'running', titre: 'Fractionné', lignes: ["échauffement 10' Z2", "6×(1' Z4 + R1' marche)"] },
      { jour: 2, sport: 'running', titre: 'Footing', lignes: ["40' Z2"] },
    ] }] };
    runner([{ stop: 'end_turn', text: JSON.stringify(twoSessions) }]);
    const first = (await proposeProgramDraft(meta(USERS.marine), { text: 'Reprise en course pour Noah', weeks: 1, startMonday: monday, target: athlete(ATHLETES.noah) })).body as ProgramProposalResponse;
    expect(first.program.weeks[0]!.sessions.map((x) => x.title)).toEqual(['Footing', 'Fractionné']); // triées par jour
    runner([{ stop: 'end_turn', text: JSON.stringify({ ...twoSessions, remarque: 'Séance du mardi raccourcie.' }) }]);
    const revised = (await reviseProgramDraft(meta(USERS.marine), { suggestionId: first.suggestionId, text: 'Noah ne peut courir que 30 minutes le mardi', edits: [{ semaine: 1, index: 0, notation: "35' Z2" }] })).body as ProgramProposalResponse;
    expect(revised).toMatchObject({ source: 'claude', version: 2, note: 'Séance du mardi raccourcie.' });
    const sent = (seen.at(-1)!.messages as { content: string }[])[0]!.content;
    expect(sent).toMatch(/<demande>Reprise en course pour l’élève<\/demande>/);
    expect(sent).toMatch(/<programme_actuel>.*"lignes":\["35' Z2"\].*"Fractionné".*<\/programme_actuel>/s);
    expect(sent).not.toMatch(/40' Z2/); // la séance retouchée remplace celle de l’IA
    expect(sent).toMatch(/<modification numero="1" nouvelle="oui">l’élève ne peut courir que 30 minutes le mardi<\/modification>/);
    expect(sent).not.toMatch(/Noah|Dubois/);
  });

  it('D-261 · méthode CoachOS : squelette calculé pour un élève en course, suivi par la simulation, envoyé à Claude, écarts signalés ; droits', async () => {
    const start = addDays(weekStart(todayIn(TIME_ZONE)), 7);
    const race = addDays(start, 7 * 11 + 6); // dimanche de la 12e semaine
    await commandAs(USERS.hugo, (tx) => tx.query(`insert into public.athlete_profiles(workspace_id, athlete_id, sport_code, level, experience, weekly_sessions, weekly_hours, practice_status, longest_recent, available_days, goal_kind, goal_distance, next_event_date)
      values ($1, $2, 'running', 'intermediate', '1to3', '2to3', '2to4', 'regular', '45to60', '{2,4,7}', 'dated', 'half', $3)
      on conflict (workspace_id, athlete_id) do update set sport_code = 'running', level = 'intermediate', experience = '1to3', weekly_sessions = '2to3', weekly_hours = '2to4', practice_status = 'regular',
        longest_recent = '45to60', available_days = '{2,4,7}', goal_kind = 'dated', goal_distance = 'half', next_event_date = $3`, [WORKSPACE_B, ATHLETES.lea, race]));
    const body = { text: 'Prépare son semi', weeks: 12, startMonday: start, target: athlete(ATHLETES.lea) };
    const r = (await proposeProgramDraft(meta(USERS.hugo, WORKSPACE_B), body)).body as ProgramProposalResponse;
    expect(r).toMatchObject({ source: 'simulation', status: 'ready' });
    expect(r.method!.weeks.map((w) => w.phase)).toEqual(['Tremplin', 'Tremplin', 'Tremplin', 'Semaine allégée', 'Développement', 'Développement', 'Spécifique', 'Semaine allégée', 'Spécifique', 'Spécifique', 'Affûtage', 'Affûtage']);
    expect(r.method!.weeks[11]!.race).toBe(true);
    expect(r.method!.notes.join(' ')).toMatch(/Repère inconnu : test en semaine 1/);
    expect(r.program.weeks[0]!.sessions.some((x) => /^Test/.test(x.title))).toBe(true);
    expect(r.program.weeks[3]!.minutes).toBeLessThan(r.program.weeks[2]!.minutes);
    expect(r.program.risks.filter((x) => x.level === 'risk')).toEqual([]);
    // Un autre coach ne prépare rien pour cet élève ; l’élève non plus.
    expect(await codeOf(proposeProgramDraft(meta(USERS.marine, WORKSPACE_B), body))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(proposeProgramDraft(meta(USERS.lea, WORKSPACE_B), body))).not.toBe('OK');

    // Claude : le squelette part dans sa balise, sans nom ; une hausse brutale et trop d’intensité sont signalées.
    process.env.ANTHROPIC_API_KEY = 'test-sans-appel';
    delete process.env.COACHOS_AI;
    const seen: Record<string, unknown>[] = [];
    const steep = { status: 'ready', intention: 'Semi.', remarque: '', semaines: [
      { numero: 1, intention: '', seances: [{ jour: 2, sport: 'running', titre: 'Test 6 minutes', lignes: ["15' Z2", "6' Z6", "10' Z1"] }, { jour: 7, sport: 'running', titre: 'Longue', lignes: ["45' Z2"] }] },
      { numero: 2, intention: '', seances: [
        { jour: 2, sport: 'running', titre: 'Seuil', lignes: ["15' Z2", "3×(12' Z4 + R2')", "10' Z1"] },
        { jour: 3, sport: 'running', titre: 'VMA', lignes: ["15' Z2", "10×(1' Z6 + R1')", "10' Z1"] },
        { jour: 7, sport: 'running', titre: 'Longue', lignes: ["40' Z2"] },
      ] },
    ] };
    setAnthropicClient({ beta: { messages: { toolRunner: (params: Record<string, unknown>) => {
      seen.push(params);
      return (async function* run() { yield { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 500 }, content: [{ type: 'text', text: JSON.stringify(steep) }] }; })();
    } } } } as unknown as Anthropic);
    const c = (await proposeProgramDraft(meta(USERS.hugo, WORKSPACE_B), { ...body, weeks: 2, startMonday: start })).body as ProgramProposalResponse;
    const sent = (seen.at(-1)!.messages as { content: string }[])[0]!.content;
    expect(sent).toMatch(/<squelette>\{"departMinutes":\d+.*"phase":"tremplin".*<\/squelette>/s);
    expect(sent).not.toMatch(/Léa|Moreau/);
    expect(JSON.stringify(seen.at(-1)!.system)).toMatch(/Méthode CoachOS/);
    const texts = c.program.risks.map((x) => x.text).join('\n');
    expect(texts).toMatch(/Méthode · hausse de volume trop forte : semaine 2/);
    expect(texts).toMatch(/Méthode · moins de 75 % du temps en endurance/);
    expect(texts).not.toMatch(/plus de 30 %/); // la méthode remplace le contrôle général
    expect(c.program.ok).toBe(true); // signalé, jamais bloqué
  });

  it('D-262 · bilan plus complet : temps récent, repère déclaré, investissement et week-end passent dans la méthode ; triathlon nommé', async () => {
    const start = addDays(weekStart(todayIn(TIME_ZONE)), 7);
    const race = addDays(start, 7 * 15 + 6);
    // Léa, triathlète : bilan enrichi enregistré par elle-même (API), 400 m, FTP et 10 km déclarés il y a moins de 3 mois.
    const saved = await saveAthleteProfile(meta(USERS.lea, WORKSPACE_B), {
      sport: 'triathlon', level: 'intermediate', experience: '3to5', weeklySessions: '4to5', weeklyHours: '6to10', practiceStatus: 'regular',
      longestRecent: '60to90', availableDays: [1, 2, 4, 6, 7], recentHours: '4to6', refSwim400S: 450, refFtpW: 210, refRunDistance: '10k', refRunSeconds: 2820,
      refAge: 'lt3m', commitment: 'relaxed', weekendMinutes: '120to180', intervalsTaste: 'ok', goalKind: 'dated', goalDistance: 'tri_m', nextEventDate: race,
    });
    expect(saved.body).toMatchObject({ item: { recentHours: '4to6', refSwim400S: 450, refFtpW: 210, refRunSeconds: 2820, refAge: 'lt3m', commitment: 'relaxed', goalDistance: 'tri_m' } });
    // Lu par son coach, pas par un autre.
    expect((await readAthleteProfile(USERS.hugo, WORKSPACE_B, ATHLETES.lea))?.weekendMinutes).toBe('120to180');
    expect(await readAthleteProfile(USERS.marine, WORKSPACE_B, ATHLETES.lea)).toBeNull();

    const r = (await proposeProgramDraft(meta(USERS.hugo, WORKSPACE_B), { text: 'Prépare son triathlon M', weeks: 16, startMonday: start, target: athlete(ATHLETES.lea) })).body as ProgramProposalResponse;
    const notes = r.method!.notes.join(' ');
    expect(notes).toMatch(/Départ : 5 h 00 par semaine \(temps déclaré au bilan/);
    expect(notes).toMatch(/pour l’objectif Triathlon M \(olympique\)/);
    expect(notes).toMatch(/Investissement tranquille/);
    expect(notes).not.toMatch(/Repère inconnu/); // repère du bilan de moins d’un an : pas de test de départ
    expect(r.method!.weeks.every((w) => w.quality <= 1)).toBe(true);
    expect(r.method!.weeks.filter((w) => w.phase === 'Affûtage')).toHaveLength(2);
    expect(Math.max(...r.method!.weeks.map((w) => w.long))).toBeLessThanOrEqual(180);
  });

  it('bilan approfondi : distance d’un trail, tranche d’âge et séances souhaitées passent dans la méthode', async () => {
    const start = addDays(weekStart(todayIn(TIME_ZONE)), 7);
    await saveAthleteProfile(meta(USERS.lea, WORKSPACE_B), {
      sport: 'trail', level: 'intermediate', experience: '1to3', weeklySessions: '2to3', weeklyHours: '4to6', practiceStatus: 'regular', longestRecent: '60to90',
      availableDays: [1, 2, 4, 6, 7], recentHours: '2to4', goalKind: 'dated', goalDistance: 'trail', nextEventDate: addDays(start, 7 * 15 + 6),
    });
    const notes = async () => {
      const r = (await proposeProgramDraft(meta(USERS.hugo, WORKSPACE_B), { text: 'Prépare son trail', weeks: 16, startMonday: start, target: athlete(ATHLETES.lea) })).body as ProgramProposalResponse;
      return { text: r.method!.notes.join(' '), sessions: Math.max(...r.method!.weeks.map((w) => w.sessions)) };
    };
    const before = await notes();
    expect(before.text).not.toMatch(/pour 42 km/);
    await saveMyBackground(meta(USERS.lea, WORKSPACE_B), { answers: { goalKm: 42, goalClimbM: 2100, ageBand: '50to59', sessionsWanted: 3 } });
    const after = await notes();
    expect(after.text).toMatch(/pour 42 km/);
    expect(after.text).toMatch(/50 ans et plus : une semaine allégée sur trois/);
    expect(after.sessions).toBe(3);
    expect(before.sessions).toBeGreaterThan(3);
  });
});
