import { formatActive, GESTURE_LABELS, METHOD_LABELS } from '@coachos/domain';
import { Card, Heading, Stack, Text } from '@/design';
import type { FounderTimeRef, FounderTimeRow } from '@/server/commands/coach-time';
import s from './founder.module.css';

/** D-264 · Temps des coachs sur 30 jours, tous réunis, sans nom ni espace : de quoi montrer le temps gagné aux coachs testeurs. */
export function FounderTime({ rows, refs }: { rows: FounderTimeRow[]; refs: FounderTimeRef[] }) {
  return (
    <Card pad={4} as="section" aria-labelledby="f-time">
      <Stack gap={3}>
        <Stack gap={1}>
          <Heading level={2} size={3} id="f-time">Temps des coachs</Heading>
          <Text size="sm" muted>30 derniers jours, tous les coachs réunis : temps actif habituel (médiane) par geste et par façon. Sans nom ni espace.</Text>
        </Stack>
        {rows.length ? (
          <div className={s.scroll}>
            <table className={s.time}>
              <thead><tr><th scope="col">Geste</th><th scope="col">Façon</th><th scope="col">Coachs</th><th scope="col">Mesures</th><th scope="col">D’habitude</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.gesture}-${r.method}`}>
                    <th scope="row">{GESTURE_LABELS[r.gesture]}</th><td>{METHOD_LABELS[r.method]}</td><td>{r.coaches}</td><td>{r.samples}</td><td>{formatActive(r.medianSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Text size="sm" muted>Aucune mesure pour l’instant : elles arrivent quand un coach écrit une séance, traite un retour ou crée un programme.</Text>}
        {refs.length ? (
          <Text size="sm">Sans CoachOS, d’après les coachs : {refs.map((r) => `${GESTURE_LABELS[r.gesture].toLowerCase()} ${r.medianMinutes} min (${r.coaches} coach${r.coaches > 1 ? 's' : ''})`).join(' · ')}.</Text>
        ) : null}
      </Stack>
    </Card>
  );
}
