'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MESSAGES_FILTER_COOKIE, type ConversationRow } from '@/components/conversation-list';
import { Avatar, Button, Icon, Input, Stack } from '@/design';
import { cx } from '@/design/cx';
import s from './conversation-list.module.css';

/**
 * Liste des discussions (refonte Chrono, D-135) : avatar, nom, dernier message, heure, non-lus écrits en toutes lettres.
 * `people` : les lignes sont des élèves (côté coach), avatar rond ; sinon le coach, avatar à sa couleur.
 * `searchable` : recherche par nom, sans accents (côté coach, reprise de l’ancienne liste).
 */
export function ConversationList({ rows, people, searchable, todoFilter }: {
  rows: ConversationRow[]; people?: boolean; searchable?: boolean;
  /** Côté coach : « Tout » ou « À traiter » (message sans réponse, non lu, retour de séance en attente) ; `initial` vient du témoin lu au serveur, pour garder le choix d’une page à l’autre. */
  todoFilter?: { initial: boolean };
}) {
  const [q, setQ] = useState('');
  const [todo, setTodo] = useState(Boolean(todoFilter?.initial));
  if (!rows.length) return <p className={s.empty}>Aucune discussion pour l’instant.</p>;
  const norm = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const waiting = (r: ConversationRow) => r.unread + (r.pending ?? 0) > 0 || Boolean(r.awaiting);
  const todoCount = rows.filter(waiting).length;
  const filtering = Boolean(todoFilter) && todo;
  // La conversation ouverte reste dans la liste même une fois lue : on ne perd pas sa place.
  const scoped = filtering ? rows.filter((r) => waiting(r) || r.active) : rows;
  const shown = q.trim() ? scoped.filter((r) => norm(r.name).includes(norm(q.trim()))) : scoped;
  const pick = (v: boolean) => {
    setTodo(v);
    document.cookie = `${MESSAGES_FILTER_COOKIE}=${v ? 'todo' : 'all'}; path=/; max-age=31536000; samesite=lax`;
  };
  const list = shown.length ? (
    <ul className={s.list}>
      {shown.map((r) => (
        <li key={r.key}>
          <Link href={r.href} className={cx(s.row, (r.unread > 0 || (r.pending ?? 0) > 0) && s.unread)} aria-current={r.active ? 'page' : undefined}>
            {r.team ? <span className={s.team} aria-hidden="true"><Icon name="users" size={20} /></span> : <Avatar name={r.avatarName ?? r.name} coach={!people} size={44} />}
            <span className={s.text}>
              <span className={s.top}><span className={s.name}>{r.name}</span>{r.when ? <span className={s.when}>{r.when}</span> : null}</span>
              <span className={s.preview}>{r.preview}</span>
            </span>
            {r.unread + (r.pending ?? 0) ? (
              <span className={s.count}>{r.unread + (r.pending ?? 0)}
                <span className="ds-visually-hidden"> à traiter{r.pending ? ` (${r.pending} retour${r.pending > 1 ? 's' : ''} de séance)` : ''}{r.unread ? ` (${r.unread} non lu${r.unread > 1 ? 's' : ''})` : ''}</span>
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  ) : filtering && !q.trim() ? (
    <div className={s.empty}>
      <p>Rien à traiter : aucun message sans réponse, aucun retour en attente.</p>
      <Button size="sm" variant="ghost" onClick={() => pick(false)}>Voir toutes les discussions</Button>
    </div>
  ) : <p className={s.empty}>Aucune discussion ne correspond.</p>;
  if (!searchable) return list;
  return (
    <Stack gap={3}>
      {todoFilter ? (
        <div className={s.filter} role="group" aria-label="Filtrer les discussions" data-tour="messages-filter">
          <button type="button" className={s.filterBtn} aria-pressed={!todo} onClick={() => pick(false)}>Tout</button>
          <button type="button" className={s.filterBtn} aria-pressed={todo} onClick={() => pick(true)}>À traiter{todoCount ? <span className={s.filterCount}>{todoCount}</span> : null}</button>
        </div>
      ) : null}
      <label className="ds-visually-hidden" htmlFor="conversation-search">Rechercher une discussion</label>
      <Input id="conversation-search" type="search" placeholder="Rechercher un élève ou un groupe" value={q} onChange={(e) => setQ(e.target.value)} />
      {list}
    </Stack>
  );
}
