'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatShortDate, formatWeekday } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, Cluster, Eyebrow, Stack, Text } from '@/design';
import s from './home.module.css';

/**
 * Décision 2026-12-08-ajustements-et-regles · Les ajustements selon les règles du coach, dans « À décider » : une ligne
 * (« me le signaler ») ou l’ajustement calculé à appliquer d’un geste (« me le préparer »). Rien ne bouge sans lui.
 */
export interface AdjustmentItem {
  athleteId: string; name: string; key: string; level: 'suggest' | 'prepare'; text: string;
  changes: { id: string; revision: number; localDate: string; title: string; beforeSeconds: number; afterSeconds: number | null }[];
}

const min = (sec: number) => `${Math.round(sec / 60)} min`;
const day = (d: string) => `${formatWeekday(d).slice(0, 3).toLowerCase()}. ${formatShortDate(d).replace(/\.$/, '')}`;

function Line({ wid, item, onDone }: { wid: string; item: AdjustmentItem; onDone: (text: string) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string } | null>(null);
  const first = item.name.split(' ')[0] ?? item.name;
  async function run(path: string, body: unknown, done: (d: { updated?: number; republished?: number }) => string) {
    setBusy(true); setMsg(null);
    const r = await mutate<{ updated?: number; republished?: number }>('POST', `/api/v1/workspaces/${wid}/adjustments/${path}`, body, newKey());
    setBusy(false);
    if (!r.ok) { setMsg({ text: r.kind === 'error' ? r.message : 'Connexion perdue : réessaie.' }); return; }
    // La confirmation est gardée par la liste : l’actualisation retire la ligne traitée.
    onDone(done(r.data));
    router.refresh();
  }
  return (
    <li className={s.adjust}>
      <Stack gap={2}>
        <Text><Link href={`/coach/${wid}/athletes/${item.athleteId}`}><strong>{first}</strong></Link> · {item.text}.</Text>
        {item.changes.length ? (
          <ul className={s.adjustChanges} aria-label={`Ajustement proposé pour ${first}`}>
            {item.changes.map((c) => <li key={c.id}>{day(c.localDate)} · {c.title} : {min(c.beforeSeconds)} → {c.afterSeconds === null ? 'retirée' : min(c.afterSeconds)}</li>)}
          </ul>
        ) : null}
        {msg ? <Text size="sm" role="alert">{msg.text}</Text> : (
          <Cluster gap={2}>
            {item.level === 'prepare' ? (
              <Button size="sm" variant="primary" disabled={busy} onClick={() => run('apply', { athleteId: item.athleteId, key: item.key, seen: item.changes.map((c) => ({ id: c.id, revision: c.revision })) },
                (d) => `Ajusté : ${d.updated} séance${(d.updated ?? 0) > 1 ? 's' : ''}${d.republished ? `, ${first} est prévenu` : ''}. Annulable 7 jours depuis son dossier.`)}>Appliquer</Button>
            ) : <Link className={s.adjustLink} href={`/coach/${wid}/athletes/${item.athleteId}#sa-semaine`}>Ouvrir sa semaine</Link>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => run('dismiss', { athleteId: item.athleteId, key: item.key }, () => 'Ignoré : ce signal ne reviendra pas.')}>Ignorer</Button>
          </Cluster>
        )}
      </Stack>
    </li>
  );
}

export function Adjustments({ wid, items }: { wid: string; items: AdjustmentItem[] }) {
  // Lignes traitées : leur confirmation reste affichée après l’actualisation, qui les retire de `items`.
  const [done, setDone] = useState<{ key: string; text: string }[]>([]);
  const open = items.filter((i) => !done.some((d) => d.key === i.key));
  if (!open.length && !done.length) return null;
  return (
    <section aria-labelledby="adjust-title">
      <Stack gap={2}>
        <Cluster gap={2}><Eyebrow as="h3" id="adjust-title">Ajustements selon tes règles</Eyebrow>{open.length ? <Badge tone="warning">{open.length}</Badge> : null}</Cluster>
        <ul className={s.adjustList}>
          {open.map((i) => <Line key={i.key} wid={wid} item={i} onDone={(text) => setDone((d) => [...d, { key: i.key, text }])} />)}
          {done.map((d) => <li key={d.key} className={s.adjust}><Text size="sm" role="status">{d.text}</Text></li>)}
        </ul>
      </Stack>
    </section>
  );
}
