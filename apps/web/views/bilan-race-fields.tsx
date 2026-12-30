'use client';

import {
  BACKGROUND_RACES_MAX, FIRST_RACE_YEAR, GOAL_DISTANCE_LABELS, needsClimb, needsKm, parseChrono, RACE_PRIORITIES, RACE_PRIORITY_LABELS, raceEventGroups, SPORT_LABELS, sportOfEvent,
  type GoalDistance, type OtherRace, type PastRace, type RacePriority, type Sport,
} from '@coachos/domain';
import { Button, ChipChoice, Cluster, Field, Grid, Input, Select, Stack, Text } from '@/design';
import s from './bilan-flow.module.css';

/**
 * Courses du bilan approfondi (décision 2026-12-30-bilan-approfondi) : celles déjà faites et celles en vue, cinq au plus.
 * Chaque course est un petit formulaire gardé en texte ; une ligne vide ne compte pas, une ligne incomplète se signale.
 */

export interface PastRow { key: string; event: GoalDistance | ''; year: string; chrono: string; name: string; km: string; climb: string }
export interface OtherRow { key: string; name: string; date: string; event: GoalDistance | ''; priority: RacePriority }
let seq = 0;
const key = () => `r${++seq}`;
export const emptyPast = (): PastRow => ({ key: key(), event: '', year: '', chrono: '', name: '', km: '', climb: '' });
export const emptyOther = (): OtherRow => ({ key: key(), name: '', date: '', event: '', priority: 'prep' });

/** Chrono tel qu’on le retape : « 3h20 », « 45:30 ». */
export const chronoText = (x: number | null | undefined) => {
  if (!x) return '';
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), sec = x % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}${sec ? `:${String(sec).padStart(2, '0')}` : ''}` : `${m}:${String(sec).padStart(2, '0')}`;
};
export const numberText = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));
/** « 42,2 » lu en nombre ; undefined : illisible ou hors bornes. */
export function readNumber(t: string, min: number, max: number, whole = false): number | null | undefined {
  const c = t.trim().replace(/[\s ]/g, '').replace(',', '.');
  if (!c) return null;
  const n = Number(c);
  return Number.isFinite(n) && n >= min && n <= max && (!whole || Number.isInteger(n)) ? n : undefined;
}
/** Chrono de 1 minute à 100 heures ; undefined : illisible. */
export function readChrono(t: string): number | null | undefined {
  if (!t.trim()) return null;
  const v = parseChrono(t);
  return v !== null && v >= 60 && v <= 360_000 ? v : undefined;
}

export const pastRows = (races: readonly PastRace[]): PastRow[] =>
  races.map((r) => ({ key: key(), event: r.event, year: String(r.year), chrono: chronoText(r.seconds), name: r.name ?? '', km: numberText(r.km), climb: numberText(r.climbM) }));
export const otherRows = (races: readonly OtherRace[]): OtherRow[] => races.map((r) => ({ key: key(), name: r.name, date: r.date, event: r.event ?? '', priority: r.priority }));

export const isBlankPast = (r: PastRow) => !r.event && !r.year && !r.chrono.trim() && !r.name.trim();
export const isBlankOther = (r: OtherRow) => !r.name.trim() && !r.date && !r.event;

type Errors<K extends string> = Partial<Record<K, string>>;
export function pastErrors(r: PastRow): Errors<'event' | 'year' | 'chrono' | 'km' | 'climb'> {
  if (isBlankPast(r)) return {};
  return {
    ...(r.event ? {} : { event: 'Choisis l’épreuve' }), ...(r.year ? {} : { year: 'Choisis l’année' }),
    ...(readChrono(r.chrono) === undefined ? { chrono: 'Écris par exemple 1h52 ou 45:30' } : {}),
    ...(readNumber(r.km, 0.1, 1000) === undefined ? { km: 'Un nombre de kilomètres' } : {}), ...(readNumber(r.climb, 0, 30_000, true) === undefined ? { climb: 'Un nombre de mètres' } : {}),
  };
}
export const otherErrors = (r: OtherRow): Errors<'name' | 'date'> =>
  (isBlankOther(r) ? {} : { ...(r.name.trim() ? {} : { name: 'Donne le nom de la course' }), ...(r.date ? {} : { date: 'Indique la date' }) });

export const readPast = (rows: readonly PastRow[]): PastRace[] => rows.filter((r) => !isBlankPast(r) && !Object.keys(pastErrors(r)).length).map((r) => {
  const event = r.event as GoalDistance;
  return {
    event, year: Number(r.year), seconds: readChrono(r.chrono) ?? null, name: r.name.trim() || null,
    km: needsKm(event) ? readNumber(r.km, 0.1, 1000) ?? null : null, climbM: hasClimb(event) ? readNumber(r.climb, 0, 30_000, true) ?? null : null,
  };
});
export const readOther = (rows: readonly OtherRow[]): OtherRace[] =>
  rows.filter((r) => !isBlankOther(r) && !Object.keys(otherErrors(r)).length).map((r) => ({ name: r.name.trim(), date: r.date, event: r.event || null, priority: r.priority }));

const hasClimb = (e: GoalDistance | '') => Boolean(e) && needsClimb(e as GoalDistance, sportOfEvent(e as GoalDistance, 'running'));

function EventSelect({ id, value, sports, onChange, invalid, none }: { id: string; value: GoalDistance | ''; sports: readonly Sport[]; onChange: (e: GoalDistance | '') => void; invalid?: boolean; none: string }) {
  return (
    <Select id={id} value={value} invalid={invalid} onChange={(e) => onChange(e.target.value as GoalDistance | '')}>
      <option value="">{none}</option>
      {raceEventGroups(sports).map((g) => (
        <optgroup key={g.sport} label={SPORT_LABELS[g.sport]}>{g.events.map((e) => <option key={e} value={e}>{GOAL_DISTANCE_LABELS[e]}</option>)}</optgroup>
      ))}
      <option value="other">{GOAL_DISTANCE_LABELS.other}</option>
    </Select>
  );
}

const RowHead = ({ n, onRemove }: { n: number; onRemove: () => void }) => (
  <Cluster between gap={2}>
    <Text strong>Course {n}</Text>
    <Button size="sm" variant="ghost" icon="trash" onClick={onRemove}>Retirer<span className="ds-visually-hidden"> la course {n}</span></Button>
  </Cluster>
);

export function PastRaceFields({ rows, onChange, sports, thisYear, showErrors }: {
  rows: PastRow[]; onChange: (rows: PastRow[]) => void; sports: readonly Sport[]; thisYear: number; showErrors: boolean;
}) {
  const set = (k: string, patch: Partial<PastRow>) => onChange(rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const years = Array.from({ length: thisYear - FIRST_RACE_YEAR + 1 }, (_, i) => thisYear - i);
  return (
    <Stack gap={3}>
      {rows.map((r, i) => {
        const e = showErrors ? pastErrors(r) : {};
        const id = (f: string) => `past-${i + 1}-${f}`;
        return (
          <div key={r.key} className={s.raceRow} role="group" aria-label={`Course ${i + 1}`}>
            <RowHead n={i + 1} onRemove={() => onChange(rows.length > 1 ? rows.filter((x) => x.key !== r.key) : [emptyPast()])} />
            <Grid min={140} gap={3}>
              <Field id={id('event')} label="Épreuve" error={e.event ?? null}><EventSelect id={id('event')} none="Choisir" value={r.event} sports={sports} invalid={!!e.event} onChange={(v) => set(r.key, { event: v })} /></Field>
              <Field id={id('year')} label="Année" error={e.year ?? null}>
                <Select id={id('year')} value={r.year} invalid={!!e.year} onChange={(x) => set(r.key, { year: x.target.value })}>
                  <option value="">Choisir</option>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </Select>
              </Field>
              {needsKm(r.event || null) ? <Field id={id('km')} label="Distance (km)" error={e.km ?? null}><Input id={id('km')} inputMode="decimal" maxLength={7} value={r.km} invalid={!!e.km} onChange={(x) => set(r.key, { km: x.target.value })} /></Field> : null}
              {hasClimb(r.event) ? <Field id={id('climb')} label="Dénivelé (m D+)" error={e.climb ?? null}><Input id={id('climb')} inputMode="numeric" maxLength={6} value={r.climb} invalid={!!e.climb} onChange={(x) => set(r.key, { climb: x.target.value })} /></Field> : null}
              <Field id={id('chrono')} label="Chrono" hint={e.chrono ? undefined : 'Facultatif · 1h52, 45:30'} error={e.chrono ?? null}>
                <Input id={id('chrono')} hasHint={!e.chrono} autoComplete="off" maxLength={12} value={r.chrono} invalid={!!e.chrono} onChange={(x) => set(r.key, { chrono: x.target.value })} />
              </Field>
              <Field id={id('name')} label="Nom" hint="Facultatif"><Input id={id('name')} hasHint maxLength={80} value={r.name} onChange={(x) => set(r.key, { name: x.target.value })} /></Field>
            </Grid>
          </div>
        );
      })}
      {rows.length < BACKGROUND_RACES_MAX ? <Cluster><Button icon="plus" onClick={() => onChange([...rows, emptyPast()])}>Ajouter une autre course</Button></Cluster> : null}
    </Stack>
  );
}

export function OtherRaceFields({ rows, onChange, sports, today, showErrors }: {
  rows: OtherRow[]; onChange: (rows: OtherRow[]) => void; sports: readonly Sport[]; today: string; showErrors: boolean;
}) {
  const set = (k: string, patch: Partial<OtherRow>) => onChange(rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  return (
    <Stack gap={3}>
      {rows.map((r, i) => {
        const e = showErrors ? otherErrors(r) : {};
        const id = (f: string) => `next-${i + 1}-${f}`;
        return (
          <div key={r.key} className={s.raceRow} role="group" aria-label={`Course ${i + 1}`}>
            <RowHead n={i + 1} onRemove={() => onChange(rows.filter((x) => x.key !== r.key))} />
            <Grid min={140} gap={3}>
              <Field id={id('name')} label="Nom de la course" error={e.name ?? null}><Input id={id('name')} maxLength={120} value={r.name} invalid={!!e.name} onChange={(x) => set(r.key, { name: x.target.value })} /></Field>
              <Field id={id('date')} label="Date" error={e.date ?? null}><Input id={id('date')} type="date" min={today} value={r.date} invalid={!!e.date} onChange={(x) => set(r.key, { date: x.target.value })} /></Field>
              <Field id={id('event')} label="Épreuve"><EventSelect id={id('event')} none="Non précisée" value={r.event} sports={sports} onChange={(v) => set(r.key, { event: v })} /></Field>
            </Grid>
            <ChipChoice name={id('priority')} idPrefix={id('priority')} legend="Par rapport à l’objectif" clearable={false} value={r.priority}
              options={RACE_PRIORITIES.map((p) => ({ value: p, label: RACE_PRIORITY_LABELS[p] }))} onChange={(p) => set(r.key, { priority: p ?? 'prep' })} />
          </div>
        );
      })}
      {rows.length < BACKGROUND_RACES_MAX ? <Cluster><Button icon="plus" onClick={() => onChange([...rows, emptyOther()])}>{rows.length ? 'Ajouter une autre course' : 'Ajouter une course'}</Button></Cluster> : null}
    </Stack>
  );
}
