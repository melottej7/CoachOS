import type { LocalDate } from './dates';
import type { ResultState } from './feedback';
import type { AutoRule } from './portfolio';
import type { AdherenceStatus, RelanceKind } from './relances';

/**
 * « Qui a besoin de toi » (30 décembre 2026) : tout ce qui attend le coach, regroupé par élève et trié par gravité.
 * Une personne = une ligne. Aucune IA : le poids de chaque signal est écrit ici.
 */
export interface QueueTask { key: string; rule: AutoRule | null; ref: string; dueOn: LocalDate | null; reason: string; who: { id: string; name: string; group: boolean } | null }
export interface QueueReview { id: string; title: string | null; resultState: ResultState | null; rpe: number | null; words: string | null }
export interface QueueRelance { athleteId: string; name: string; kind: RelanceKind; status: AdherenceStatus; reason: string }

export type QueueAction = 'review' | 'conversation' | 'relance' | 'open';
export interface QueueNeed { key: string; rule: AutoRule | 'relance'; tag: string; weight: number; dueOn: LocalDate | null; line: string }
export interface QueuePerson {
  id: string; name: string; group: boolean; weight: number; needs: QueueNeed[];
  /** Le geste principal de la ligne. */
  action: QueueAction; actionKey: string;
  /** Une ligne : ses mots s’il y en a, sinon la raison. */
  line: string;
  heavy: boolean;
}

/** Étiquette courte de chaque suivi : un ou deux mots. */
export const NEED_TAGS: Record<AutoRule, string> = {
  feedback_review: 'Retour', message_reply: 'Message', no_upcoming: 'Rien de prévu', readiness_talk: 'Pas à 100 %', checkin_drop: 'Point en baisse',
  bilan_confirm: 'Bilan', onboarding_call: 'Appel', invite_pending: 'Invitation', profile_missing: 'Questionnaire', level_unconfirmed: 'Niveau', vma_missing: 'VMA',
};
const RELANCE_TAGS: Record<RelanceKind, string> = { silent: 'Silence', readiness: 'Pas à 100 %', missed: 'Manquées', no_feedback: 'Retour attendu', bravo: 'À féliciter' };

/** Sans échéance : utile, jamais pressé. Rangé à part, replié. */
const QUIET = new Set<AutoRule>(['invite_pending', 'profile_missing', 'level_unconfirmed', 'vma_missing']);
export const isQuietRule = (rule: AutoRule): boolean => QUIET.has(rule);

const BASE: Record<AutoRule, number> = {
  readiness_talk: 90, message_reply: 70, checkin_drop: 58, no_upcoming: 50, bilan_confirm: 45, onboarding_call: 45, feedback_review: 40,
  invite_pending: 10, level_unconfirmed: 10, profile_missing: 10, vma_missing: 10,
};
/** Un retour pas fait, en partie, ou à 8/10 et plus se lit d’abord. */
export const isHeavyReview = (r: Pick<QueueReview, 'resultState' | 'rpe'>): boolean => (r.resultState !== null && r.resultState !== 'completed') || (r.rpe ?? 0) >= 8;

/** Les mots de l’élève cités dans la raison d’un suivi (« Message reçu… · « Merci ! » »), sinon la raison. */
export function needLine(reason: string): string {
  return /«.*»/s.exec(reason)?.[0] ?? reason;
}

export type Attention = 'Urgent' | 'À suivre' | 'À jour';
/**
 * Où en est un élève, d’un mot, sur la page Élèves et en tête de son dossier (décision 2026-12-30-dossier-et-eleves).
 * « Urgent » se mérite : un suivi en retard, une tâche prioritaire, un retour pas fait ou très dur, « pas à 100 % », ou un
 * élève qui décroche et qu’on n’a pas encore relancé. Un retour d’hier à lire est « À suivre ». Ce qui n’est jamais pressé
 * (questionnaire, VMA, invitation) ne compte pas : l’élève est « À jour ». `tags` : les mêmes mots que sur l’Accueil.
 */
export function attentionOf(
  todo: { rule: AutoRule | null; priority: number; dueOn: LocalDate | null }[],
  relance: { status: AdherenceStatus; relance: RelanceKind | null; waitingSince: LocalDate | null } | null,
  heavyReviews: number, today: LocalDate,
): { level: Attention; tags: string[] } {
  const open = todo.filter((t) => !t.rule || !QUIET.has(t.rule));
  const drops = relance !== null && ['silent', 'at_risk', 'watch'].includes(relance.status);
  const toRelaunch = drops && relance.relance !== null && relance.relance !== 'bravo' && !relance.waitingSince;
  const urgent = heavyReviews > 0 || open.some((t) => (t.dueOn !== null && t.dueOn < today) || t.rule === 'readiness_talk' || (!t.rule && t.priority >= 3)) || (toRelaunch && relance.status !== 'watch');
  const tags = [
    ...open.map((t) => (t.rule ? { tag: NEED_TAGS[t.rule], weight: t.rule === 'feedback_review' && heavyReviews ? 80 : BASE[t.rule] } : { tag: 'Tâche', weight: 30 })),
    ...(toRelaunch ? [{ tag: RELANCE_TAGS[relance.relance!], weight: relance.status === 'watch' ? 35 : 65 }] : []),
  ].sort((a, b) => b.weight - a.weight).map((x) => x.tag);
  return { level: urgent ? 'Urgent' : open.length || drops ? 'À suivre' : 'À jour', tags: [...new Set(tags)] };
}

export function homeQueue(tasks: QueueTask[], reviews: QueueReview[], relances: QueueRelance[], reviewLine: (r: QueueReview) => string): { people: QueuePerson[]; quiet: string[] } {
  const byReview = new Map(reviews.map((r) => [r.id, r]));
  const people = new Map<string, Omit<QueuePerson, 'action' | 'actionKey' | 'line' | 'weight'>>();
  const quiet: string[] = [];
  const add = (who: { id: string; name: string; group: boolean }, need: QueueNeed, heavy = false) => {
    const p = people.get(who.id) ?? { id: who.id, name: who.name, group: who.group, needs: [], heavy: false };
    p.needs.push(need); p.heavy ||= heavy;
    people.set(who.id, p);
  };
  for (const t of tasks) {
    if (!t.rule || !t.who) continue;
    if (QUIET.has(t.rule)) { quiet.push(t.key); continue; }
    const r = t.rule === 'feedback_review' ? byReview.get(t.ref) : undefined;
    const heavy = r ? isHeavyReview(r) : t.rule === 'readiness_talk';
    add(t.who, { key: t.key, rule: t.rule, tag: NEED_TAGS[t.rule], dueOn: t.dueOn, weight: r ? (heavy ? 80 : r.words ? 60 : 52) : BASE[t.rule], line: r ? reviewLine(r) : needLine(t.reason) }, heavy);
  }
  for (const x of relances) {
    if (x.kind === 'bravo') continue;
    add({ id: x.athleteId, name: x.name, group: false }, { key: `relance:${x.athleteId}`, rule: 'relance', tag: RELANCE_TAGS[x.kind], dueOn: null, weight: x.status === 'watch' ? 35 : 65, line: x.reason }, false);
  }
  const out = [...people.values()].map((p): QueuePerson => {
    const needs = [...p.needs].sort((a, b) => b.weight - a.weight || (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999'));
    const top = needs[0]!;
    // Un message et un retour : la conversation montre les deux, on répond au même endroit.
    const both = needs.some((n) => n.rule === 'message_reply') && needs.some((n) => n.rule === 'feedback_review');
    const action: QueueAction = both || top.rule === 'message_reply' ? 'conversation' : top.rule === 'feedback_review' ? 'review' : top.rule === 'relance' ? 'relance' : 'open';
    return { ...p, needs, weight: top.weight, action, actionKey: top.key, line: top.line };
  });
  out.sort((a, b) => b.weight - a.weight || b.needs.length - a.needs.length || (a.needs[0]!.dueOn ?? '9999').localeCompare(b.needs[0]!.dueOn ?? '9999') || a.name.localeCompare(b.name, 'fr'));
  return { people: out, quiet };
}
