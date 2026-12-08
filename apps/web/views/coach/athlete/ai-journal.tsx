'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AI_UNDO_DAYS, formatShortDate } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, Card, Cluster, Heading, Stack, Text } from '@/design';
import s from './fiche.module.css';

/**
 * Décision 2026-12-08-journal-ia · « Changements faits avec l’IA » en tête du dossier : ce que l’IA a écrit ou modifié
 * dans le calendrier de l’élève, et « Annuler » pendant 7 jours. Une séance faite ou retouchée depuis est gardée.
 */
export interface JournalEntry {
  id: string; at: string; label: string;
  sessions: { workoutId: string; title: string; localDate: string; canceled: boolean }[];
  undoable: boolean; undone: { at: string; undone: number; kept: number } | null;
}

const pl = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const day = (iso: string, tz: string) => new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', timeZone: tz }).format(new Date(iso));

function Entry({ wid, aid, first, e, tz }: { wid: string; aid: string; first: string; e: JournalEntry; tz: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const shown = e.sessions.slice(0, 3).map((x) => `${x.title} (${formatShortDate(x.localDate).replace(/\.$/, '')})`).join(' · ');
  async function undo() {
    setBusy(true); setMsg(null);
    const r = await mutate<{ undone: number; kept: number; republished: number }>('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/ai-changes/${e.id}/undo`, {}, newKey());
    setBusy(false); setAsking(false);
    if (!r.ok) { setMsg({ ok: false, text: r.kind === 'error' ? r.message : 'Connexion perdue : réessaie.' }); return; }
    const d = r.data;
    setMsg({ ok: true, text: `Annulé : ${pl(d.undone, 'séance remise', 'séances remises')} comme avant${d.kept ? `, ${pl(d.kept, 'gardée', 'gardées')} (faite ou retouchée depuis)` : ''}${d.republished ? `. ${first} est prévenu.` : '.'}` });
    router.refresh();
  }
  return (
    <li className={s.journalItem}>
      <Cluster between gap={2}>
        <Stack gap={1} className={s.journalText}>
          <Text><strong>{e.label}</strong> · {day(e.at, tz)}</Text>
          <Text size="sm" muted>{pl(e.sessions.length, 'séance', 'séances')} : {shown}{e.sessions.length > 3 ? '…' : ''}</Text>
          {e.undone ? <Text size="sm">Annulé le {day(e.undone.at, tz)} : {pl(e.undone.undone, 'séance remise', 'séances remises')} comme avant{e.undone.kept ? `, ${pl(e.undone.kept, 'gardée', 'gardées')}` : ''}.</Text> : null}
        </Stack>
        {e.undone ? <Badge tone="neutral">Annulé</Badge>
          : e.undoable && !asking ? <Button size="sm" icon="repeat" onClick={() => setAsking(true)}>Annuler</Button>
            : !e.undoable ? <Badge tone="neutral">Plus de {AI_UNDO_DAYS} jours</Badge> : null}
      </Cluster>
      {asking ? (
        <Stack gap={2} className={s.journalAsk}>
          <Text size="sm">Retirer ce que l’IA a écrit et remettre les séances modifiées comme avant ? Ce qui était publié est republié ; les séances faites ou retouchées depuis restent telles quelles.</Text>
          <Cluster gap={2}>
            <Button size="sm" variant="primary" disabled={busy} onClick={undo}>{busy ? 'Annulation…' : 'Oui, annuler ce changement'}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(false)}>Garder</Button>
          </Cluster>
        </Stack>
      ) : null}
      {msg ? <Text size="sm" role={msg.ok ? 'status' : 'alert'}>{msg.text}</Text> : null}
    </li>
  );
}

export function AiJournal({ wid, aid, first, entries, timeZone }: { wid: string; aid: string; first: string; entries: JournalEntry[]; timeZone: string }) {
  if (!entries.length) return null;
  return (
    <Card as="section" pad={5} aria-labelledby="ai-journal-title" id="journal-ia">
      <Stack gap={3}>
        <Heading level={2} size={4} id="ai-journal-title">Changements faits avec l’IA</Heading>
        <Text size="sm" muted>Les 30 derniers jours. Chaque changement s’annule pendant {AI_UNDO_DAYS} jours.</Text>
        <ul className={s.journal}>
          {entries.map((e) => <Entry key={e.id} wid={wid} aid={aid} first={first} e={e} tz={timeZone} />)}
        </ul>
      </Stack>
    </Card>
  );
}
