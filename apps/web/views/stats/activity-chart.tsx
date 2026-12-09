'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  activitySeries, axisTicks, CHART_GROUP_LABELS, CHART_METRIC_LABELS, CHART_RANGE_LABELS, CHART_RANGES, chartGroups, defaultMetric, deltaSentence,
  formatMetric, groupOf, metricsFor, RANGE_WEEKS, addDays, weekStart,
  type ChartGroup, type ChartMetric, type ChartRange, type ChartWeek, type DoneActivity,
} from '@coachos/domain';
import { ActivityBars, DataTable, Disclosure, EmptyState } from '@/design';
import s from './activity-chart.module.css';

/**
 * D-220 · « Ton activité » façon Strava : puces de sport, période (4 semaines, 3 mois, 1 an), total et écart en tête,
 * barres par semaine, détail de la semaine touchée. Tout se calcule sur place : changer de sport ou de période est
 * instantané. Le choix est retenu sur l’appareil (simple confort, jamais nécessaire).
 */

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const month = (d: string) => Number(d.slice(5, 7)) - 1;
const dayMonth = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[month(d)]}`;
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
const STORE = 'coachos.progress.chart';
const UNNOTED: Record<ChartMetric, string> = { distance: 'distance non notée', duration: 'durée non notée', tonnage: 'charges non notées', sets: 'séries non notées' };

function columnLabels(weeks: ChartWeek[], range: ChartRange): (string | null)[] {
  if (range === '4w') return weeks.map((w) => dayMonth(w.monday));
  // Une étiquette au premier lundi de chaque mois (et pas sur la toute première colonne si le mois suivant est proche).
  return weeks.map((w, i) => {
    const m = month(w.monday);
    const starts = i === 0 ? Number(w.monday.slice(8, 10)) <= 7 || range === '3m' : m !== month(weeks[i - 1]!.monday);
    if (!starts) return null;
    return range === '1y' ? INITIALS[m]! : MONTHS[m]!;
  });
}

function weekLine(w: ChartWeek, group: ChartGroup, metric: ChartMetric, today: string): string {
  const when = w.monday === weekStart(today) ? 'Cette semaine' : w.monday === addDays(weekStart(today), -7) ? 'Semaine dernière' : `Semaine du ${dayMonth(w.monday)}`;
  if (!w.sessions) return `${when} · aucune séance`;
  const parts = [w.value ? formatMetric(w.value, metric) : UNNOTED[metric], plural(w.sessions, 'séance')];
  if (metric !== 'duration' && w.seconds) parts.push(formatMetric(w.seconds, 'duration'));
  if (group !== 'strength' && group !== 'all' && metric !== 'distance' && w.meters) parts.push(formatMetric(w.meters, 'distance'));
  if (group === 'strength' && metric !== 'sets' && w.sets) parts.push(formatMetric(w.sets, 'sets'));
  return `${when} · ${parts.join(' · ')}`;
}

/** Sport le plus pratiqué ces 3 derniers mois (sinon sur tout l’historique) : la puce ouverte par défaut. */
function mainGroup(acts: DoneActivity[], groups: ChartGroup[], today: string): ChartGroup {
  if (groups.length <= 2) return groups.at(-1) ?? 'all';
  const recent = acts.filter((a) => a.localDate >= addDays(weekStart(today), -7 * 12));
  const pool = recent.length ? recent : acts;
  const count = new Map<ChartGroup, number>();
  for (const a of pool) count.set(groupOf(a.sport), (count.get(groupOf(a.sport)) ?? 0) + 1);
  const [first, second] = [...count.entries()].sort((x, y) => y[1] - x[1]);
  // Deux sports à égalité ou presque : « Tous » donne la meilleure vue d’ensemble.
  return first && (!second || first[1] >= second[1] * 2) ? first[0] : 'all';
}

export function ActivityChart({ acts, today, you }: { acts: DoneActivity[]; today: string; you: boolean }) {
  const groups = useMemo(() => chartGroups(acts), [acts]);
  const [group, setGroup] = useState<ChartGroup>(() => mainGroup(acts, groups, today));
  const [range, setRange] = useState<ChartRange>('4w');
  const [metrics, setMetrics] = useState<Partial<Record<ChartGroup, ChartMetric>>>({});
  const metric = metrics[group] ?? defaultMetric(group, acts);
  const series = useMemo(() => activitySeries(acts, group, metric, range, today), [acts, group, metric, range, today]);
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? series.weeks.length - 1;

  // Choix retenu sur cet appareil (élève et coach séparément) ; illisible ou absent : valeurs par défaut.
  const key = `${STORE}.${you ? 'me' : 'coach'}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as { group?: ChartGroup; range?: ChartRange } | null;
      if (saved?.group && groups.includes(saved.group)) setGroup(saved.group);
      if (saved?.range && CHART_RANGES.includes(saved.range)) setRange(saved.range);
    } catch { /* stockage indisponible : rien à faire */ }
  }, [key, groups]);
  const remember = (next: { group?: ChartGroup; range?: ChartRange }) => {
    try { localStorage.setItem(key, JSON.stringify({ group, range, ...next })); } catch { /* idem */ }
  };

  if (!acts.length) {
    return (
      <EmptyState icon="chart" title={you ? 'Ton graphique arrive avec ta première séance' : 'Pas encore de séance faite'}>
        {you ? 'Dis ce que tu as réalisé après chaque séance : tes semaines s’afficheront ici, sport par sport.' : 'Les semaines s’afficheront ici dès ses premiers retours.'}
      </EmptyState>
    );
  }

  const ticks = axisTicks(Math.max(0, ...series.weeks.map((w) => w.value)), metric);
  const delta = deltaSentence(series, range);
  const showChips = groups.length > 2;
  const sportName = group === 'all' ? 'toutes activités' : CHART_GROUP_LABELS[group].toLowerCase();
  const n = RANGE_WEEKS[range];

  return (
    <div className={s.wrap}>
      {showChips ? (
        <div className={s.chips} role="group" aria-label="Sport">
          {groups.map((g) => (
            <button key={g} type="button" className={s.chip} aria-pressed={g === group} onClick={() => { setGroup(g); setPicked(null); remember({ group: g }); }}>
              {CHART_GROUP_LABELS[g]}
            </button>
          ))}
        </div>
      ) : null}

      <div className={s.controls}>
        <div className={s.segmented} role="group" aria-label="Période">
          {CHART_RANGES.map((r) => (
            <button key={r} type="button" className={s.segment} aria-pressed={r === range} onClick={() => { setRange(r); setPicked(null); remember({ range: r }); }}>
              {CHART_RANGE_LABELS[r]}
            </button>
          ))}
        </div>
        {metricsFor(group).length > 1 ? (
          <div className={s.segmented} role="group" aria-label="Mesure">
            {metricsFor(group).map((m) => (
              <button key={m} type="button" className={s.segment} aria-pressed={m === metric} onClick={() => setMetrics((x) => ({ ...x, [group]: m }))}>
                {CHART_METRIC_LABELS[m]}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className={s.head} aria-live="polite">
        <p className={s.total}>
          <span className={s.big}>{formatMetric(series.total, metric)}</span>
          <span className={s.sub}>{plural(series.sessions, 'séance')} · {CHART_RANGE_LABELS[range]}{showChips || group !== 'all' ? ` · ${sportName}` : ''}</span>
        </p>
        {/* L’essentiel d’abord : « Rien à comparer » n’apprend rien, on ne montre l’écart que s’il existe. */}
        {delta && series.deltaPct !== null ? (
          <p className={s.delta} data-dir={series.deltaPct === null || series.deltaPct === 0 ? 'flat' : series.deltaPct > 0 ? 'up' : 'down'}>
            {series.deltaPct !== null && series.deltaPct !== 0 ? <span aria-hidden="true">{series.deltaPct > 0 ? '↑ ' : '↓ '}</span> : null}{delta}
          </p>
        ) : null}
      </div>

      <ActivityBars
        values={series.weeks.map((w) => w.value)}
        labels={columnLabels(series.weeks, range)}
        ticks={ticks}
        tickLabel={(t) => (t ? formatMetric(t, metric) : '0')}
        selected={selected}
        onSelect={setPicked}
        label={`${CHART_METRIC_LABELS[metric]} par semaine sur ${CHART_RANGE_LABELS[range]}, ${sportName}`}
        valueText={(i) => weekLine(series.weeks[i]!, group, metric, today)}
      />

      <p className={s.week} aria-live="polite">{weekLine(series.weeks[selected]!, group, metric, today)}</p>
      {series.total === 0 ? <p className={s.hint}>Aucune séance {group === 'all' ? '' : `de ${CHART_GROUP_LABELS[group].toLowerCase()} `}faite sur cette période. Essaie « 1 an » ou un autre sport.</p> : null}

      <Disclosure summary="Voir le tableau">
        <DataTable caption={`${CHART_METRIC_LABELS[metric]} par semaine sur ${n} semaines, ${sportName}`} head={['Semaine du', 'Séances', CHART_METRIC_LABELS[metric], ...(metric === 'duration' ? [] : ['Durée'])]}
          rows={[...series.weeks].reverse().map((w) => ({ key: w.monday, cells: [dayMonth(w.monday), String(w.sessions), w.value ? formatMetric(w.value, metric) : '—', ...(metric === 'duration' ? [] : [w.seconds ? formatMetric(w.seconds, 'duration') : '—'])] }))} />
      </Disclosure>
    </div>
  );
}

/**
 * Aujourd’hui de l’élève (9 déc. 2026, retour de Jérôme : « un graphique de progression, puis un aperçu de la séance ») :
 * le volume des 3 derniers mois en petit, le sport principal, la tendance en une ligne ; le détail est dans Progression.
 */
export function ActivityMini({ acts, today, href }: { acts: DoneActivity[]; today: string; href: string }) {
  const groups = useMemo(() => chartGroups(acts), [acts]);
  const group = useMemo(() => mainGroup(acts, groups, today), [acts, groups, today]);
  const metric = defaultMetric(group, acts);
  const range: ChartRange = '3m';
  const series = useMemo(() => activitySeries(acts, group, metric, range, today), [acts, group, metric, today]);
  const [picked, setPicked] = useState<number | null>(null);
  if (!acts.length || !series.weeks.length) return null;
  const selected = picked ?? series.weeks.length - 1;
  const ticks = axisTicks(Math.max(0, ...series.weeks.map((w) => w.value)), metric);
  const delta = deltaSentence(series, range);
  const sportName = group === 'all' ? 'toutes activités' : CHART_GROUP_LABELS[group].toLowerCase();
  return (
    <section className={s.mini} aria-labelledby="mini-title">
      <div className={s.miniHead}>
        <h2 id="mini-title" className={s.miniTitle}><Link href={href}>Ta progression<span aria-hidden="true"> ›</span></Link></h2>
        <p className={s.sub}>{formatMetric(series.total, metric)} · {plural(series.sessions, 'séance')} · 3 mois</p>
      </div>
      {delta && series.deltaPct !== null ? <p className={s.delta} data-dir={series.deltaPct === null || series.deltaPct === 0 ? 'flat' : series.deltaPct > 0 ? 'up' : 'down'}>{delta}</p> : null}
      <ActivityBars
        values={series.weeks.map((w) => w.value)}
        labels={columnLabels(series.weeks, range)}
        ticks={ticks}
        tickLabel={(t) => (t ? formatMetric(t, metric) : '0')}
        selected={selected}
        onSelect={setPicked}
        label={`${CHART_METRIC_LABELS[metric]} par semaine sur 3 mois, ${sportName}`}
        height={88}
        valueText={(i) => weekLine(series.weeks[i]!, group, metric, today)}
      />
    </section>
  );
}
