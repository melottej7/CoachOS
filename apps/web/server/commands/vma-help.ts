import {
  addDays, AI_VMA_JSON_SCHEMA, AI_VMA_PROMPT_VERSION, AI_VMA_SYSTEM_PROMPT, deduceVma, describeRuns, LEVEL_LABELS, parseWith, proposeTestDate, redactNames,
  runsFormula, simulateVmaAdvice, todayIn, vmaAdviceFacts, vmaAdviceInputSchema, vmaAdviceSchema, vmaAdviceUserMessage, vmaFromEffort, vmaFromRuns,
  zoneTestOf, type LocalDate, type Sport, type VmaAdvice, type VmaDeduction,
} from '@coachos/domain';
import { AI_COULD_NOT, evidenceHash, recordSuggestion, askStructured } from '../ai/call';
import { aiEnabled } from '../ai/settings';
import { commandAs, readAs } from '../db/client';
import { invalid, notVisible } from '../errors';
import { coachWeek } from '../repo/coach';
import { readAthleteProfile } from './athlete-profile';
import { readAthleteReferences, readRunsDone } from './athlete-references';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { readPerformances } from './performances';
import { requireAssigned } from './portfolio';

/**
 * D-270 · « Renseigner la VMA » de quatre façons (prévoir un test, course récente, entraînements, à la main). Ce module
 * lit ce qu’il faut au panneau, pour le coach affecté seulement, et donne l’avis de l’IA sur une course saisie par le
 * coach. Les sorties réalisées (qui peuvent venir de Strava) servent au calcul seulement : jamais à l’IA.
 */

const RUN_SPORTS: ReadonlySet<Sport> = new Set(['running', 'trail', 'triathlon', 'duathlon']);
const MANUAL = 'Tu peux garder le calcul de CoachOS ou écrire la VMA à la main';

export interface VmaHelp {
  today: LocalDate; timeZone: string; first: string;
  /** VMA déjà fixée (le panneau le dit), sinon null. */
  vmaKmh: number | null;
  /** Sorties réalisées retenues (les plus récentes d’abord) et leur calcul. */
  runs: { on: LocalDate; title: string | null; meters: number; seconds: number }[];
  fromRuns: { vmaKmh: number; formula: string; basis: string } | null;
  /** Sans sorties : la déduction D-266 depuis un résultat ou le bilan. */
  deduction: VmaDeduction | null;
  plannedTest: { id: string; revision: number; title: string; on: LocalDate; published: boolean } | null;
  proposedTestOn: LocalDate;
  ai: boolean;
}

/** readVmaHelp · C : de quoi renseigner la VMA d’un élève affecté au coach (404 sinon). */
export async function readVmaHelp(userId: string, wid: string, aid: string): Promise<VmaHelp> {
  const a = await readAs(userId, async (tx) => {
    await requireAssigned(tx, wid, aid);
    return (await tx.query<{ display_name: string; time_zone: string }>('select display_name, time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, aid])).rows[0];
  });
  if (!a) throw notVisible();
  const today = todayIn(a.time_zone);
  const [refs, profile, perfs, done, week, ai] = await Promise.all([
    readAthleteReferences(userId, wid, aid),
    readAthleteProfile(userId, wid, aid).catch(() => null),
    readPerformances(userId, wid, aid).catch(() => []),
    readRunsDone(userId, wid, aid).catch(() => ({ runs: [], today })),
    coachWeek(userId, wid, aid, addDays(today, 1), addDays(today, 60)),
    aiEnabled(userId, wid),
  ]);
  const runs = vmaFromRuns(done.runs, today);
  const planned = week.filter((w) => !w.canceled);
  const test = planned.find((w) => RUN_SPORTS.has(w.sport) && /^test\b/i.test(w.title.trim())
    && (zoneTestOf(w.title, w.sport, [])?.kind === 'vma6' || /\d\s*km\b/i.test(w.title)));
  return {
    today, timeZone: a.time_zone, first: a.display_name.split(' ')[0] ?? a.display_name,
    vmaKmh: refs.vmaKmh,
    runs: (runs?.used ?? []).slice(0, 8).map((r) => ({ on: r.on, title: r.title ?? null, meters: r.meters, seconds: r.seconds })),
    fromRuns: runs ? { vmaKmh: runs.vmaKmh, formula: runsFormula(runs), basis: describeRuns(runs) } : null,
    deduction: runs ? null : deduceVma({ fixed: null, performances: perfs, bilan: profile, runs: [], today }),
    plannedTest: test ? { id: test.id, revision: test.workingRevision, title: test.title, on: test.localDate as LocalDate, published: test.status !== 'draft' } : null,
    proposedTestOn: proposeTestDate(today, planned.map((w) => w.localDate as LocalDate)),
    ai,
  };
}

export interface VmaAdviceView { suggestionId: string; source: 'simulation' | 'claude'; advice: VmaAdvice; computed: { vmaKmh: number; formula: string; basis: string } | null }

/** adviseVma · C : avis de l’IA sur une course saisie par le coach, pour un élève affecté. Rien n’est enregistré dans ses repères. */
export async function adviseVma(meta: { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; athleteId: string }, body: unknown): Promise<StoredResponse> {
  const parsed = parseWith(vmaAdviceInputSchema, body);
  if (!parsed.ok) throw invalid(parsed.fields);
  const input = parsed.value;
  const { workspaceId: wid, athleteId: aid } = meta;
  const a = await commandAs(meta.actorId, async (tx) => {
    await requireAssigned(tx, wid, aid);
    return (await tx.query<{ display_name: string; time_zone: string }>('select display_name, time_zone from public.athletes where workspace_id = $1 and id = $2', [wid, aid])).rows[0];
  });
  if (!a) throw notVisible();
  const today = todayIn(a.time_zone);
  if (input.doneOn > today) throw invalid([{ path: 'doneOn', rule: 'La course doit avoir eu lieu' }]);
  const profile = await readAthleteProfile(meta.actorId, wid, aid).catch(() => null);
  const facts = vmaAdviceFacts(input, today, profile?.sport ?? null, profile?.level ? LEVEL_LABELS[profile.level].label : null);
  const context = input.context ? redactNames(input.context, [a.display_name]) : null;
  const computed = vmaFromEffort({ meters: input.meters, seconds: input.seconds, elevationM: input.elevationM ?? null, doneOn: input.doneOn });

  const answer = await askStructured<VmaAdvice>({
    actorId: meta.actorId, workspaceId: wid, manual: MANUAL, effort: 'low', maxTokens: 1200,
    system: AI_VMA_SYSTEM_PROMPT, user: vmaAdviceUserMessage(facts, context),
    jsonSchema: AI_VMA_JSON_SCHEMA as unknown as Record<string, unknown>, schema: vmaAdviceSchema,
    simulate: () => simulateVmaAdvice(facts),
  });
  const advice: VmaAdvice = answer.output
    ? { ...answer.output, vmaKmh: answer.output.status === 'ready' && answer.output.vmaKmh !== null ? Math.round(answer.output.vmaKmh * 10) / 10 : null }
    : { status: 'abstain', vmaKmh: null, explication: `${AI_COULD_NOT} ${MANUAL}.` };

  return commandAs(meta.actorId, async (tx) => idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'ai.vma', key: meta.idempotencyKey, body: { aid, ...input } }, async () => {
    const id = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: aid, module: 'vma', model: answer.model, promptVersion: AI_VMA_PROMPT_VERSION,
      hash: evidenceHash({ facts, context, v: AI_VMA_PROMPT_VERSION }),
      output: { advice, facts, source: answer.source, usage: answer.usage, declined: answer.declined },
    });
    await audit(tx, wid, meta.actorId, 'ai.vma', id, meta.requestId);
    const view: VmaAdviceView = { suggestionId: id, source: answer.source, advice, computed: computed ? { vmaKmh: computed.vmaKmh, formula: computed.formula, basis: computed.basis } : null };
    return { status: 200, body: view };
  }));
}
