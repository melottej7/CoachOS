'use client';

import { CHECKIN_INFO, CHECKIN_ITEMS, checkinScore, checkinTrend, formatShortDate, type Checkin } from '@coachos/domain';
import { Badge, Button, Cluster, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import { useAction } from '@/views/coach/use-action';
import s from './checkin-panel.module.css';

/**
 * « Point de la semaine » dans le dossier (décision 2026-12-08-point-de-la-semaine) : le coach l’active pour cet élève ;
 * les derniers points se lisent en colonnes, du plus ancien au plus récent, avec la lecture « en baisse » écrite en mots.
 * Quatre réponses fermées de 1 à 5 (5 le mieux) : ni santé, ni texte libre.
 */
export function CheckinPanel({ wid, aid, first, enabled, list }: { wid: string; aid: string; first: string; enabled: boolean; list: Checkin[] }) {
  const { act, pending, error } = useAction();
  const trend = checkinTrend(list);
  const weeks = list.slice(0, 6).reverse();
  const toggle = (on: boolean) => void act('PUT', `/api/v1/workspaces/${wid}/athletes/${aid}/checkin`, { enabled: on });
  return (
    <Stack gap={3}>
      {!enabled ? (
        <Text size="sm" muted>Chaque fin de semaine, {first} répond à quatre questions en vingt secondes : énergie, envie, programme tenable, temps disponible. Aucune question de santé. Tu es prévenu si ça baisse.</Text>
      ) : null}
      {list.length ? (
        <>
          <Cluster gap={2} align="center">
            {trend.drop ? <Badge tone="warning">En baisse</Badge> : null}
            <Text size="sm" data-testid="checkin-trend">{trend.text}</Text>
          </Cluster>
          <div className={s.wrap}>
            <table className={s.table}>
              <caption className="ds-visually-hidden">Points de la semaine de {first}, de 1 à 5, 5 étant le mieux</caption>
              <thead>
                <tr>
                  <th scope="col"><span className="ds-visually-hidden">Question</span></th>
                  {weeks.map((c) => <th key={c.weekStart} scope="col">{formatShortDate(c.weekStart).replace(/\.$/, '')}</th>)}
                </tr>
              </thead>
              <tbody>
                {CHECKIN_ITEMS.map((k) => (
                  <tr key={k}>
                    <th scope="row">{CHECKIN_INFO[k].label}</th>
                    {weeks.map((c) => <td key={c.weekStart}><span className={cx(s.value, c[k] <= 2 && s.low)}>{c[k]}</span></td>)}
                  </tr>
                ))}
                <tr className={s.mean}>
                  <th scope="row">Moyenne</th>
                  {weeks.map((c) => <td key={c.weekStart}>{String(checkinScore(c)).replace('.', ',')}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : enabled ? <Text size="sm" muted>Activé. {first} le verra sur « Aujourd’hui » dès vendredi ; son premier point arrivera ici.</Text> : null}
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
      <div>
        {enabled
          ? <Button size="sm" variant="ghost" loading={pending} onClick={() => toggle(false)}>Ne plus demander le point</Button>
          : <Button size="sm" variant="primary" loading={pending} onClick={() => toggle(true)}>Activer le point de la semaine</Button>}
      </div>
    </Stack>
  );
}
