'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar, Banner, Card, Heading, LinkButton, MenuItem, Popover, Stack } from '@/design';
import type { ReactNode } from 'react';
import { AppointmentForm } from '@/views/coach/home/appointment-form';
import { TaskForm } from '@/views/coach/home/task-form';
import { ARCHIVE_FAILED, useArchive } from './archive-athlete';
import s from './fiche.module.css';

/**
 * En-tête du dossier (décision 2026-12-30-dossier-et-eleves) : qui, où il en est, trois gestes de tous les jours et « ⋯ »
 * pour le reste (tâche, appel, retirer, supprimer). Le formulaire choisi s’ouvre sous l’en-tête, sans changer de page.
 * Retirer et supprimer : propriétaire seulement (décision 2026-12-30-supprimer-un-eleve) ; supprimer demande le prénom.
 */
export function DossierHead({ wid, athlete, first, today, owner, eraseHref, children }: {
  wid: string; athlete: { id: string; name: string; timeZone: string }; first: string; today: string; owner: boolean; eraseHref: string;
  /** Sous le nom : étiquettes et chiffres clés. */
  children: ReactNode;
}) {
  const router = useRouter();
  const { archive, busy, failed } = useArchive(wid, athlete.id);
  const [open, setOpen] = useState<'task' | 'appointment' | null>(null);
  const close = () => setOpen(null);
  const base = `/coach/${wid}`;
  return (
    <Stack gap={4}>
      <div className={s.head}>
        <Avatar name={athlete.name} size={56} />
        <div className={s.headText}>
          <Heading level={1} size={1}>{athlete.name}</Heading>
          {children}
        </div>
        <div className={s.headMenu}>
          <Popover iconOnly icon="more" label={`Plus d’options pour ${first}`}>
            {(shut) => (
              <>
                <MenuItem icon="check" onClick={() => { shut(); setOpen('task'); }}>Nouvelle tâche</MenuItem>
                <MenuItem icon="calendar" onClick={() => { shut(); setOpen('appointment'); }}>Planifier un appel</MenuItem>
                {owner ? <MenuItem icon="minus" disabled={busy} onClick={() => { shut(); void archive(); }}>Retirer de ma liste</MenuItem> : null}
                {owner ? <MenuItem icon="trash" tone="danger" onClick={() => { shut(); router.push(eraseHref); }}><span className={s.oneLine}>Supprimer définitivement…</span></MenuItem> : null}
              </>
            )}
          </Popover>
        </div>
        {/* D-247 : un seul point d’entrée pour créer le programme. Au téléphone, trois mots courts ; le nom complet reste lu. */}
        <div className={s.headActions}>
          <LinkButton href={`${base}/athletes/${athlete.id}/creer-programme`} variant="primary" icon="plus"><span className="ds-hide-narrow">Créer son programme</span><span className="ds-only-narrow" aria-hidden="true">Programme</span></LinkButton>
          <LinkButton href={`${base}/calendar?athlete=${athlete.id}`} icon="calendar"><span className="ds-hide-narrow">Préparer ses séances</span><span className="ds-only-narrow" aria-hidden="true">Séances</span></LinkButton>
          <LinkButton href={`${base}/messages/${athlete.id}`} icon="chat"><span className="ds-hide-narrow">Écrire à {first}</span><span className="ds-only-narrow" aria-hidden="true">Écrire</span></LinkButton>
        </div>
      </div>
      {failed ? <Banner tone="danger">{ARCHIVE_FAILED}</Banner> : null}
      {open ? (
        <Card pad={5}>
          <Stack gap={4}>
            <Heading level={2} size={4}>{open === 'task' ? 'Nouvelle tâche' : 'Nouveau rendez-vous'}</Heading>
            {open === 'task'
              ? <TaskForm wid={wid} athletes={[athlete]} teams={[]} athleteId={athlete.id} today={today} onDone={close} onCancel={close} />
              : <AppointmentForm wid={wid} athletes={[athlete]} athleteId={athlete.id} timeZone={athlete.timeZone} today={today} onDone={close} onCancel={close} />}
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
