import { formatDistance, formatDuration2, formatPace, lapBlocks, type ActivityLap, type Sport } from '@coachos/domain';
import s from './review.module.css';

/**
 * Décision 2026-12-10-blocs-de-seance · Les blocs de la séance, tirés des tours de la montre ou de Strava par un calcul
 * simple, sans IA : d’abord les blocs rapides et leur allure moyenne, puis tous les tours, repliés.
 */
const speedOf = (r: { paceSecPerKm: number | null; speedKmh: number | null }) =>
  r.paceSecPerKm ? formatPace(r.paceSecPerKm) : r.speedKmh ? `${String(r.speedKmh).replace('.', ',')} km/h` : '—';

export function LapBlocksView({ laps, sport, source }: { laps: ActivityLap[]; sport: Sport | null; source: string }) {
  const b = lapBlocks(laps, sport);
  return (
    <section aria-labelledby="blocs" className={s.blocs} data-testid="lap-blocks">
      <h3 id="blocs" className={s.vsPlanTitle}>Blocs</h3>
      <p className={s.blocsLead}>
        {b.fast
          ? <><strong>{b.fast.count} bloc{b.fast.count > 1 ? 's' : ''} rapide{b.fast.count > 1 ? 's' : ''}</strong> · {speedOf(b.fast)} en moyenne · {formatDistance(b.fast.distanceM)} en {formatDuration2(b.fast.seconds)}</>
          : <>{b.rows.length} tours, sans bloc nettement plus rapide</>}
      </p>
      <details className={s.blocsMore}>
        <summary>Voir les {b.rows.length} tours <span className={s.vsPlanned}>· {source}</span></summary>
        <ol className={s.blocsList}>
          {b.rows.map((r) => (
            <li key={r.n} className={r.fast ? s.blocFast : undefined}>
              <span className={s.blocN}>{r.n}</span>
              <span>{formatDuration2(r.seconds)}</span>
              <span>{r.distanceM ? formatDistance(r.distanceM) : '—'}</span>
              <span className={s.blocPace}>{speedOf(r)}{r.fast ? <span className="ds-visually-hidden"> (bloc rapide)</span> : null}</span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
