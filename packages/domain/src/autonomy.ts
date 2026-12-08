import { z } from 'zod';
import { addDays } from './dates';
import { proposeWeek, shorter, type ProposedChange, type WeekSession } from './week-proposals';
import type { References } from './structure';

/**
 * Décision 2026-12-08-ajustements-et-regles · Ce que CoachOS fait de lui-même, réglé par le coach dans « Ma méthode ».
 * Éteint par défaut. Deux niveaux : « me le signaler » (une ligne dans « À décider ») et « me le préparer » (l’ajustement
 * est calculé, le coach l’applique d’un geste). Les bornes sont chiffrées et étroites ; publier reste un geste du coach.
 */
export const AUTONOMY_LEVELS = ['off', 'suggest', 'prepare'] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];
export const AUTONOMY_LEVEL_LABELS: Record<AutonomyLevel, string> = {
  off: 'Éteint', suggest: 'Me le signaler', prepare: 'Me le préparer',
};

const level = z.enum(AUTONOMY_LEVELS);
export const autonomySchema = z.object({
  /** Après un retour très dur : alléger les séances des jours suivants. */
  hard: z.object({
    level, effortMin: z.number().int().min(7).max(10), days: z.number().int().min(1).max(7), cutPct: z.number().int().min(10).max(40),
  }).strict(),
  /** Après plusieurs séances non faites ou sans nouvelle dans la semaine : reprise en douceur pour la suite. */
  missed: z.object({ level, count: z.number().int().min(2).max(4) }).strict(),
}).strict();
export type Autonomy = z.output<typeof autonomySchema>;
export const DEFAULT_AUTONOMY: Autonomy = { hard: { level: 'off', effortMin: 8, days: 3, cutPct: 20 }, missed: { level: 'off', count: 2 } };

export type AdjustTrigger =
  | { kind: 'hard'; resultId: string; localDate: string; title: string; rpe: number }
  | { kind: 'missed'; monday: string; count: number };

/** Clé stable d’un déclencheur : un même retour ou une même semaine ne propose qu’une fois. */
export const triggerKey = (aid: string, t: AdjustTrigger) => (t.kind === 'hard' ? `hard:${aid}:${t.resultId}` : `missed:${aid}:${t.monday}`);

export function triggerText(t: AdjustTrigger, a: Autonomy): string {
  return t.kind === 'hard'
    ? `« ${t.title} » très dure (effort ${t.rpe}/10) : alléger les séances des ${a.hard.days} jours suivants de ${a.hard.cutPct} %`
    : `${t.count} séances non faites ou sans nouvelle cette semaine : reprise en douceur pour la suite`;
}

/**
 * Les changements proposés pour un déclencheur : séances ouvertes (ni faites, ni passées, ni annulées) dans la fenêtre.
 * Après un retour dur : chaque séance raccourcie de `cutPct` %, même intensité. Semaine manquée : « Reprendre » (D-056).
 */
export function adjustmentChanges(t: AdjustTrigger, a: Autonomy, sessions: WeekSession[], today: string, refs?: References): ProposedChange[] {
  if (t.kind === 'hard') {
    const until = addDays(today, a.hard.days);
    return sessions.filter((s) => !s.locked && s.localDate >= today && s.localDate <= until).map((s) => ({
      id: s.id, revision: s.revision, localDate: s.localDate,
      before: { title: s.title, seconds: shorter(s, 1, refs).seconds },
      after: shorter(s, 1 - a.hard.cutPct / 100, refs),
    }));
  }
  const rest = sessions.filter((s) => s.localDate >= today && s.localDate <= addDays(t.monday, 6));
  return proposeWeek(rest, 'restart', refs).changes;
}

/** Les déclencheurs d’un élève selon les règles du coach (niveau éteint : aucun). */
export function adjustTriggers(a: Autonomy, facts: { hard: { resultId: string; localDate: string; title: string; rpe: number }[]; missedThisWeek: number; monday: string }): AdjustTrigger[] {
  const out: AdjustTrigger[] = [];
  if (a.hard.level !== 'off') {
    const worst = facts.hard.filter((h) => h.rpe >= a.hard.effortMin).sort((x, y) => y.rpe - x.rpe || y.localDate.localeCompare(x.localDate))[0];
    if (worst) out.push({ kind: 'hard', ...worst });
  }
  if (a.missed.level !== 'off' && facts.missedThisWeek >= a.missed.count) out.push({ kind: 'missed', monday: facts.monday, count: facts.missedThisWeek });
  return out;
}

export const levelOf = (a: Autonomy, t: AdjustTrigger): AutonomyLevel => (t.kind === 'hard' ? a.hard.level : a.missed.level);
