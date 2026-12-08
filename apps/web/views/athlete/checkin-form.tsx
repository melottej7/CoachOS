'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CHECKIN_INFO, CHECKIN_ITEMS, type Checkin, type CheckinItem, type LocalDate } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, ScaleChoice, Stack, Text } from '@/design';

/**
 * « Point de la semaine » (décision 2026-12-08-point-de-la-semaine) : quatre réponses de 1 à 5, vingt secondes.
 * Aucune question de santé, aucun texte libre ; l’élève peut corriger tant que la semaine est demandée.
 */
export function CheckinForm({ wid, weekStart, initial, after }: { wid: string; weekStart: LocalDate; initial: Checkin | null; after: string }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ checkin: Checkin }>();
  const [v, setV] = useState<Record<CheckinItem, number | null>>({
    energy: initial?.energy ?? null, drive: initial?.drive ?? null, load: initial?.load ?? null, time: initial?.time ?? null,
  });
  const complete = CHECKIN_ITEMS.every((k) => v[k] !== null);
  async function send() {
    if (!complete) return;
    const ok = await run('PUT', `/api/v1/workspaces/${wid}/checkin`, { weekStart, ...v });
    if (ok) { router.push(after); router.refresh(); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Stack gap={5}>
        {CHECKIN_ITEMS.map((k) => (
          <ScaleChoice key={k} name={`checkin-${k}`} idPrefix={`checkin-${k}`} legend={CHECKIN_INFO[k].question} min={1} max={5} value={v[k]}
            onChange={(n) => setV((x) => ({ ...x, [k]: n }))} lowLabel={CHECKIN_INFO[k].low} highLabel={CHECKIN_INFO[k].high} />
        ))}
        {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.fields[0]?.rule ?? error.message : 'Connexion perdue. Tes réponses sont gardées : réessaie.'}</Text> : null}
        <Button type="submit" variant="coach" size="lg" loading={pending} disabled={!complete}>{initial ? 'Enregistrer mes réponses' : 'Envoyer à mon coach'}</Button>
        <Text size="sm" muted>Ton coach voit ces quatre réponses, rien d’autre. Aucune question de santé : si quelque chose ne va pas, parle-lui en directement.</Text>
      </Stack>
    </form>
  );
}
