'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { QueuePerson, WeekDots } from '@coachos/domain';
import { Avatar, Badge, Button, Cluster, Disclosure, Heading, Icon, LinkButton, MenuItem, MenuLink, Popover, Stack, Text } from '@/design';
import { WeekDotsLine } from '@/views/week-dots';
import { RelanceRow, type RelanceItem } from './relances';
import { TaskItem, type TaskView } from './task-item';
import s from './home-queue.module.css';

export interface QueueEntry extends QueuePerson { week: WeekDots | null; tasks: TaskView[]; relance: RelanceItem | null }

const SHOWN = 6;
const TAGS = 2;
const ACTION: Partial<Record<string, string>> = { no_upcoming: 'Planifier', bilan_confirm: 'Relire', onboarding_call: 'Planifier', readiness_talk: 'En parler', checkin_drop: 'Écrire' };

/**
 * « Qui a besoin de toi » (30 décembre 2026) : une ligne par élève, la plus grave en haut, un seul geste principal.
 * Toucher la ligne montre le détail et ce qui était étalé avant : « Plus tard », « Annuler », message prêt à relire.
 * Ce qui n’est jamais pressé (questionnaire, VMA, invitation) attend dans « Sans urgence ».
 */
export function HomeQueue({ wid, people, quiet, invites, bravo, waiting, today, timeZone, filters, filtered, simple, before }: {
  wid: string; people: QueueEntry[]; quiet: TaskView[]; invites: number; bravo: RelanceItem[]; waiting: { id: string; first: string }[];
  today: string; timeZone: string; filters: ReactNode; filtered: boolean; simple: boolean;
  /** Ajustements préparés selon les règles du coach, en tête. */
  before?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const [showFilters, setShowFilters] = useState(filtered);
  const shown = all ? people : people.slice(0, SHOWN);
  const rest = people.length - shown.length;
  const later = quiet.length + (invites ? 1 : 0);
  return (
    <section id="a-faire" className={s.queue} aria-labelledby="todo-title" data-tour="planning-todo">
      <div className={s.head}>
        <Heading level={2} size={4} id="todo-title">Qui a besoin de toi{people.length ? <span className={s.count}>{people.length}</span> : null}</Heading>
        <Popover label="Options des suivis" icon="more" iconOnly>
          {(close) => (
            <>
              {simple ? null : <MenuItem icon="search" pressed={showFilters} onClick={() => { close(); setShowFilters((v) => !v); }}>Filtrer</MenuItem>}
              <MenuLink href={`/coach/${wid}/settings?onglet=suivis`} icon="settings">Régler les suivis</MenuLink>
              <MenuLink href={`/coach/${wid}/settings?onglet=relances`} icon="edit">Modèles de relance</MenuLink>
            </>
          )}
        </Popover>
      </div>
      {showFilters ? filters : null}
      {before}
      {people.length ? (
        <ul className={s.list}>
          {shown.map((p, i) => <Person key={p.id} wid={wid} p={p} first={i === 0} today={today} timeZone={timeZone} />)}
        </ul>
      ) : (
        <p className={s.calm}><Icon name="check" size={18} /> {filtered ? 'Rien pour ces filtres.' : 'Personne n’attend rien de toi.'}</p>
      )}
      {rest > 0 || all ? (
        <button type="button" className={s.more} aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? 'Voir moins' : `Voir ${rest > 1 ? `les ${rest} autres` : 'le suivant'}`}<Icon name="chevronDown" size={16} />
        </button>
      ) : null}
      {bravo.length ? (
        <Disclosure summary={`À féliciter · ${bravo.length}`}>
          <ul className={s.plain}>{bravo.map((x) => <RelanceRow key={x.athleteId} wid={wid} item={x} />)}</ul>
        </Disclosure>
      ) : null}
      {later || waiting.length ? (
        <Disclosure summary={`Sans urgence${later ? ` · ${later}` : ''}`}>
          <Stack gap={3}>
            {waiting.length ? (
              <Text size="sm" muted>En attente de réponse : {waiting.map((x, k) => <span key={x.id}>{k ? ', ' : ''}<Link href={`/coach/${wid}/messages/${x.id}`}>{x.first}</Link></span>)}.</Text>
            ) : null}
            {invites ? (
              <Cluster between gap={3}>
                <Text size="sm">{invites} élèves n’ont pas encore rejoint ton espace.</Text>
                <LinkButton href={`/coach/${wid}/athletes?status=invited`} size="sm" icon="send">Élèves à inviter</LinkButton>
              </Cluster>
            ) : null}
            {quiet.length ? <ul className={s.plain}>{quiet.map((t) => <TaskItem key={t.key} wid={wid} task={t} today={today} timeZone={timeZone} />)}</ul> : null}
          </Stack>
        </Disclosure>
      ) : null}
    </section>
  );
}

function Person({ wid, p, first, today, timeZone }: { wid: string; p: QueueEntry; first: boolean; today: string; timeZone: string }) {
  const [open, setOpen] = useState(false);
  const base = `/coach/${wid}`;
  const top = p.needs[0]!;
  const task = p.tasks.find((t) => t.key === p.actionKey) ?? null;
  // Un message de relance et un appel se préparent ici même : le geste ouvre le détail.
  const here = p.action === 'relance' || top.rule === 'onboarding_call';
  const href = p.action === 'conversation' ? `${base}/messages/${p.group ? 'groupe/' : ''}${p.id}` : task?.link ?? `${base}/athletes/${p.id}`;
  const label = p.action === 'relance' ? 'Relancer' : p.action === 'open' ? (ACTION[top.rule] ?? 'Ouvrir') : 'Répondre';
  const variant = first ? 'primary' : 'secondary';
  const panel = `need-${p.id}`;
  return (
    <li className={s.person} data-testid={first ? 'premiere-decision' : undefined}>
      <div className={s.line}>
        <button type="button" className={s.main} aria-expanded={open} aria-controls={open ? panel : undefined} onClick={() => setOpen((v) => !v)}>
          <Avatar name={p.name} size={40} />
          <span className={s.text}>
            <span className={s.name}>
              <strong>{p.name}</strong>
              <span className={s.tags}>{p.needs.slice(0, TAGS).map((n, i) => <Badge key={n.key} tone={i === 0 && p.heavy ? 'signal' : 'neutral'}>{n.tag}</Badge>)}{p.needs.length > TAGS ? `+${p.needs.length - TAGS}` : null}</span>
            </span>
            <span className={s.words}>{p.line}</span>
          </span>
          {p.week ? <span className={s.week}><WeekDotsLine week={p.week} today={today} dotsOnly /></span> : null}
        </button>
        {here
          ? <Button size="sm" variant={variant} aria-label={`${label} : ${p.name}`} aria-expanded={open} onClick={() => setOpen(true)}>{label}</Button>
          : <LinkButton size="sm" variant={variant} href={href} aria-label={`${label} : ${p.name}`}>{label}</LinkButton>}
      </div>
      {open ? (
        <div className={s.panel} id={panel}>
          {p.relance ? <ul className={s.plain}><RelanceRow wid={wid} item={p.relance} startOpen={p.action === 'relance'} /></ul> : null}
          {p.tasks.length ? <ul className={s.plain}>{p.tasks.map((t) => <TaskItem key={t.key} wid={wid} task={t} today={today} timeZone={timeZone} />)}</ul> : null}
          {p.group ? null : <Link href={`${base}/athletes/${p.id}`} className={s.file}>Son dossier<Icon name="chevronRight" size={14} /></Link>}
        </div>
      ) : null}
    </li>
  );
}
