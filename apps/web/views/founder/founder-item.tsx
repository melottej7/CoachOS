'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Cluster, Text } from '@/design';
import { cx } from '@/design/cx';
import { mutate, newKey } from '@/components/api-client';
import s from './founder.module.css';

export interface FounderItemData {
  id: string; kind: 'idea' | 'problem'; status: 'new' | 'read' | 'done'; role: 'coach' | 'athlete'; message: string; page: string;
  device: 'phone' | 'tablet' | 'desktop' | null; createdAt: string; workspace: string; author: string;
}

const DEVICE = { phone: 'téléphone', tablet: 'tablette', desktop: 'ordinateur' } as const;
const shown = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…');
const when = (iso: string) => new Intl.DateTimeFormat('fr-BE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Brussels' }).format(new Date(iso));

/** D-211 · Un message reçu : qui, d’où, le texte ; « Lu », « Traité » ou « À relire » d’un toucher. */
export function FounderItem({ item }: { item: FounderItemData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = async (status: FounderItemData['status']) => {
    setBusy(true);
    setError(null);
    const r = await mutate('POST', `/api/v1/product-feedback/${item.id}/status`, { status }, newKey());
    setBusy(false);
    if (r.ok) router.refresh();
    else setError(r.kind === 'network' ? 'Pas de connexion. Réessaie.' : r.message);
  };
  return (
    <article data-id={item.id} className={cx(s.item, item.status === 'done' && s.done)} aria-label={`${item.kind === 'idea' ? 'Idée' : 'Souci'} de ${item.author}`}>
      <Cluster gap={2} align="center">
        <Badge tone={item.kind === 'problem' ? 'warning' : 'coach'}>{item.kind === 'problem' ? 'Souci' : 'Idée'}</Badge>
        {item.status === 'new' ? <Badge tone="info" dot>À lire</Badge> : item.status === 'done' ? <Badge tone="success">Traité</Badge> : null}
        <span className={s.meta}>{when(item.createdAt)}</span>
      </Cluster>
      <p className={s.message}>{item.message}</p>
      <Text size="sm" muted>
        {item.author}, {item.role === 'coach' ? 'coach' : 'élève'} · {item.workspace}{item.device ? ` · ${DEVICE[item.device]}` : ''} · <code className={s.page}>{shown(item.page)}</code>
      </Text>
      <Cluster gap={2}>
        {item.status !== 'read' ? <Button size="sm" variant="ghost" icon="check" disabled={busy} onClick={() => void set('read')}>Lu</Button> : null}
        {item.status !== 'done' ? <Button size="sm" variant="secondary" icon="check" disabled={busy} onClick={() => void set('done')}>Traité</Button> : null}
        {item.status !== 'new' ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void set('new')}>À relire</Button> : null}
      </Cluster>
      {error ? <Text size="sm" tone="danger" role="alert">{error}</Text> : null}
    </article>
  );
}
