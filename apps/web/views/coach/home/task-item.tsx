'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, type AutoRule } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Button, Cluster, MenuItem, Popover, Text, type Tone } from '@/design';
import { AppointmentForm } from './appointment-form';
import { VmaPanel } from '@/views/coach/athlete/vma-panel';
import { useAction } from '@/views/coach/use-action';
import s from './home.module.css';

export interface TaskView {
  key: string; source: 'manual' | 'auto'; id: string | null; rule: AutoRule | null; ref: string; revision: number | null; link: string | null;
  athlete: { id: string; name: string; timeZone?: string } | null; athleteHref: string | null; team: string | null;
  title: string; reason: string; meta: string[]; priority: number; priorityLabel: string; recurrence: string | null; notes: string | null;
  slot: { slotOn: string | null; slotTime: string | null; estimateMin: number | null };
}

const PRIORITY_TONE: Record<number, Tone | null> = { 0: null, 1: null, 2: 'warning', 3: 'danger' };

/** Tâches automatiques qui se règlent hors de l’app (un appel, une discussion) : le coach dit lui-même que c’est fait. */
const DONE_OUTSIDE = new Set<AutoRule>(['onboarding_call', 'readiness_talk']);
/**
 * D-254 : suivis automatiques qu’on peut annuler pour de bon (ils visent un seul retour, un seul appel, une seule
 * invitation). Les autres reviennent d’eux-mêmes (nouveau message, plus de séance prévue) : « Plus tard » seulement.
 */
const CANCELABLE = new Set<AutoRule>(['feedback_review', 'readiness_talk', 'onboarding_call', 'invite_pending']);
const LATER: [string, number][] = [['Demain', 1], ['Dans 3 jours', 3], ['Dans une semaine', 7], ['Dans un mois', 30]];

/**
 * Une ligne « À faire » (CE-H-01, D-065, refonte D-144), courte comme une notification (D-218) : quoi, pour qui, pour
 * quand. D-254 : un toucher ouvre ce qui est à faire (retour, conversation, dossier…), sans dépliage ; à droite,
 * « Fait » quand il a du sens, « Plus tard » et « Annuler ».
 */
export function TaskItem({ wid, task: t, today, timeZone, solo }: { wid: string; task: TaskView; today: string; timeZone: string; /** Dans le dossier d’un élève : son nom n’est pas répété à chaque ligne. */ solo?: boolean }) {
  const { act, pending, error } = useAction();
  const [callOpen, setCallOpen] = useState(false);
  // D-270 : « Renseigner la VMA » s’ouvre ici, quatre façons (test, course récente, entraînements, à la main).
  const [vmaOpen, setVmaOpen] = useState(false);
  const vma = t.rule === 'vma_missing' && t.athlete ? t.athlete : null;
  const call = t.rule === 'onboarding_call' && t.athlete?.timeZone ? t.athlete.timeZone : null;
  const patch = (body: Record<string, unknown>) => act('PATCH', `/api/v1/workspaces/${wid}/tasks/${t.id}`, { expectedRevision: t.revision, ...body });
  const snooze = (days: number) => act('PUT', `/api/v1/workspaces/${wid}/auto-tasks/${t.ref}`, { rule: t.rule, until: addDays(today, days) });
  const tone = PRIORITY_TONE[t.priority] ?? null;
  const manual = t.source === 'manual' && t.id;
  const auto = t.source === 'auto' && t.rule !== null;
  const name = `${t.title}${t.athlete ? ` · ${t.athlete.name}` : ''}${t.team ? ` · ${t.team}` : ''}`;
  // D-248 : un appel ou une discussion se font hors de l’app ; « Fait » les range pour de bon.
  const doneOutside = auto && DONE_OUTSIDE.has(t.rule!);
  const cancelable = manual || (auto && CANCELABLE.has(t.rule!));
  const href = t.link ?? t.athleteHref;
  const [due] = t.meta;
  const line = (
    <>
      <span className={s.taskTitle}>{solo ? t.title : name}</span>
      <span className={s.taskDue} data-late={due?.startsWith('En retard') || undefined}>{due}{tone ? ` · ${t.priorityLabel.toLowerCase()}` : ''}</span>
      {t.notes ? <span className={s.taskNotes}>{t.notes}</span> : null}
    </>
  );

  return (
    <li className={s.task} data-prio={t.priority} data-solo={solo || undefined}>
      {href ? (href.startsWith('#') ? <a href={href} className={s.taskLine}>{line}</a> : <Link href={href} className={s.taskLine}>{line}</Link>)
        : <div className={s.taskLine} data-static>{line}</div>}
      <Cluster gap={1} className={s.taskActions}>
        {call && t.athlete ? <Button size="sm" variant="primary" icon="calendar" aria-expanded={callOpen} onClick={() => setCallOpen((v) => !v)} aria-label={`Planifier l’appel : ${name}`}>
          <span className={s.doneLabel}>Planifier</span></Button> : null}
        {vma ? <Button size="sm" variant="primary" icon="edit" aria-expanded={vmaOpen} onClick={() => setVmaOpen((v) => !v)} aria-label={`Renseigner la VMA de ${vma.name}`}>
          <span className={s.doneLabel}>Renseigner</span></Button> : null}
        {t.rule === 'profile_missing' && t.athlete ? <RelaunchQuestionnaire wid={wid} athlete={t.athlete} today={today} /> : null}
        {manual || doneOutside ? (
          <Button size="sm" icon="check" loading={pending} aria-label={`Fait : ${name}`}
            onClick={() => void (manual ? patch({ status: 'done' }) : snooze(3650))}><span className={s.doneLabel}>Fait</span></Button>
        ) : null}
        {manual || auto ? (
          <Popover label={`Plus tard : ${name}`} text={<span className={s.doneLabel}>Plus tard</span>} icon="clock">
            {(close) => LATER.map(([label, days]) => (
              <MenuItem key={days} onClick={() => { close(); void (manual ? patch({ dueOn: addDays(today, days), status: 'postponed' }) : snooze(days)); }}>{label}</MenuItem>
            ))}
          </Popover>
        ) : null}
        {cancelable ? (
          <Button size="sm" variant="ghost" icon="close" disabled={pending} aria-label={`Annuler : ${name}`}
            onClick={() => void (manual ? patch({ status: 'canceled' }) : snooze(3650))}><span className={s.doneLabel}>Annuler</span></Button>
        ) : null}
      </Cluster>
      {error ? <Text size="sm" tone="danger" role="alert" className={s.taskError}>{error.kind === 'error' ? error.fields[0]?.rule ?? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
      {vmaOpen && vma ? <div className={s.taskPanel}><VmaPanel wid={wid} aid={vma.id} first={vma.name.split(' ')[0] ?? vma.name} /></div> : null}
      {callOpen && call && t.athlete ? (
        <div className={s.taskPanel}>
          <AppointmentForm wid={wid} idPrefix={`call-${t.athlete.id}`} athletes={[{ id: t.athlete.id, name: t.athlete.name, timeZone: call }]} athleteId={t.athlete.id}
            timeZone={call ?? timeZone} today={today} defaultTitle={`Appel de bienvenue avec ${t.athlete.name.split(' ')[0]}`}
            onDone={() => setCallOpen(false)} onCancel={() => setCallOpen(false)} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * Relance du questionnaire (profil sportif) : message explicite du coach dans la conversation, avec le lien
 * vers le questionnaire, puis le suivi est mis de côté 3 jours pour ne pas relancer en boucle.
 */
function RelaunchQuestionnaire({ wid, athlete, today }: { wid: string; athlete: { id: string; name: string }; today: string }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const first = athlete.name.split(' ')[0] ?? athlete.name;
  async function send() {
    setState('sending');
    const open = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/athletes/${athlete.id}/conversations`, {}, newKey());
    if (!open.ok) { setState('error'); return; }
    const body = `Bonjour ${first} ! Peux-tu remplir ton profil sportif ? Deux minutes suffisent, et ça m’aide à adapter tes séances : ${window.location.origin}/athlete/${wid}/setup`;
    const sent = await mutate('POST', `/api/v1/workspaces/${wid}/conversations/${open.data.id}/messages`, { body }, newKey());
    if (!sent.ok) { setState('error'); return; }
    await mutate('PUT', `/api/v1/workspaces/${wid}/auto-tasks/${athlete.id}`, { rule: 'profile_missing', until: addDays(today, 3) }, newKey());
    setState('sent');
    router.refresh();
  }
  if (state === 'sent') return <Text size="sm" tone="success" role="status">Relance envoyée à {first}.</Text>;
  return (
    <>
      <Button size="sm" variant="primary" icon="send" loading={state === 'sending'} onClick={() => void send()} aria-label={`Relancer ${first}`}
        title={`Envoie à ${first} un message avec le lien du questionnaire`}><span className={s.doneLabel}>Relancer</span></Button>
      {state === 'error' ? <Text size="sm" tone="danger" role="alert">Envoi impossible. Réessaie.</Text> : null}
    </>
  );
}
