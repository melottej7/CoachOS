import {
  deltaShort, formatClock, formatKm, formatShortDate, loadTrendText, SPORT_LABELS, STAT_DEFINITIONS, type LoadTrend, type PeriodDelta, type StatsSummary,
} from '@coachos/domain';
import { Badge, Cluster, DataTable, Disclosure, EmptyState, Eyebrow, Heading, KpiGrid, Meter, SegmentedLinks, Stack, Text, WeekBars, type KpiItem } from '@/design';
import s from './stats-panel.module.css';

// Panneau de statistiques (CE-S-01 à 04, CE-E-03, D-037), refonte Chrono (D-134) ; commun à l’élève et au coach.
// 30 décembre 2026 : les chiffres d’abord, l’écart en court ; les semaines, le tableau et les définitions s’ouvrent d’un toucher.

const hours = (x: number) => (x ? formatClock(Math.round(x / 60) * 60) : '0 min');
const day = (d: string) => formatShortDate(d).replace(/\.$/, '');

function delta(value: number | null | undefined, unit: 'pts' | 'pct' | 'rpe'): KpiItem['delta'] {
  const t = deltaShort(value ?? null, unit);
  return t ? { dir: t === 'stable' ? 'flat' : (value ?? 0) > 0 ? 'up' : 'down', text: t } : undefined;
}

const TREND_TONE = { spike: 'warning', up: 'info', steady: 'success', down: 'info' } as const;

/** Audit UX (13 déc. 2026) : une séance ajoutée par l’élève se lit à part, « + 1 sortie libre ». */
const extraText = (n: number) => (n ? ` · + ${n} sortie${n > 1 ? 's' : ''} libre${n > 1 ? 's' : ''}` : '');

export function StatsPanel({ s: st, weeks, periodHref, you, delta: d, trend, sources }: {
  s: StatsSummary; weeks: number; periodHref: (w: number) => string; you: boolean; delta?: PeriodDelta; trend?: LoadTrend | null;
  /** D’où viennent les mesures (coach) : rangé avec les définitions. */ sources?: string[];
}) {
  const any = st.weeks.some((w) => w.planned);
  const tt = trend ? loadTrendText(trend, you) : null;
  const items: KpiItem[] = [
    { label: 'Régularité', value: st.completion === null ? '—' : `${st.completion} %`, meter: st.completion ?? 0,
      sub: `${st.done} sur ${st.due}${extraText(st.extra)}${st.noFeedback ? ` · ${st.noFeedback} sans retour` : ''}`, delta: delta(d?.completionPts, 'pts') },
    { label: 'Volume réalisé', value: hours(st.doneSeconds), sub: `${hours(st.plannedSeconds)} prévues${st.estimatedSeconds ? ` · ${hours(st.estimatedSeconds)} estimées` : ''}`, delta: delta(d?.volumePct, 'pct') },
    // Rien de mesuré ni de prévu en distance (salle) : la case disparaît au lieu d’afficher un tiret.
    ...(st.doneMeters || st.plannedMeters ? [{ label: 'Distance', value: st.doneMeters ? formatKm(st.doneMeters) : '—', sub: st.plannedMeters ? `${formatKm(st.plannedMeters)} prévus` : undefined, delta: delta(d?.distancePct, 'pct') }] : []),
    { label: 'Effort ressenti', value: st.avgRpe === null ? '—' : `${String(st.avgRpe).replace('.', ',')}/10`, sub: 'en moyenne', delta: delta(d?.rpeDiff, 'rpe') },
    { label: 'Charge', value: st.load ? st.load.toLocaleString('fr-BE') : '—', sub: st.loadSessions ? `points · ${st.loadSessions} séance${st.loadSessions > 1 ? 's' : ''}` : 'aucun effort noté', delta: delta(d?.loadPct, 'pct') },
    { label: 'Série', value: `${st.streakWeeks} sem.`, sub: st.streakWeeks ? 'd’affilée' : 'à relancer' },
  ];
  const compared = items.some((k) => k.delta);
  return (
    <Stack gap={4}>
      <Cluster between gap={3}>
        <Heading level={2} size={4} id={you ? undefined : 'suivi-title'}>{you ? 'Tes entraînements' : 'Entraînements'}</Heading>
        <SegmentedLinks label="Période" items={[4, 8, 12].map((n) => ({ href: periodHref(n), label: `${n} sem.`, current: n === weeks }))} />
      </Cluster>
      <Stack gap={2}>
        <KpiGrid items={items} />
        {compared ? <Text size="sm" muted>↑ ↓ écart avec les {weeks} semaines d’avant</Text> : null}
      </Stack>

      {/* Forme et fatigue : la charge des 7 derniers jours contre la moyenne des 28, sans montre. */}
      {trend && tt ? (
        <div data-testid="load-trend"><Cluster gap={2}><Badge tone={TREND_TONE[trend.level]} dot>{tt.title}</Badge><Text as="span" size="sm">{tt.text}</Text></Cluster></div>
      ) : null}

      {st.bySport.length > 1 ? (
        <Stack gap={2}>
          <Eyebrow>Par sport</Eyebrow>
          <ul className={s.sports}>
            {st.bySport.map((x) => (
              <li key={x.sport} className={s.sport}>
                <span>{SPORT_LABELS[x.sport]}</span>
                <Meter value={x.share} />
                <Text as="span" size="sm" tabular strong>{x.share} %</Text>
              </li>
            ))}
          </ul>
        </Stack>
      ) : null}

      {any ? (
        <Disclosure summary="Semaine par semaine">
          <Stack gap={5}>
            <WeekBars title={`Volume par semaine sur ${weeks} semaines : prévu et réalisé`} legend={{ track: 'Prévu', fill: 'Réalisé' }}
              bars={st.weeks.map((w) => ({
                key: w.monday, label: day(w.monday), track: Math.round(w.plannedSeconds / 60), fill: Math.round(w.doneSeconds / 60),
                detail: `Semaine du ${day(w.monday)} : ${hours(w.doneSeconds)} réalisées sur ${hours(w.plannedSeconds)} prévues · ${w.done} prévue${w.done > 1 ? 's' : ''} faite${w.done > 1 ? 's' : ''} sur ${w.planned}${extraText(w.extra)}`,
              }))} />
            {st.load ? (
              <WeekBars unit="points" title={`Charge d’entraînement par semaine sur ${weeks} semaines`} legend={{ fill: 'Charge (minutes × effort)' }}
                bars={st.weeks.map((w) => ({
                  key: `load-${w.monday}`, label: day(w.monday), track: 0, fill: w.load,
                  detail: `Semaine du ${day(w.monday)} : charge ${w.load.toLocaleString('fr-BE')}${w.avgRpe !== null ? ` · effort moyen ${String(w.avgRpe).replace('.', ',')}/10` : ''}`,
                }))} />
            ) : null}
            <DataTable caption={`Détail par semaine sur ${weeks} semaines`} head={['Semaine du', 'Faites', 'Réalisé', 'Prévu', 'Distance', 'Charge']}
              rows={st.weeks.map((w) => ({ key: w.monday, cells: [day(w.monday), `${w.done} / ${w.planned}`, hours(w.doneSeconds), hours(w.plannedSeconds), w.doneMeters ? formatKm(w.doneMeters) : '—', w.load ? w.load.toLocaleString('fr-BE') : '—'] }))} />
          </Stack>
        </Disclosure>
      ) : <EmptyState icon="chart" title="Rien à mesurer sur cette période">Aucune séance publiée sur ces {weeks} semaines.</EmptyState>}

      <Disclosure summary="Comment sont calculés ces chiffres ?">
        {sources?.length ? <Stack gap={1} aria-label="Source et fraîcheur des mesures">{sources.map((l) => <Text key={l} size="sm">{l}</Text>)}</Stack> : null}
        <dl className={s.defs}>{STAT_DEFINITIONS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </Disclosure>
    </Stack>
  );
}
