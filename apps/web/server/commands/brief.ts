import {
  packFocus,
  AI_BRIEF_JSON_SCHEMA, AI_BRIEF_PROMPT_VERSION, AI_BRIEF_SYSTEM_PROMPT, BRIEF_MAX_ATHLETES, briefOutputSchema, briefScore, briefUserMessage, daysUntil,
  formatLongDate, parseWith, refsToNames, resolveBrief, simulateBrief, type BriefAthleteFacts, type BriefFacts, type BriefKind, type BriefOutput,
} from '@coachos/domain';
import { z } from 'zod';
import { AI_COULD_NOT, askStructured, evidenceHash, recordSuggestion } from '../ai/call';
import { commandAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { coachContext } from '../repo/context';
import { portfolio, type RosterEntry } from '../repo/portfolio';
import { audit, idempotent, type StoredResponse } from './idempotency';

/**
 * Décision 2026-12-08-brief-du-matin · « Mon brief du matin » : l’IA lit les faits chiffrés de la semaine de l’effectif
 * (références E1, E2…, jamais de nom ni de texte) et rend six lignes au plus, de la plus urgente à la moins urgente.
 * Le coach la demande d’un bouton ; rien n’est envoyé ni modifié chez les élèves.
 */
const MANUAL = 'La file « À décider » et la ligne de l’effectif restent là, sans l’IA';
const briefRequestSchema = z.object({}).strict();

export interface BriefView {
  suggestionId: string;
  source: 'simulation' | 'claude';
  resume: string;
  lignes: { kind: BriefKind; athleteId: string | null; name: string | null; texte: string }[];
}

export function briefFacts(roster: RosterEntry[], today: string): { facts: BriefFacts; people: { ref: string; id: string; name: string }[] } {
  const active = roster.filter((a) => a.state === 'active');
  const rows = active.map((a) => {
    const count = (k: string) => a.week.days.filter((d) => d.state === k).reduce((n, d) => n + Math.max(1, d.sessions), 0);
    const goal = a.nextGoal?.targetDate ? daysUntil(today as never, a.nextGoal.targetDate as never) : null;
    const f: Omit<BriefAthleteFacts, 'ref'> = {
      sport: a.sport ?? a.sessionSport, level: a.levels.find((l) => l.sport === (a.sport ?? a.sessionSport))?.level ?? a.declaredLevel,
      done: count('done'), partial: count('partial'), missed: count('missed'), silent: count('silent'), upcoming: a.week.upcoming,
      openReviews: a.openReviews, regularityPct: a.regularity.pct, avgEffort: a.regularity.avgRpe === null ? null : Math.round(a.regularity.avgRpe * 10) / 10,
      noUpcoming: !a.upcoming7, goalInDays: goal !== null && goal >= 0 && goal <= 56 ? goal : null,
    };
    return { a, f };
  });
  // Les élèves à signal d’abord ; au-delà de la borne, ceux sans signal sont seulement comptés.
  rows.sort((x, y) => briefScore({ ...y.f, ref: '' }) - briefScore({ ...x.f, ref: '' }));
  const kept = rows.slice(0, BRIEF_MAX_ATHLETES);
  const people = kept.map((r, i) => ({ ref: `E${i + 1}`, id: r.a.id, name: r.a.name }));
  return {
    facts: { weekday: formatLongDate(today as never), athletes: kept.map((r, i) => ({ ref: `E${i + 1}`, ...r.f })), others: rows.length - kept.length },
    people,
  };
}

/** morningBrief · C : le brief du matin de l’espace, pour un coach de l’espace ; journal ai_suggestions (module summary). */
export async function morningBrief(meta: { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(briefRequestSchema, body ?? {});
  if (!p.ok) throw invalid(p.fields);
  const wid = meta.workspaceId;
  const ctx = await coachContext(meta.actorId, wid);
  if (!ctx) throw notVisible();
  const view = await portfolio(meta.actorId, wid, ctx.workspace.timeZone);
  const { facts: base, people } = briefFacts(view.roster, view.today);
  const facts = { ...base, focus: packFocus(ctx.modules) };

  const answer = await askStructured<BriefOutput>({
    actorId: meta.actorId, workspaceId: wid, manual: MANUAL, effort: 'low', maxTokens: 1500,
    system: AI_BRIEF_SYSTEM_PROMPT, user: briefUserMessage(facts),
    jsonSchema: AI_BRIEF_JSON_SCHEMA as unknown as Record<string, unknown>, schema: briefOutputSchema,
    simulate: () => simulateBrief(facts),
  });
  const out: BriefOutput = answer.output ?? { resume: `${AI_COULD_NOT} ${MANUAL}.`, lignes: [] };
  const byRef = new Map(people.map((x) => [x.ref, x]));
  const names = Object.fromEntries(people.map((x) => [x.ref, x.name.split(' ')[0] ?? x.name]));
  const r = resolveBrief(out, byRef);

  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.brief', key: meta.idempotencyKey, body: { day: view.today } }, async () => {
    // Journal : les faits et la sortie avec les références, jamais les prénoms.
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: null, module: 'summary', model: answer.model, promptVersion: AI_BRIEF_PROMPT_VERSION,
      hash: evidenceHash({ facts, v: AI_BRIEF_PROMPT_VERSION }),
      output: { facts, output: out, source: answer.source, usage: answer.usage, declined: answer.declined },
    });
    await audit(tx, wid, meta.actorId, 'ai.brief', id, meta.requestId);
    const body: BriefView = {
      suggestionId: id, source: answer.source, resume: refsToNames(r.resume, names),
      lignes: r.lignes.map((l) => ({ kind: l.kind, athleteId: l.who?.id ?? null, name: l.who ? (l.who.name.split(' ')[0] ?? l.who.name) : null, texte: refsToNames(l.texte, names) })),
    };
    return { status: 200, body };
  }));
}
