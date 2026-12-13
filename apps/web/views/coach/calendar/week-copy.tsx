'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, formatWeekRange } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Banner, Button, Cluster, Text } from '@/design';

/**
 * Décision 2026-12-08-audit-interface · Les deux gestes les plus fréquents d’une semaine, en haut du calendrier (sur
 * téléphone, avant la grille) : refaire la semaine passée, copier cette semaine sur la suivante. Un brouillon par séance,
 * rien de publié ; les séances déjà prévues restent. Chaque bouton n’apparaît que s’il a des séances à copier.
 */
export function WeekCopy({ wid, aid, first, monday, previousCount, currentCount, weekHref }: {
  wid: string; aid: string; first: string; monday: string; previousCount: number; currentCount: number; weekHref: string;
}) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ created: unknown[] }>();
  const [busy, setBusy] = useState<'past' | 'next' | null>(null);
  const [done, setDone] = useState<{ n: number; next: boolean } | null>(null);
  if (!previousCount && !currentCount) return null;
  const plural = (n: number) => `${n} brouillon${n > 1 ? 's' : ''}`;

  async function copy(kind: 'past' | 'next') {
    setBusy(kind);
    setDone(null);
    const body = kind === 'past' ? { from: addDays(monday, -7), to: monday } : { from: monday, to: addDays(monday, 7) };
    const r = await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/week-copy`, body);
    setBusy(null);
    if (r) { setDone({ n: r.created.length, next: kind === 'next' }); router.refresh(); }
  }

  return (
    <>
      <Cluster gap={2} data-testid="week-copy" data-tour="week-copy">
        {previousCount ? (
          <Button size="sm" icon="repeat" loading={busy === 'past'} disabled={pending} onClick={() => void copy('past')}>Refaire la semaine passée</Button>
        ) : null}
        {currentCount ? (
          <Button size="sm" icon="copy" loading={busy === 'next'} disabled={pending} onClick={() => void copy('next')}>Copier vers le {formatWeekRange(addDays(monday, 7))}</Button>
        ) : null}
      </Cluster>
      {done ? (
        // Audit UX du 13 décembre : où sont les brouillons, et un lien pour les vérifier ; la page d’arrivée repart sans ce message.
        <Banner tone="success" title={`${plural(done.n)} ajouté${done.n > 1 ? 's' : ''} · ${done.next ? `semaine du ${formatWeekRange(addDays(monday, 7))}` : 'cette semaine'}`}
          action={done.next ? <Link href={weekHref}>Vérifier</Link> : undefined}>
          Rien n’est encore visible pour {first} : publie quand c’est bon.
        </Banner>
      ) : null}
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? (error.fields[0]?.rule ?? error.message) : 'Connexion perdue. Réessaie.'}</Text> : null}
    </>
  );
}
