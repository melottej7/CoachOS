'use client';

import { useState, type FormEvent } from 'react';
import { MAX_REFERENCE_MINUTES, type CoachGesture } from '@coachos/domain';
import { fieldError } from '@/components/use-intent';
import { Button, Field, Input, Text } from '@/design';
import { useAction } from '@/views/coach/use-action';
import s from './settings.module.css';

/** D-264 · « Sans CoachOS, ça me prenait … min » : donné une fois par le coach, effacé en vidant le champ. */
export function TimeReference({ wid, gesture, unit, initial }: { wid: string; gesture: CoachGesture; unit: string; initial: number | null }) {
  const [text, setText] = useState(initial === null ? '' : String(initial));
  const [saved, setSaved] = useState(false);
  const { act, pending, error } = useAction();
  const value = text.trim() === '' ? null : Number(text.trim());
  const wrong = value !== null && (!Number.isInteger(value) || value < 1 || value > MAX_REFERENCE_MINUTES);
  const unchanged = value === initial;
  const id = `ref-${gesture}`;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (wrong || pending) return;
    setSaved(false);
    if (await act('PUT', `/api/v1/workspaces/${wid}/coach-time/references`, { gesture, minutes: value })) setSaved(true);
  }

  return (
    <form onSubmit={save} noValidate>
      <Field id={id} label={`Sans CoachOS (minutes ${unit})`} error={wrong ? `Un nombre entier entre 1 et ${MAX_REFERENCE_MINUTES}` : fieldError(error, 'minutes') ?? null}>
        <div className={s.timeRefRow}>
          <Input id={id} inputMode="numeric" autoComplete="off" value={text} invalid={wrong} placeholder="ex. 15"
            onChange={(e) => { setText(e.target.value); setSaved(false); }} />
          <Button type="submit" size="sm" loading={pending} disabled={wrong || unchanged}>Enregistrer</Button>
        </div>
      </Field>
      {saved ? <Text as="span" size="sm" muted role="status">Enregistré</Text> : null}
      {error && !fieldError(error, 'minutes') ? <Text as="span" size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
    </form>
  );
}
