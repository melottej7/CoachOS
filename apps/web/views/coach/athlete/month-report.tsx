'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, Cluster, Field, Stack, Text, Textarea } from '@/design';

/**
 * Décision 2026-12-08-bilan-du-mois · « Bilan du mois » dans l’onglet Progression : l’IA rédige, dans la voix du coach,
 * à partir des chiffres du mois. Le coach corrige ici, puis « Mettre dans la conversation » : le texte arrive dans le
 * champ de la conversation et ne part que quand il appuie sur Envoyer.
 */
interface View { suggestionId: string; source: 'simulation' | 'claude'; status: 'ready' | 'abstain'; month: string; monthLabel: string; message: string; forCoach: string; note: string }

export function MonthReport({ wid, aid, first, months }: { wid: string; aid: string; first: string; months: { value: string; label: string }[] }) {
  const router = useRouter();
  const [month, setMonth] = useState(months[0]?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);

  async function write() {
    setBusy(true); setNote(null);
    const r = await mutate<View>('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/month-report`, { month }, newKey());
    setBusy(false);
    if (!r.ok) { setNote(r.kind === 'error' ? r.message : 'Connexion perdue : réessaie.'); return; }
    if (r.data.status !== 'ready') { setView(null); setNote(r.data.note || 'Rien à proposer pour ce mois.'); return; }
    setView(r.data); setText(r.data.message);
  }
  function toConversation() {
    try { sessionStorage.setItem(`coachos:draft:${aid}`, text); } catch { /* commodité seulement */ }
    router.push(`/coach/${wid}/messages/${aid}`);
  }

  return (
    <Stack gap={3}>
      <Text size="sm" muted>L’IA écrit le bilan dans ton style, à partir des chiffres du mois seulement (séances, régularité, effort déclaré). Tu le relis ; rien ne part sans toi.</Text>
      <Cluster gap={2}>
        {months.map((m) => (
          <Button key={m.value} size="sm" variant={m.value === month ? 'primary' : 'ghost'} aria-pressed={m.value === month} onClick={() => { setMonth(m.value); setView(null); setNote(null); }}>{m.label}</Button>
        ))}
      </Cluster>
      {!view ? (
        <Cluster gap={2}><Button icon="bolt" disabled={busy} onClick={write}>{busy ? 'Rédaction…' : 'Rédiger le bilan avec l’IA'}</Button></Cluster>
      ) : (
        <Stack gap={3}>
          <Cluster gap={2}><Badge tone="neutral">Brouillon · {view.monthLabel}</Badge>{view.source === 'simulation' ? <Badge>IA simulée</Badge> : null}</Cluster>
          <Field id="bilan-mois" label={`Message pour ${first}`}>
            <Textarea id="bilan-mois" rows={7} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
          </Field>
          {view.forCoach ? <Text size="sm" muted>Pour toi : {view.forCoach}</Text> : null}
          <Cluster gap={2}>
            <Button variant="primary" icon="chat" disabled={!text.trim()} onClick={toConversation}>Mettre dans la conversation</Button>
            <Button variant="ghost" disabled={busy} onClick={write}>{busy ? 'Rédaction…' : 'Réécrire'}</Button>
          </Cluster>
        </Stack>
      )}
      {note ? <Text size="sm" role="status">{note}</Text> : null}
    </Stack>
  );
}
