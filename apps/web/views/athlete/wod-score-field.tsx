'use client';

import { formatDuration2, parseDuration, WOD_FORMAT_HINTS, wodScoreQuestion, type RepeatBlock, type WodFormat, type WodScore } from '@coachos/domain';
import { Checkbox, ChipChoice, Field, Grid, Input, Stack, Text } from '@/design';

/** Saisie du score, gardée en texte tant que l’élève tape ; `toScore` la relit à l’envoi. */
export interface WodScoreDraft { finished: 'done' | 'capped'; rounds: string; reps: string; time: string; cappedReps: string; scaled: boolean }

export function draftOf(s: WodScore | null): WodScoreDraft {
  return {
    finished: s?.kind === 'capped' ? 'capped' : 'done',
    rounds: s?.kind === 'rounds' ? String(s.rounds) : '',
    reps: s?.kind === 'rounds' && s.reps ? String(s.reps) : '',
    time: s?.kind === 'time' ? formatDuration2(s.seconds) : '',
    cappedReps: s?.kind === 'capped' ? String(s.reps) : '',
    scaled: s?.scaled ?? false,
  };
}

const whole = (t: string): number | null => {
  const n = Number(t.trim().replace(/\s/g, ''));
  return t.trim() !== '' && Number.isInteger(n) && n >= 0 ? n : null;
};

/** Score à envoyer, ou null si rien n’est saisi (le score n’est jamais obligatoire). */
export function toScore(b: Pick<RepeatBlock, 'format'>, d: WodScoreDraft): WodScore | null {
  const f = b.format;
  if (!f) return null;
  if (f.kind === 'amrap') {
    const rounds = whole(d.rounds);
    return rounds === null ? null : { kind: 'rounds', rounds, reps: whole(d.reps) ?? 0, scaled: d.scaled };
  }
  if (f.kind === 'fortime' && f.capMinutes && d.finished === 'capped') {
    const reps = whole(d.cappedReps);
    return reps === null ? null : { kind: 'capped', reps, scaled: d.scaled };
  }
  const seconds = d.time.trim() ? parseDuration(d.time) : null;
  return seconds ? { kind: 'time', seconds, scaled: d.scaled } : null;
}

/**
 * Score d’une séance chronométrée dans le retour : tours et répétitions (AMRAP), temps final ou répétitions faites
 * à la limite (For time), et « adapté » quand l’élève a allégé. Rempli d’avance par le chrono de « Suivre ».
 */
export function WodScoreField({ block, value, onChange, error }: {
  block: Pick<RepeatBlock, 'times' | 'format'> & { format: WodFormat };
  value: WodScoreDraft; onChange: (d: WodScoreDraft) => void; error?: string | null;
}) {
  const f = block.format;
  const set = (p: Partial<WodScoreDraft>) => onChange({ ...value, ...p });
  const timeBad = value.time.trim() !== '' && !parseDuration(value.time);
  return (
    <Stack gap={3} role="group" aria-labelledby="wod-score-legend" data-wod-score>
      <Stack gap={1}>
        <Text id="wod-score-legend" strong>{wodScoreQuestion(block)}</Text>
        <Text size="sm" muted>{WOD_FORMAT_HINTS[f.kind]}.</Text>
      </Stack>
      {f.kind === 'amrap' ? (
        <Grid cols={2} gap={3}>
          <Field id="wod-rounds" label="Tours complets" error={value.rounds.trim() && whole(value.rounds) === null ? 'Un nombre entier' : null}>
            <Input id="wod-rounds" type="number" inputMode="numeric" min={0} max={500} placeholder="5" value={value.rounds} onChange={(e) => set({ rounds: e.target.value })} />
          </Field>
          <Field id="wod-reps" label="Répétitions en plus" hint="Celles du tour entamé" error={value.reps.trim() && whole(value.reps) === null ? 'Un nombre entier' : null}>
            <Input id="wod-reps" type="number" inputMode="numeric" min={0} max={1000} placeholder="0" value={value.reps} onChange={(e) => set({ reps: e.target.value })} hasHint />
          </Field>
        </Grid>
      ) : (
        <>
          {f.kind === 'fortime' && f.capMinutes ? (
            <ChipChoice legend={`Fini avant la limite de ${f.capMinutes} min ?`} name="wod-finished" idPrefix="wod-finished" clearable={false} row
              value={value.finished} onChange={(v) => set({ finished: v ?? 'done' })}
              options={[{ value: 'done', label: 'Oui, fini' }, { value: 'capped', label: 'Limite atteinte' }]} />
          ) : null}
          {f.kind === 'fortime' && f.capMinutes && value.finished === 'capped' ? (
            <Field id="wod-capped" label="Répétitions faites au total" hint="Tous les mouvements additionnés, jusqu’à la limite"
              error={value.cappedReps.trim() && whole(value.cappedReps) === null ? 'Un nombre entier' : null}>
              <Input id="wod-capped" type="number" inputMode="numeric" min={0} max={5000} placeholder="143" value={value.cappedReps} onChange={(e) => set({ cappedReps: e.target.value })} hasHint />
            </Field>
          ) : (
            <Field id="wod-time" label="Ton temps" hint="ex. 12:34" error={timeBad ? 'Écris le temps ainsi : 12:34' : null}>
              <Input id="wod-time" inputMode="text" placeholder="12:34" value={value.time} onChange={(e) => set({ time: e.target.value })} hasHint invalid={timeBad} />
            </Field>
          )}
        </>
      )}
      <Checkbox id="wod-scaled" label="Adapté" hint="Charge plus légère ou mouvement simplifié" checked={value.scaled} onChange={(v) => set({ scaled: v })} />
      {error ? <Text size="sm" role="alert" tone="danger">{error}</Text> : null}
    </Stack>
  );
}
