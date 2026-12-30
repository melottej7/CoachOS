'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { formatLongDate, SPORT_LABELS, SPORTS, weekStart, type Sport } from '@coachos/domain';

/** Une course se court, se roule ou se nage : pas de « Musculation ». */
// Hyrox et CrossFit ont leurs compétitions ; musculation et remise en forme, non.
const RACE_SPORTS = SPORTS.filter((x) => x !== 'strength' && x !== 'fitness');
import { useIntent } from '@/components/use-intent';
import { Button, Field, Input, Popover, Select, Stack, Text } from '@/design';
import { ErrorSummary } from '@/views/error-summary';
import s from './calendar.module.css';

/**
 * D-257 · « Ajouter une course » en trois champs : nom (distance et chrono visé s’y lisent, « 10 km en moins de 50 min »),
 * date, sport. La course est un objectif daté de l’élève (visible par lui) et s’affiche sur son jour dans la semaine.
 * Après l’ajout : la semaine de la course (paramètre `weekParam`), sur cette page ou sur `after`.
 */
export function AddRace({ compact, ...form }: RaceFormProps & { compact?: boolean }) {
  const [key, setKey] = useState(0);
  const [added, setAdded] = useState<string | null>(null);
  return (
    <>
      <Popover label="Ajouter une course" icon="flag" text={compact ? 'Course' : 'Ajouter une course'}>
        {(close) => <RaceForm key={key} {...form} onAdded={(text) => { close(); setKey((k) => k + 1); setAdded(text); }} />}
      </Popover>
      {added ? <span role="status" className="ds-visually-hidden">{added}</span> : null}
    </>
  );
}

interface RaceFormProps { wid: string; aid: string; sport: Sport | null; date?: string; weekParam?: 'week' | 'semaine'; after?: string }

/** Le formulaire seul : dans le petit menu ci-dessus, ou ouvert depuis « Outils » au calendrier. */
export function RaceForm({ wid, aid, sport, date, weekParam = 'week', after, onAdded }: RaceFormProps & { onAdded: (text: string) => void }) {
  const router = useRouter();
  const intent = useIntent<unknown>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = String(f.get('title') ?? '').trim();
    const day = String(f.get('targetDate') ?? '');
    const r = await intent.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/goals`, { title, sport: f.get('sport'), targetDate: day || null });
    if (r === null) return;
    onAdded(`Course ajoutée : ${title}, le ${formatLongDate(day).toLowerCase()}.`);
    // La semaine de la course, sur cette page ou sur `after` (le calendrier, depuis « Nouvelle séance »).
    const u = new URL(after ?? window.location.href, window.location.origin);
    u.searchParams.set(weekParam, weekStart(day));
    const next = `${u.pathname}${u.search}${u.hash}`;
    if (next === `${window.location.pathname}${window.location.search}${window.location.hash}`) router.refresh();
    else router.push(next);
  }

  return (
    <form className={s.raceForm} onSubmit={(e) => void submit(e)} aria-label="Ajouter une course">
      <Stack gap={3}>
        <ErrorSummary error={intent.error} labels={{ title: 'Nom de la course', targetDate: 'Date de la course' }} ids={{ title: `race-title-${aid}`, targetDate: `race-date-${aid}` }} />
        <Field id={`race-title-${aid}`} label="Nom de la course" hint="La distance et le chrono visé s’y lisent">
          <Input id={`race-title-${aid}`} name="title" maxLength={200} required placeholder="Ex. 10 km de Namur en moins de 50 min" hasHint />
        </Field>
        <Field id={`race-date-${aid}`} label="Date de la course">
          <Input id={`race-date-${aid}`} name="targetDate" type="date" required defaultValue={date} />
        </Field>
        <Field id={`race-sport-${aid}`} label="Sport de la course">
          <Select id={`race-sport-${aid}`} name="sport" defaultValue={sport && (RACE_SPORTS as readonly Sport[]).includes(sport) ? sport : 'running'}>{RACE_SPORTS.map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}</Select>
        </Field>
        <Text size="sm" muted>Elle devient un objectif daté, visible par l’élève.</Text>
        <Button type="submit" size="sm" variant="primary" icon="flag" loading={intent.pending}>Ajouter la course</Button>
      </Stack>
    </form>
  );
}
