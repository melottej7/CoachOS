import { describeTotals, sessionView, structureTotals, type LibraryWorkout, type Zone } from '@coachos/domain';
import { SessionStrip, ZoneChip } from '@/design';
import s from './library.module.css';

/** Une séance d’un coup d’œil : durée et distance, zone clé écrite, bande des zones ; en salle, les premiers exercices. Le détail est dans l’aperçu. */
export function CardVisual({ workout }: { workout: LibraryWorkout }) {
  const blocks = workout.intervals;
  if (!blocks.length) {
    return (
      <>
        <span className={s.total}>{workout.durationSeconds ? `${Math.round(workout.durationSeconds / 60)} min` : 'Durée libre'}</span>
        {workout.instructions ? <p className={s.blocksText}>{workout.instructions.slice(0, 90)}{workout.instructions.length > 90 ? '…' : ''}</p> : null}
      </>
    );
  }
  const view = sessionView(blocks, workout.sport);
  const zones = view.kind === 'endurance' && view.segments.some((x) => x.zone > 0);
  const names = view.rows.map((r) => r.title);
  return (
    <>
      <span className={s.total}>{view.keyZone ? <ZoneChip zone={view.keyZone as Zone} size="sm" /> : null}{describeTotals(structureTotals(blocks, { sport: workout.sport }))}</span>
      {zones ? <SessionStrip view={view} height={12} />
        : <p className={s.blocksText}>{names.slice(0, 3).join(' · ')}{names.length > 3 ? ` ·\u00a0+${names.length - 3}` : ''}</p>}
    </>
  );
}
