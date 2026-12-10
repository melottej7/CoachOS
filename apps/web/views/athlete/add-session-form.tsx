'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ATHLETE_SESSION_PAST_DAYS, addDays, isStrength, QUICK_EFFORTS, SPORT_LABELS, SPORTS, utcToLocal, weekStart, type ActivityFormat, type FeedbackActivity, type Sport } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, ChipChoice, Cluster, Field, Input, Select, Stack, Text, Textarea } from '@/design';
import { ActivityImport, type StravaLink } from './activity-import';
import s from './add-session.module.css';

/**
 * D-255 · « Ajouter une séance faite » : l’élève dit ce qu’il a fait de sa propre initiative, prévue ou non.
 * Décision 2026-12-10-seance-libre-rapide : au téléphone, en quatre touchers (sport, jour, durée, ressenti), le reste
 * replié dans « Ajouter des détails ». Son coach la voit « Hors programme » dans son calendrier et ses retours.
 */
const DURATIONS = [20, 30, 45, 60, 90] as const;
const durationLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);
const EFFORTS = QUICK_EFFORTS.map((e) => ({ value: e.rpe, label: e.label }));

export function AddSessionForm({ wid, today, sports, initialDate, timeZone, strava }: {
  wid: string; today: string; timeZone: string;
  /** Décision 2026-12-10-seance-libre-strava : Strava relié, l’activité se choisit et remplit le formulaire. */
  strava?: StravaLink;
  /** Les sports de l’élève, le plus pratiqué d’abord (3 ou 4) ; les autres sous « Autre ». */
  sports: Sport[];
  /** Jour touché dans le programme (sinon aujourd’hui). */
  initialDate?: string;
}) {
  const router = useRouter();
  const yesterday = addDays(today, -1);
  const start = initialDate && initialDate <= today && initialDate >= addDays(today, -ATHLETE_SESSION_PAST_DAYS) ? initialDate : today;
  const [sport, setSport] = useState<Sport>(sports[0] ?? 'running');
  const [otherSport, setOtherSport] = useState(false);
  const [date, setDate] = useState(start);
  const [dayPick, setDayPick] = useState<'today' | 'yesterday' | 'other'>(start === today ? 'today' : start === yesterday ? 'yesterday' : 'other');
  const [minutes, setMinutes] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  const [km, setKm] = useState('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [activities, setActivities] = useState<FeedbackActivity[]>([]);
  const [imported, setImported] = useState<{ file: ActivityFormat; minutes: string; km: string } | null>(null);
  const add = useIntent<{ id: string }>();
  const endurance = !isStrength(sport);
  const n = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);
  const mins = n(minutes);

  // Activités choisies (Strava ou montre) : sport, jour, durée et distance remplis, corrigeables.
  function takeActivities(next: FeedbackActivity[]) {
    setActivities(next);
    if (!next.length) { setImported(null); return; }
    const sec = next.reduce((t, a) => t + (a.seconds ?? 0), 0);
    const m = next.reduce((t, a) => t + (a.distanceM ?? 0), 0);
    const mm = sec ? String(Math.max(1, Math.round(sec / 60))) : '';
    const kk = m ? String(Math.round(m / 10) / 100).replace('.', ',') : '';
    setMinutes(mm); setKm(kk);
    const first = next[0]!;
    if (first.sport) { setSport(first.sport); setOtherSport(!sports.includes(first.sport)); }
    const d = first.startedAt ? utcToLocal(new Date(first.startedAt), timeZone).date : null;
    if (d && d <= today && d >= addDays(today, -ATHLETE_SESSION_PAST_DAYS)) {
      setDate(d); setDayPick(d === today ? 'today' : d === yesterday ? 'yesterday' : 'other');
    }
    setImported({ file: first.format, minutes: mm, km: kk });
  }

  async function submit() {
    const r = await add.run('POST', `/api/v1/workspaces/${wid}/athlete-sessions`, {
      localDate: date, sport, durationMinutes: mins === null ? undefined : Math.round(mins), distanceKm: endurance ? n(km) : null,
      title: title || null, comment: comment || null, rpe,
      activities, measureFile: imported && imported.minutes === minutes && imported.km === km && (minutes || km) ? imported.file : null,
    });
    if (r) { router.push(`/athlete/${wid}/schedule?week=${weekStart(date)}&ajoutee=1`); router.refresh(); }
  }
  const field = (path: string) => (add.error?.kind === 'error' ? add.error.fields?.find((f) => f.path === path)?.rule : undefined);
  const sportOptions = [...sports.map((x) => ({ value: x as string, label: SPORT_LABELS[x] })), { value: 'other', label: 'Autre' }];
  const detailsError = Boolean(field('distanceKm') || field('title') || field('comment'));

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Stack gap={5}>
        {strava?.available && strava.connected ? (
          <Stack gap={2}>
            <Text strong>Déjà sur Strava ?</Text>
            <ActivityImport wid={wid} plannedDate={date} plannedSport={sport} timeZone={timeZone} items={activities} onChange={takeActivities} strava={strava}
              free={{ from: addDays(today, -13), to: today }} onStravaName={(name) => setTitle((t) => t || name.slice(0, 120))} />
          </Stack>
        ) : strava?.available ? (
          <Text size="sm" muted>Sur Strava ? <a href={strava.profileHref}>Relie ton compte</a> : tes sorties se choisiront ici, sans rien recopier.</Text>
        ) : null}
        <ChipChoice legend="Sport" name="as-sport" clearable={false} options={sportOptions} value={otherSport ? 'other' : sport}
          onChange={(v) => { if (v === 'other') { setOtherSport(true); return; } if (v) { setOtherSport(false); setSport(v as Sport); } }}>
          {otherSport ? (
            <Field id="as-sport-other" label="Quel sport ?">
              <Select id="as-sport-other" value={sport} onChange={(e) => setSport(e.target.value as Sport)}>
                {SPORTS.map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}
              </Select>
            </Field>
          ) : null}
        </ChipChoice>

        <ChipChoice legend="Quand ?" name="as-day" clearable={false} row options={[
          { value: 'today', label: 'Aujourd’hui' }, { value: 'yesterday', label: 'Hier' }, { value: 'other', label: 'Autre jour' },
        ]} value={dayPick} onChange={(v) => {
          if (!v) return;
          setDayPick(v as typeof dayPick);
          if (v === 'today') setDate(today); else if (v === 'yesterday') setDate(yesterday);
        }}>
          {dayPick === 'other' ? (
            <Field id="as-date" label="Jour" error={field('localDate')}>
              <Input id="as-date" type="date" value={date} max={today} min={addDays(today, -ATHLETE_SESSION_PAST_DAYS)} onChange={(e) => setDate(e.target.value)} />
            </Field>
          ) : field('localDate') ? <Text size="sm" tone="danger" role="alert">{field('localDate')}</Text> : null}
        </ChipChoice>

        <Stack gap={2}>
          <Field id="as-min" label="Durée (minutes)" error={field('durationMinutes')}>
            <Input id="as-min" type="number" inputMode="numeric" min={1} max={1440} value={minutes} placeholder="Ex. 45" onChange={(e) => setMinutes(e.target.value)} required />
          </Field>
          <div className={s.quick} role="group" aria-label="Durées courantes">
            {DURATIONS.map((m) => (
              <button key={m} type="button" className={s.quickBtn} aria-pressed={mins === m} onClick={() => setMinutes(String(m))}>{durationLabel(m)}</button>
            ))}
          </div>
        </Stack>

        <ChipChoice legend="Ressenti" hint="Facultatif" name="as-rpe" row options={EFFORTS} value={rpe} onChange={setRpe} clearLabel="Sans ressenti" />

        <details className={s.more} open={detailsError || undefined}>
          <summary className={s.moreSummary}>Ajouter des détails <Text as="span" size="sm" muted>{endurance ? 'distance, nom, un mot' : 'nom, un mot'}</Text></summary>
          <Stack gap={4} className={s.moreBody}>
            {endurance ? (
              <Field id="as-km" label="Distance (km)" error={field('distanceKm')}>
                <Input id="as-km" type="text" inputMode="decimal" placeholder="Facultatif" value={km} onChange={(e) => setKm(e.target.value)} />
              </Field>
            ) : null}
            <Field id="as-title" label="Nom" hint={`Facultatif ; sinon « ${SPORT_LABELS[sport]} »`}>
              <Input id="as-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} hasHint />
            </Field>
            <Field id="as-comment" label="Un mot pour ton coach" hint="Facultatif : comment ça s’est passé, pourquoi tu l’as ajoutée">
              <Textarea id="as-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} hasHint />
            </Field>
          </Stack>
        </details>

        <Cluster gap={3}>
          <Button type="submit" size="lg" variant="coach" icon="check" loading={add.pending}>Ajouter la séance</Button>
          <Button variant="ghost" onClick={() => router.back()}>Annuler</Button>
        </Cluster>
        {add.error && !(add.error.kind === 'error' && add.error.fields?.length) ? <Text size="sm" tone="danger" role="alert">{add.error.kind === 'error' ? add.error.message : 'Pas de connexion : réessaie.'}</Text> : null}
        {add.error?.kind === 'error' && add.error.fields?.some((f) => !['localDate', 'durationMinutes', 'distanceKm', 'title', 'comment'].includes(f.path)) ? <Text size="sm" tone="danger" role="alert">{add.error.fields[0]!.rule}</Text> : null}
      </Stack>
    </form>
  );
}
