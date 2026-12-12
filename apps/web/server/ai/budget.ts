import { aiMonthlyBudgetMicros, aiPerAthleteBudgetMicros, budgetPeriod, formatUsd, workspaceBudgetMicros } from '@coachos/domain';
import { commandAs, type Tx } from '../db/client';
import { AppError } from '../errors';

/**
 * D-081 · Budget mensuel de l’espace. Le pire cas est réservé avant l’appel ; le coût réel (tous les tours d’outils
 * compris) remplace la réserve après, même en cas d’échec (zéro si rien n’a été facturé).
 */

/** Plancher de l’espace (COACHOS_AI_MONTHLY_BUDGET_USD, 10 $ par défaut). */
export const floorMicros = () => aiMonthlyBudgetMicros(process.env.COACHOS_AI_MONTHLY_BUDGET_USD);
/** Décision 2026-12-08-budget-ia-par-eleve : part par élève actif (COACHOS_AI_BUDGET_PER_ATHLETE_USD, 0,50 $ par défaut). */
export const perAthleteMicros = () => aiPerAthleteBudgetMicros(process.env.COACHOS_AI_BUDGET_PER_ATHLETE_USD);

async function activeAthletes(tx: Tx, wid: string): Promise<number> {
  const r = await tx.query<{ n: number }>(`select count(*)::int as n from public.athletes where workspace_id = $1 and state = 'active'`, [wid]);
  return r.rows[0]?.n ?? 0;
}

/** Budget du mois de l’espace : grandit avec l’effectif, jamais sous le plancher. */
export async function budgetOf(tx: Tx, wid: string): Promise<{ micros: number; athletes: number }> {
  const athletes = await activeAthletes(tx, wid);
  return { micros: workspaceBudgetMicros(floorMicros(), perAthleteMicros(), athletes), athletes };
}

/** Réserve le pire cas sur le budget du mois ; refuse si le budget serait dépassé (rien n’est appelé). */
export async function reserveBudget(wid: string, actorId: string, period: string, micros: number, manual: string): Promise<void> {
  const res = await commandAs(actorId, async (tx: Tx) => {
    const budget = (await budgetOf(tx, wid)).micros;
    await tx.query(
      `insert into public.ai_budget(workspace_id, period_start, budget_micros) values ($1, $2::date, $3) on conflict (workspace_id, period_start) do update set budget_micros = excluded.budget_micros`,
      [wid, period, budget],
    );
    const r = await tx.query(
      `update public.ai_budget set reserved_micros = reserved_micros + $3 where workspace_id = $1 and period_start = $2::date and spent_micros + reserved_micros + $3 <= budget_micros returning 1`,
      [wid, period, micros],
    );
    return { ok: r.rows.length > 0, budget };
  });
  if (!res.ok) {
    console.error(JSON.stringify({ module: 'ai', code: 'budget' }));
    throw new AppError('TEMPORARILY_UNAVAILABLE', `Le budget IA du mois est atteint (${formatUsd(res.budget)}). ${manual}, ou relever le budget (COACHOS_AI_BUDGET_PER_ATHLETE_USD ou COACHOS_AI_MONTHLY_BUDGET_USD dans les réglages du serveur).`);
  }
}

/** Remplace la réserve par le coût réel (zéro si l’appel a échoué avant facturation). */
export async function settleBudget(wid: string, actorId: string, period: string, reserved: number, spent: number): Promise<void> {
  await commandAs(actorId, (tx: Tx) => tx.query(
    `update public.ai_budget set reserved_micros = greatest(0, reserved_micros - $3), spent_micros = spent_micros + $4 where workspace_id = $1 and period_start = $2::date`,
    [wid, period, reserved, spent],
  ));
}

/** Réserve, appelle, puis compte le coût réel, que l’appel réussisse ou non. `reserve` à 0 : rien n’est compté (simulation). */
export async function withBudget<T>(wid: string, actorId: string, reserve: number, manual: string, call: () => Promise<T>, spentOf: (r: T) => number): Promise<T> {
  const period = budgetPeriod(new Date());
  if (reserve) await reserveBudget(wid, actorId, period, reserve, manual);
  let result: T;
  try {
    result = await call();
  } catch (e) {
    if (reserve) await settleBudget(wid, actorId, period, reserve, (e as { usage?: { costMicros?: number } }).usage?.costMicros ?? 0);
    throw e;
  }
  if (reserve) await settleBudget(wid, actorId, period, reserve, spentOf(result));
  return result;
}

export interface AiMonth {
  period: string; budgetMicros: number; spentMicros: number; calls: number; claudeCalls: number;
  /** Décision 2026-12-08-budget-ia-par-eleve : de quoi est fait le budget, et où part le coût. */
  floorMicros: number; perAthleteMicros: number; athletes: number;
  /** Coût par élève actif ; part du coût qui ne vise aucun élève (brief, assistant) ; élèves qui coûtent le plus. */
  spentPerAthleteMicros: number | null; sharedMicros: number;
  top: { athleteId: string; name: string; micros: number; calls: number }[];
  /** IA-6 (D-206) : réponses proposées aux retours, et ce que le coach en a fait. */
  replies: { proposed: number; sent: number; edited: number; dismissed: number };
}

/** Consommation du mois pour l’espace (Paramètres) : propositions faites, coût réel, budget. */
export async function aiMonth(actorId: string, wid: string, now = new Date()): Promise<AiMonth> {
  const period = budgetPeriod(now);
  return commandAs(actorId, async (tx: Tx) => {
    const b = await tx.query<{ spent_micros: string }>(`select spent_micros from public.ai_budget where workspace_id = $1 and period_start = $2::date`, [wid, period]);
    const c = await tx.query<{ calls: string; claude: string }>(
      `select count(*) as calls, count(*) filter (where output->>'source' = 'claude') as claude from public.ai_suggestions
       where workspace_id = $1 and created_at >= $2::date and created_at < ($2::date + interval '1 month')`, [wid, period],
    );
    const f = await tx.query<{ proposed: string; sent: string; edited: string; dismissed: string }>(
      `select count(*) filter (where output->'output'->>'status' = 'ready') as proposed, count(*) filter (where state = 'accepted') as sent,
              count(*) filter (where state = 'updated') as edited, count(*) filter (where state = 'rejected') as dismissed
       from public.ai_suggestions where workspace_id = $1 and module = 'feedback' and created_at >= $2::date and created_at < ($2::date + interval '1 month')`, [wid, period],
    );
    const n = (k: 'proposed' | 'sent' | 'edited' | 'dismissed') => Number(f.rows[0]?.[k] ?? 0);
    // Coût réel journalisé avec chaque proposition (`output.usage.costMicros`), regroupé par élève.
    const by = await tx.query<{ athlete_id: string | null; name: string | null; micros: string; calls: string }>(
      `select s.athlete_id, a.display_name as name, coalesce(sum((s.output->'usage'->>'costMicros')::bigint), 0) as micros, count(*) as calls
       from public.ai_suggestions s left join public.athletes a on a.workspace_id = s.workspace_id and a.id = s.athlete_id
       where s.workspace_id = $1 and s.created_at >= $2::date and s.created_at < ($2::date + interval '1 month')
       group by s.athlete_id, a.display_name`, [wid, period],
    );
    const budget = await budgetOf(tx, wid);
    const spentMicros = Number(b.rows[0]?.spent_micros ?? 0);
    const rows = by.rows.map((r) => ({ athleteId: r.athlete_id, name: r.name, micros: Number(r.micros), calls: Number(r.calls) }));
    return {
      period, budgetMicros: budget.micros, spentMicros, calls: Number(c.rows[0]?.calls ?? 0), claudeCalls: Number(c.rows[0]?.claude ?? 0),
      replies: { proposed: n('proposed'), sent: n('sent'), edited: n('edited'), dismissed: n('dismissed') },
      floorMicros: floorMicros(), perAthleteMicros: perAthleteMicros(), athletes: budget.athletes,
      spentPerAthleteMicros: budget.athletes ? Math.round(spentMicros / budget.athletes) : null,
      sharedMicros: rows.filter((r) => !r.athleteId).reduce((t, r) => t + r.micros, 0),
      top: rows.filter((r): r is typeof r & { athleteId: string; name: string } => !!r.athleteId && !!r.name && r.micros > 0)
        .sort((x, y) => y.micros - x.micros).slice(0, 3),
    };
  });
}
