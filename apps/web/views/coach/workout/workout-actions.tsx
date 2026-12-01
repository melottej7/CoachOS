'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LIBRARY_CATEGORIES, LIBRARY_CATEGORY_LABELS, TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, type LibraryCategory, type TemplateLevel } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { useIntent } from '@/components/use-intent';
import { Button, Cluster, LinkButton, MenuItem, Popover, Stack, Text } from '@/design';
import { ErrorSummary } from '@/views/error-summary';

/** Publication explicite d’une révision précise (X22). Désactivé pendant l’envoi (double clic). */
export function PublishButton({ wid, aid, sid, revision, label }: { wid: string; aid: string; sid: string; revision: number; label: string }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ items: { id: string; revision: number }[] }>();
  async function publish() {
    const done = await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: [{ id: sid, revision }] });
    if (done) { router.replace(`/coach/${wid}/athletes/${aid}/workouts/${sid}?notice=published`); router.refresh(); }
  }
  return (
    <Stack gap={3}>
      <ErrorSummary error={error} onRetry={() => void publish()} retryLabel="Réessayer la publication" />
      {error?.kind === 'error' && error.code === 'CONFLICT_OR_QUOTA' ? <Cluster><Button variant="ghost" onClick={() => router.refresh()}>Recharger la séance</Button></Cluster> : null}
      <Cluster><Button variant="primary" icon="send" loading={pending} onClick={() => void publish()}>{label}</Button></Cluster>
    </Stack>
  );
}

/**
 * Ajouter la séance à la bibliothèque du coach (D-035), dans une catégorie. D-214 : avec son niveau, celui de l’élève
 * proposé d’office ; en musculation, la catégorie va de soi (Renforcement) et un toucher suffit.
 */
export function SaveToLibrary({ wid, aid, sid, level = null, strength = false }: { wid: string; aid: string; sid: string; level?: TemplateLevel | null; strength?: boolean }) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [lvl, setLvl] = useState<TemplateLevel | null>(level);
  if (state === 'done') return <LinkButton href={`/coach/${wid}/library`} icon="check" size="sm">Dans mes séances types</LinkButton>;
  async function save(category: LibraryCategory) {
    setState('sending');
    const r = await mutate('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${sid}/template`, { category, level: lvl }, newKey());
    setState(r.ok ? 'done' : 'error');
  }
  return (
    <>
      <Popover label="Ajouter à mes séances types" text="Ajouter à mes séances types" icon="library" align="start">
        {(close) => (
          <>
            <Text size="sm" muted>Niveau</Text>
            {([null, ...TEMPLATE_LEVELS] as (TemplateLevel | null)[]).map((l) => (
              <MenuItem key={l ?? 'all'} icon={lvl === l ? 'check' : undefined} pressed={lvl === l} onClick={() => setLvl(l)}>{l ? TEMPLATE_LEVEL_LABELS[l] : 'Tous niveaux'}</MenuItem>
            ))}
            {strength ? (
              <MenuItem icon="plus" disabled={state === 'sending'} onClick={() => { close(); void save('strength'); }}>Ajouter{lvl ? ` (${TEMPLATE_LEVEL_LABELS[lvl].toLowerCase()})` : ''}</MenuItem>
            ) : (
              <>
                <Text size="sm" muted>Puis la catégorie</Text>
                {LIBRARY_CATEGORIES.map((c) => <MenuItem key={c} disabled={state === 'sending'} onClick={() => { close(); void save(c); }}>{LIBRARY_CATEGORY_LABELS[c]}</MenuItem>)}
              </>
            )}
          </>
        )}
      </Popover>
      {state === 'error' ? <Text size="sm" tone="danger" role="alert">Ajout impossible. Réessaie.</Text> : null}
    </>
  );
}
