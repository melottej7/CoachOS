import {
  AI_MONTH_REPORT_JSON_SCHEMA, AI_MONTH_REPORT_PROMPT_VERSION, AI_MONTH_REPORT_SYSTEM_PROMPT, cleanMonthReport, daysUntil, defaultReportMonth, formatMonth,
  monthReportFacts, monthReportHasSubstance, monthReportOutputSchema, monthReportRequestSchema, monthReportUserMessage, packFocus, parseWith,
  reportBounds, simulateMonthReport, todayIn, type LocalDate, type MonthReportOutput,
} from '@coachos/domain';
import { AI_COULD_NOT, askStructured, evidenceHash, recordSuggestion } from '../ai/call';
import { openScope } from '../ai/tools';
import { commandAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { coachContext } from '../repo/context';
import { athleteStats } from '../repo/stats';
import { readCoachMethod } from './coach-method';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireAssigned } from './portfolio';

/**
 * Décision 2026-12-08-bilan-du-mois · « Bilan du mois avec l’IA » dans le dossier : faits chiffrés du mois (aucun nom,
 * aucun texte, rien de Strava), méthode et style du coach. Le brouillon est journalisé (module summary) ; rien n’est
 * envoyé : le coach le met dans la conversation, le relit et l’envoie lui-même.
 */
const MANUAL = 'Tu peux écrire le bilan à la main, avec l’onglet Progression sous les yeux';

export interface MonthReportView {
  suggestionId: string;
  source: 'simulation' | 'claude';
  status: 'ready' | 'abstain';
  month: string;
  monthLabel: string;
  message: string;
  forCoach: string;
  note: string;
}

type Meta = { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string };

export async function proposeMonthReport(meta: Meta & { athleteId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(monthReportRequestSchema, body ?? {});
  if (!p.ok) throw invalid(p.fields);
  const wid = meta.workspaceId;
  const aid = meta.athleteId;
  await openScope(meta.actorId, wid); // coach de l’espace, sinon refus
  const athlete = await commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, aid);
    return (await tx.query<{ display_name: string; time_zone: string }>(
      `select display_name, time_zone from public.athletes where workspace_id = $1 and id = $2 and state = 'active'`, [wid, aid])).rows[0] ?? null;
  });
  if (!athlete) throw notVisible();
  const ctx = await coachContext(meta.actorId, wid);
  if (!ctx) throw notVisible();
  const today = todayIn(athlete.time_zone);
  const asked = (p.value as { month?: string }).month;
  const first = (asked ? `${asked}-01` : defaultReportMonth(today)) as LocalDate;
  if (first > today) throw invalid([{ path: 'month', rule: 'Ce mois n’a pas commencé.' }]);
  const { from, to, partial } = reportBounds(first, today);
  const stats = await athleteStats(meta.actorId, wid, aid, from, to, today);
  if (!stats) throw notVisible();
  const goal = stats.goal?.targetDate ? { sport: stats.goal.sport, inDays: daysUntil(today, stats.goal.targetDate as LocalDate) } : null;
  const facts = monthReportFacts({ first, partial, summary: stats.summary, previous: stats.previous, goal, focus: packFocus(ctx.modules) });

  const answer = monthReportHasSubstance(facts)
    ? await askStructured<MonthReportOutput>({
      actorId: meta.actorId, workspaceId: wid, manual: MANUAL, effort: 'low', maxTokens: 1500,
      system: AI_MONTH_REPORT_SYSTEM_PROMPT, method: (await readCoachMethod(meta.actorId, wid)).method, user: monthReportUserMessage(facts),
      jsonSchema: AI_MONTH_REPORT_JSON_SCHEMA as unknown as Record<string, unknown>, schema: monthReportOutputSchema,
      simulate: () => simulateMonthReport(facts),
    })
    : null;
  const empty: MonthReportOutput = { status: 'abstain', message: '', pourLeCoach: '' };
  const raw = answer ? answer.output ?? empty : empty;
  const out = cleanMonthReport(raw, athlete.display_name.split(/\s+/));
  const note = !answer ? 'Aucune séance passée ce mois-ci : rien à raconter pour l’instant.'
    : !answer.output ? `${AI_COULD_NOT} ${MANUAL}.`
      : out.status !== 'ready' || !out.message ? 'L’IA n’a pas assez de faits pour un bilan honnête.' : '';
  const month = first.slice(0, 7);
  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.month-report', key: meta.idempotencyKey, body: { aid, month } }, async () => {
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: aid, module: 'summary', model: answer?.model ?? 'aucun', promptVersion: AI_MONTH_REPORT_PROMPT_VERSION,
      hash: evidenceHash({ facts, v: AI_MONTH_REPORT_PROMPT_VERSION }),
      output: { kind: 'month-report', month, facts, output: out, source: answer?.source ?? 'simulation', usage: answer?.usage ?? null, declined: answer?.declined ?? null },
    });
    await audit(tx, wid, meta.actorId, 'ai.month-report', id, meta.requestId);
    const view: MonthReportView = {
      suggestionId: id, source: answer?.source ?? 'simulation', status: out.status === 'ready' && out.message ? 'ready' : 'abstain',
      month, monthLabel: formatMonth(first), message: out.message, forCoach: out.pourLeCoach, note,
    };
    return { status: 200, body: view };
  }));
}
