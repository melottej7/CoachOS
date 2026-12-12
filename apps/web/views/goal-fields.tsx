'use client';

import { useState } from 'react';
import {
  formatChrono, GOAL_DISTANCE_LABELS, goalDistancesFor, GOAL_GENERAL_LABELS, GOAL_GENERALS, GOAL_KIND_HINTS, GOAL_KIND_LABELS, GOAL_KINDS,
  parseChrono, type GoalDistance, type GoalGeneral, type GoalKind, type Sport, isStrength
} from '@coachos/domain';
import { ChipChoice, ChoiceGroup, Field, Grid, Input, Stack, Text, Textarea } from '@/design';

/**
 * D-244 · Objectif guidé, le même dans le bilan (élève ou entretien) et dans le profil de l’élève : d’abord le type
 * (général, ou précis et daté), puis seulement les questions de ce type, et des précisions libres.
 */
export interface GoalValue {
  goalKind: GoalKind | null; goalGeneral: GoalGeneral | null; goalDistance: GoalDistance | null; goalTargetSeconds: number | null;
  nextEventName: string | null; nextEventDate: string | null; mainGoal: string | null;
}

/** Chrono tel qu’on le retape : « 3h20 », « 45:30 ». */
const chronoText = (s: number | null) => {
  if (!s) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}${sec ? `:${String(sec).padStart(2, '0')}` : ''}` : `${m}:${String(sec).padStart(2, '0')}`;
};

export function GoalFields({ value, onChange, sport, self, idPrefix, errors = {} }: {
  value: GoalValue; onChange: (patch: Partial<GoalValue>) => void; sport: Sport | null;
  /** Vrai : l’élève répond pour lui (« ton ») ; faux : le coach, en entretien. */
  self: boolean; idPrefix: string; errors?: Partial<Record<keyof GoalValue, string>>;
}) {
  const [chrono, setChrono] = useState(chronoText(value.goalTargetSeconds));
  const strength = isStrength(sport);
  // D-262 : épreuves propres à chaque sport (vélo, natation, triathlon, duathlon), pas en musculation.
  const distances = sport !== null && !strength;
  const running = sport === 'running' || sport === 'trail';
  const badChrono = chrono.trim() !== '' && parseChrono(chrono) === null;
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <Stack gap={4}>
      <ChoiceGroup legend={self ? 'Ton objectif est plutôt…' : 'Son objectif est plutôt…'} name={id('kind')} idPrefix={id('kind')} columns={1}
        value={value.goalKind} onChange={(k) => onChange({ goalKind: k })}
        options={GOAL_KINDS.map((k) => ({ value: k, label: GOAL_KIND_LABELS[k], hint: GOAL_KIND_HINTS[k] }))} />
      {value.goalKind === 'general' ? (
        <Stack gap={1}>
          <ChipChoice legend={self ? 'Lequel ?' : 'Lequel ?'} name={id('general')} idPrefix={id('general')} clearable={false}
            value={value.goalGeneral} onChange={(g) => onChange({ goalGeneral: g })}
            options={GOAL_GENERALS.map((g) => ({ value: g, label: GOAL_GENERAL_LABELS[g] }))} />
          {errors.goalGeneral ? <Text size="sm" tone="danger">{errors.goalGeneral}</Text> : null}
        </Stack>
      ) : null}
      {value.goalKind === 'dated' ? (
        <>
          {distances ? (
            <ChipChoice legend={running ? 'Quelle distance ?' : 'Quelle épreuve ?'} hint="Facultatif" name={id('distance')} idPrefix={id('distance')}
              value={value.goalDistance} onChange={(d) => onChange({ goalDistance: d })}
              options={goalDistancesFor(sport, value.goalDistance).map((d) => ({ value: d, label: GOAL_DISTANCE_LABELS[d] }))} />
          ) : null}
          <Grid min={200} gap={4}>
            <Field id={id('event')} label={strength ? 'Échéance ou événement' : 'Nom de la course'} hint="Facultatif">
              <Input id={id('event')} hasHint maxLength={120} value={value.nextEventName ?? ''} onChange={(e) => onChange({ nextEventName: e.target.value })} />
            </Field>
            <Field id={id('date')} label="Date" error={errors.nextEventDate ?? null}>
              <Input id={id('date')} type="date" value={value.nextEventDate ?? ''} invalid={!!errors.nextEventDate} onChange={(e) => onChange({ nextEventDate: e.target.value || null })} />
            </Field>
          </Grid>
          {!strength ? (
            <Field id={id('chrono')} label="Chrono visé" hint={badChrono ? undefined : `Facultatif · ex. 3h20 ou 45:30${value.goalTargetSeconds ? ` · lu : ${formatChrono(value.goalTargetSeconds)}` : ''}`}
              error={badChrono ? 'Écris par exemple 3h20, 1h45 ou 45:30' : null}>
              <Input id={id('chrono')} inputMode="text" autoComplete="off" hasHint={!badChrono} invalid={badChrono} maxLength={12} value={chrono}
                onChange={(e) => { setChrono(e.target.value); onChange({ goalTargetSeconds: parseChrono(e.target.value) }); }} />
            </Field>
          ) : null}
        </>
      ) : null}
      <Field id={id('details')} label="Précisions" hint={self ? 'Facultatif · ce qui compte pour toi, en une ou deux phrases' : 'Facultatif · ce qui compte pour l’élève, en une ou deux phrases'}>
        <Textarea id={id('details')} hasHint maxLength={300} value={value.mainGoal ?? ''} onChange={(e) => onChange({ mainGoal: e.target.value })}
          placeholder={strength ? 'Ex. me sentir plus solide au quotidien' : value.goalKind === 'dated' ? 'Ex. finir en bonne forme, sans marcher' : 'Ex. courir 30 minutes sans m’arrêter'} />
      </Field>
    </Stack>
  );
}
