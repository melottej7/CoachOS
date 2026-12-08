'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ATHLETE_SESSION_PAST_DAYS, addDays, SPORT_LABELS, SPORTS, weekStart, type Sport, isStrength } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, Cluster, Field, Input, Select, Stack, Text, Textarea } from '@/design';

/**
 * D-255 · « Ajouter une séance » : l’élève dit ce qu’il a fait hors de son programme (sport, jour, durée, distance,
 * un mot). Son coach la voit dans son calendrier, marquée « Ajoutée par l’élève », et dans ses retours.
 */
export function AddSessionForm({ wid, today }: { wid: string; today: string }) {
  const router = useRouter();
  const [sport, setSport] = useState<Sport>('running');
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState('');
  const [km, setKm] = useState('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const add = useIntent<{ id: string }>();
  const endurance = !isStrength(sport);
  const n = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);

  async function submit() {
    const r = await add.run('POST', `/api/v1/workspaces/${wid}/athlete-sessions`, {
      localDate: date, sport, durationMinutes: n(minutes) === null ? undefined : Math.round(n(minutes)!), distanceKm: endurance ? n(km) : null, title: title || null, comment: comment || null,
    });
    if (r) { router.push(`/athlete/${wid}/schedule?week=${weekStart(date)}`); router.refresh(); }
  }
  const field = (path: string) => (add.error?.kind === 'error' ? add.error.fields?.find((f) => f.path === path)?.rule : undefined);

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Stack gap={4}>
        <Field id="as-sport" label="Sport">
          <Select id="as-sport" value={sport} onChange={(e) => setSport(e.target.value as Sport)}>
            {SPORTS.map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}
          </Select>
        </Field>
        <Field id="as-date" label="Jour" error={field('localDate')}>
          <Input id="as-date" type="date" value={date} max={today} min={addDays(today, -ATHLETE_SESSION_PAST_DAYS)} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Cluster gap={4}>
          <Field id="as-min" label="Durée (minutes)" error={field('durationMinutes')}>
            <Input id="as-min" type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
          </Field>
          {endurance ? (
            <Field id="as-km" label="Distance (km)" error={field('distanceKm')}>
              <Input id="as-km" type="text" inputMode="decimal" placeholder="Facultatif" value={km} onChange={(e) => setKm(e.target.value)} />
            </Field>
          ) : null}
        </Cluster>
        <Field id="as-title" label="Nom" hint={`Facultatif ; sinon « ${SPORT_LABELS[sport]} »`}>
          <Input id="as-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} hasHint />
        </Field>
        <Field id="as-comment" label="Un mot pour ton coach" hint="Facultatif : comment ça s’est passé">
          <Textarea id="as-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} hasHint />
        </Field>
        <Cluster gap={3}>
          <Button type="submit" variant="coach" icon="check" loading={add.pending}>Ajouter la séance</Button>
          <Button variant="ghost" onClick={() => router.back()}>Annuler</Button>
        </Cluster>
        {add.error && !(add.error.kind === 'error' && add.error.fields?.length) ? <Text size="sm" tone="danger" role="alert">{add.error.kind === 'error' ? add.error.message : 'Pas de connexion : réessaie.'}</Text> : null}
        {add.error?.kind === 'error' && add.error.fields?.some((f) => !['localDate', 'durationMinutes', 'distanceKm'].includes(f.path)) ? <Text size="sm" tone="danger" role="alert">{add.error.fields[0]!.rule}</Text> : null}
      </Stack>
    </form>
  );
}
