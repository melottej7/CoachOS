import { formatDistance, formatPace, type CompareRow, type PlanComparison } from '@coachos/domain';
import { Badge } from '@/design';
import s from './review.module.css';

/**
 * Face au prévu (Jérôme, 8 déc. 2026) : le réalisé d’abord, le prévu en repère. Écart signalé au-delà de 10 %
 * (durée, distance, allure moyenne) ; l’allure moyenne face à la cible quand un seul effort domine la séance.
 */
const LABEL: Record<CompareRow['key'], string> = { duration: 'Durée', distance: 'Distance', pace: 'Allure moyenne' };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const min = (sec: number) => `${Math.round(sec / 60)} min`;

function show(r: CompareRow, v: number, planned = false): string {
  // Le prévu est une estimation : arrondi à 100 m.
  return r.key === 'duration' ? min(v) : r.key === 'distance' ? (formatDistance(Math.round(v / (planned ? 100 : 10)) * (planned ? 100 : 10)) ?? '') : formatPace(v);
}
function gap(r: CompareRow): string {
  const sign = r.delta > 0 ? '+' : '−';
  const a = Math.abs(r.delta);
  if (r.key === 'duration') return `${sign}${Math.round(a / 60)} min`;
  if (r.key === 'distance') return `${sign}${formatDistance(Math.round(a / 10) * 10) ?? ''}`;
  // Allure : moins de secondes par kilomètre = plus rapide.
  return a < 1 ? 'identique' : `${a} s/km ${r.delta < 0 ? 'plus vite' : 'plus lent'}`;
}

export function PlanCompare({ c }: { c: PlanComparison }) {
  const t = c.target;
  return (
    <section aria-labelledby="vs-plan" className={s.vsPlan}>
      <h3 id="vs-plan" className={s.vsPlanTitle}>Face au prévu</h3>
      <ul>
        {c.rows.map((r) => (
          <li key={r.key}>
            <span className={s.vsLabel}>{LABEL[r.key]}</span>
            <span className={s.vsValues}><strong>{show(r, r.done)}</strong> <span className={s.vsPlanned}>prévu {r.key === 'duration' ? '' : '~'}{show(r, r.planned, true)}</span></span>
            <Badge tone={r.tone === 'ok' ? 'neutral' : 'warning'}>{Math.abs(r.pct) < 0.005 ? 'comme prévu' : gap(r)}</Badge>
          </li>
        ))}
        {t ? (
          <li>
            <span className={s.vsLabel}>Cible{t.zone ? ` Z${t.zone}` : ''}</span>
            <span className={s.vsValues}><strong>{mmss(t.fast)} à {mmss(t.slow)} /km</strong> <span className={s.vsPlanned}>{t.share < 1 ? `${Math.round(t.share * 100)} % du temps` : 'toute la séance'}</span></span>
            <Badge tone={t.verdict === 'in' ? 'success' : 'warning'}>{t.verdict === 'in' ? 'dans la cible' : `${t.by} s/km ${t.verdict === 'faster' ? 'trop vite' : 'trop lent'}`}</Badge>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
