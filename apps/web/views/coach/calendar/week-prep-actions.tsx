'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { mutate, newKey } from '@/components/api-client';
import { Button, Cluster, Text } from '@/design';
import s from './calendar.module.css';

/**
 * Décision 2026-12-08-preparer-la-semaine · Les deux gestes en lot de « Préparer la semaine » : reprendre la semaine
 * d’avant en brouillons (rien n’est publié), puis publier ce qui est prêt. Chaque geste est explicite.
 */
const pl = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function run<T>(path: string, body: unknown, done: (d: T) => string) {
    setBusy(true); setMsg(null);
    const r = await mutate<T>('POST', path, body, newKey());
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.kind === 'error' ? r.message : 'Connexion perdue : réessaie.' }); return; }
    setMsg({ ok: true, text: done(r.data) });
    router.refresh();
  }
  return { busy, msg, run };
}

export function CopyWeeks({ wid, to, athleteIds }: { wid: string; to: string; athleteIds: string[] }) {
  const { busy, msg, run } = useAction();
  if (!athleteIds.length && !msg) return null;
  return (
    <Cluster gap={3}>
      {athleteIds.length ? (
        <Button icon="copy" disabled={busy} onClick={() => run<{ created: number; athletes: number }>(`/api/v1/workspaces/${wid}/week-prep/copy`, { to, athleteIds },
          (d) => `${pl(d.created, 'séance reprise', 'séances reprises')} en brouillon pour ${pl(d.athletes, 'élève', 'élèves')}. Relis, puis publie.`)}>
          {busy ? 'Reprise…' : `Reprendre la semaine d’avant pour ${pl(athleteIds.length, 'élève', 'élèves')}`}
        </Button>
      ) : null}
      {msg ? <Text size="sm" role={msg.ok ? 'status' : 'alert'}>{msg.text}</Text> : null}
    </Cluster>
  );
}

export function PublishWeeks({ wid, items }: { wid: string; items: { athleteId: string; changes: { id: string; revision: number }[] }[] }) {
  const { busy, msg, run } = useAction();
  if (!items.length && !msg) return null;
  const sessions = items.reduce((n, i) => n + i.changes.length, 0);
  return (
    <div className={s.prepBar} role="region" aria-label="Publier les semaines prêtes">
      <Cluster between gap={3}>
        {msg ? <Text size="sm" role={msg.ok ? 'status' : 'alert'}>{msg.text}</Text>
          : <Text size="sm">{pl(sessions, 'séance', 'séances')} en brouillon, invisibles pour les élèves tant que tu ne publies pas.</Text>}
        {items.length ? (
          <Button variant="primary" icon="send" disabled={busy} onClick={() => run<{ published: number; athletes: number }>(`/api/v1/workspaces/${wid}/week-prep/publish`, { items },
            (d) => `${pl(d.published, 'séance publiée', 'séances publiées')} pour ${pl(d.athletes, 'élève', 'élèves')} : chacun est prévenu une fois.`)}>
            {busy ? 'Publication…' : items.length > 1 ? `Publier les ${items.length} semaines` : 'Publier la semaine'}
          </Button>
        ) : null}
      </Cluster>
    </div>
  );
}
