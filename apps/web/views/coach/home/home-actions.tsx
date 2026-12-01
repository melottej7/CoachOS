'use client';

import { useState } from 'react';
import { Button, Card, Cluster, Heading, LinkButton, Stack, Text } from '@/design';
import { JoinLinkCard, type JoinLinkData } from '@/views/coach/roster/join-link';
import { AppointmentForm } from './appointment-form';
import { AskPanel } from './ask-panel';
import { TaskForm } from './task-form';

type Panel = 'athlete' | 'task' | 'appointment' | 'ask';

/**
 * Les gestes de l’Accueil sur une ligne : « Ajouter un élève », « + Tâche », « + Rendez-vous », « Demander à CoachOS ».
 * Un seul panneau ouvert à la fois, sous les boutons, sans quitter l’Accueil (D-218 : l’IA ne s’ouvre qu’à la demande).
 */
export function HomeActions({ wid, athletes, teams, today, timeZone, athleteId, labels = { task: 'Tâche', appointment: 'Rendez-vous' }, join, ask = false, work = true }: {
  wid: string; athletes: { id: string; name: string; timeZone: string }[]; teams: { id: string; name: string }[]; today: string; timeZone: string;
  /** Fiche d’un élève : la tâche et le rendez-vous sont pour lui. */
  athleteId?: string; labels?: { task: string; appointment: string };
  /** Propriétaire, sur l’Accueil : « Ajouter un élève » ouvre son lien d’invitation (D-217), prêt à copier. */
  join?: { link: JoinLinkData | null; coachFirstName: string; pushDevices: number } | null;
  /** « Demander à CoachOS », replié jusqu’à ce que le coach le demande. */
  ask?: boolean;
  /** Mode simple : ni tâche ni rendez-vous. */
  work?: boolean;
}) {
  const [open, setOpen] = useState<Panel | null>(null);
  const toggle = (k: Panel) => setOpen((v) => (v === k ? null : k));
  const close = () => setOpen(null);
  if (!join && !ask && !work) return null;
  return (
    <Stack gap={4}>
      <Cluster gap={2} data-tour="planning-add">
        {join ? <Button variant="primary" icon="users" aria-expanded={open === 'athlete'} onClick={() => toggle('athlete')}>Ajouter un élève</Button> : null}
        {work ? <Button icon="plus" aria-expanded={open === 'task'} onClick={() => toggle('task')}>{labels.task}</Button> : null}
        {work ? <Button icon="calendar" aria-expanded={open === 'appointment'} onClick={() => toggle('appointment')} disabled={!athletes.length}>{labels.appointment}</Button> : null}
        {ask ? <Button icon="bolt" variant="ghost" aria-expanded={open === 'ask'} onClick={() => toggle('ask')}>Demander à CoachOS</Button> : null}
      </Cluster>
      {open === 'athlete' && join ? (
        <JoinLinkCard wid={wid} link={join.link} coachFirstName={join.coachFirstName} pushDevices={join.pushDevices} footer={
          <Stack gap={2}>
            <Text size="sm" muted>Tu préfères préparer sa fiche avant son arrivée (groupe, séances) ?</Text>
            <Cluster gap={2}>
              <LinkButton href={`/coach/${wid}/athletes/new`} size="sm" icon="plus">Remplir sa fiche moi-même</LinkButton>
              <LinkButton href={`/coach/${wid}/athletes/import`} size="sm" variant="ghost">Ajouter plusieurs élèves</LinkButton>
            </Cluster>
          </Stack>
        } />
      ) : null}
      {open === 'ask' ? <AskPanel wid={wid} autoFocus onClose={close} /> : null}
      {open === 'task' || open === 'appointment' ? (
        <Card pad={5}>
          <Stack gap={4}>
            <Heading level={2} size={4}>{open === 'task' ? 'Nouvelle tâche' : 'Nouveau rendez-vous'}</Heading>
            {open === 'task'
              ? <TaskForm wid={wid} athletes={athletes} teams={teams} athleteId={athleteId} today={today} onDone={close} onCancel={close} />
              : <AppointmentForm wid={wid} athletes={athletes} athleteId={athleteId} timeZone={timeZone} today={today} onDone={close} onCancel={close} />}
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
