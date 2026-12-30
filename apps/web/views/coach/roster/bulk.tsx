'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { mutate, newKey } from '@/components/api-client';
import { Button, Cluster, Field, Select, Stack, Text, Textarea } from '@/design';
import s from './roster.module.css';

/**
 * Décision 2026-12-08-effectif-actions-en-lot · Effectif à l’échelle : cocher plusieurs élèves, puis les ajouter à un
 * groupe ou leur écrire le même message (aperçu, « {prénom} » remplacé, un bouton explicite ; rien ne part tout seul).
 * Chaque élève reçoit le message dans sa propre conversation : la même voie que l’écriture à un seul élève.
 */
interface Person { id: string; name: string; first: string; active: boolean }
interface Ctx { picking: boolean; setPicking: (on: boolean) => void; selected: Set<string>; toggle: (id: string, on: boolean) => void; setAll: (ids: string[], on: boolean) => void; clear: () => void }
const BulkCtx = createContext<Ctx | null>(null);

export function BulkProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [picking, setPicking] = useState(false);
  const value = useMemo<Ctx>(() => ({
    picking, setPicking: (on) => { setPicking(on); if (!on) setSelected(new Set()); },
    selected,
    toggle: (id, on) => setSelected((prev) => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n; }),
    setAll: (ids, on) => setSelected((prev) => { const n = new Set(prev); for (const id of ids) { if (on) n.add(id); else n.delete(id); } return n; }),
    clear: () => setSelected(new Set()),
  }), [selected, picking]);
  return <BulkCtx.Provider value={value}><div data-picking={picking || undefined}>{children}</div></BulkCtx.Provider>;
}

const useBulk = () => {
  const c = useContext(BulkCtx);
  if (!c) throw new Error('BulkProvider manquant');
  return c;
};

/** Au téléphone, les cases n’apparaissent qu’à la demande (« ⋯ » › « Cocher des élèves »). */
export function usePicking() {
  const { picking, setPicking } = useBulk();
  return { picking, setPicking };
}

export function SelectBox({ id, name }: { id: string; name: string }) {
  const { selected, toggle } = useBulk();
  return <input type="checkbox" className={s.pick} aria-label={`Sélectionner ${name}`} checked={selected.has(id)} onChange={(e) => toggle(id, e.target.checked)} />;
}

export function SelectAll({ ids }: { ids: string[] }) {
  const { selected, setAll } = useBulk();
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  return (
    <label className={s.pickAll}>
      <input type="checkbox" checked={all} onChange={(e) => setAll(ids, e.target.checked)} />
      <span>{all ? 'Tout désélectionner' : `Tout sélectionner (${ids.length})`}</span>
    </label>
  );
}

export const fillFirstName = (text: string, first: string) => text.replaceAll('{prénom}', first).replaceAll('{prenom}', first);

export function BulkBar({ wid, people, teams, canGroup }: { wid: string; people: Person[]; teams: { id: string; name: string }[]; canGroup: boolean }) {
  const router = useRouter();
  const { selected, clear } = useBulk();
  const [mode, setMode] = useState<'idle' | 'write'>('idle');
  const [team, setTeam] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = people.filter((p) => selected.has(p.id));
  const reachable = chosen.filter((p) => p.active);
  if (!chosen.length && !done) return null;

  async function addToTeam() {
    if (!team) return;
    setBusy(true); setError(null);
    let ok = 0;
    for (const p of chosen) {
      const r = await mutate('PUT', `/api/v1/workspaces/${wid}/teams/${team}/athletes/${p.id}`, {}, newKey());
      if (r.ok) ok++;
    }
    setBusy(false);
    const name = teams.find((t) => t.id === team)?.name ?? 'le groupe';
    if (ok < chosen.length) setError(`${chosen.length - ok} élève${chosen.length - ok > 1 ? 's' : ''} non ajouté${chosen.length - ok > 1 ? 's' : ''} : réessaie.`);
    setDone(`${ok} élève${ok > 1 ? 's' : ''} dans « ${name} ».`);
    clear(); router.refresh();
  }

  async function send() {
    if (!text.trim() || !reachable.length) return;
    setBusy(true); setError(null);
    let ok = 0;
    for (const p of reachable) {
      const c = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/athletes/${p.id}/conversations`, {}, newKey());
      if (!c.ok) continue;
      const r = await mutate('POST', `/api/v1/workspaces/${wid}/conversations/${c.data.id}/messages`, { body: fillFirstName(text.trim(), p.first), workoutId: null }, newKey());
      if (r.ok) ok++;
    }
    setBusy(false);
    if (ok < reachable.length) setError(`${reachable.length - ok} message${reachable.length - ok > 1 ? 's' : ''} non envoyé${reachable.length - ok > 1 ? 's' : ''} : réessaie pour ceux-là.`);
    setDone(`Envoyé à ${ok} élève${ok > 1 ? 's' : ''}, chacun dans sa conversation.`);
    setText(''); setMode('idle'); clear(); router.refresh();
  }

  if (!chosen.length) {
    return (
      <div className={s.bulkBar} role="status">
        <Cluster between gap={2}>
          <Text size="sm">{done}{error ? ` ${error}` : ''}</Text>
          <Cluster gap={2}><Link href={`/coach/${wid}/messages`}>Messages</Link><Button size="sm" variant="ghost" onClick={() => { setDone(null); setError(null); }}>Fermer</Button></Cluster>
        </Cluster>
      </div>
    );
  }

  const preview = reachable[0] ? fillFirstName(text.trim() || 'Bonjour {prénom}, …', reachable[0].first) : '';
  return (
    <div className={s.bulkBar} role="region" aria-label="Actions sur la sélection">
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Text size="sm"><strong>{chosen.length} sélectionné{chosen.length > 1 ? 's' : ''}</strong>{chosen.length - reachable.length ? ` · ${chosen.length - reachable.length} invité${chosen.length - reachable.length > 1 ? 's' : ''} sans conversation` : ''}</Text>
          <Button size="sm" variant="ghost" onClick={() => { clear(); setMode('idle'); }}>Annuler</Button>
        </Cluster>
        {mode === 'write' ? (
          <Stack gap={2}>
            <Field id="bulk-message" label={`Message à ${reachable.length} élève${reachable.length > 1 ? 's' : ''}`} hint="« {prénom} » est remplacé par le prénom de chacun. Chacun le reçoit dans sa conversation.">
              <Textarea id="bulk-message" aria-describedby="bulk-message-hint" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Bonjour {prénom}, …" />
            </Field>
            {reachable[0] ? <Text size="sm" muted>Aperçu pour {reachable[0].first} : « {preview} »</Text> : null}
            <Cluster gap={2}>
              <Button size="sm" variant="primary" icon="send" disabled={busy || !text.trim() || !reachable.length} onClick={send}>{busy ? 'Envoi…' : `Envoyer à ${reachable.length} élève${reachable.length > 1 ? 's' : ''}`}</Button>
              <Button size="sm" variant="ghost" onClick={() => setMode('idle')}>Retour</Button>
            </Cluster>
          </Stack>
        ) : (
          <Cluster gap={2}>
            <Button size="sm" icon="send" disabled={!reachable.length} onClick={() => setMode('write')}>Écrire à la sélection</Button>
            {canGroup && teams.length ? (
              <Cluster gap={2} nowrap>
                <Select aria-label="Groupe où les ajouter" value={team} onChange={(e) => setTeam(e.target.value)}>
                  <option value="">Ajouter au groupe…</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
                <Button size="sm" disabled={!team || busy} onClick={addToTeam}>Ajouter</Button>
              </Cluster>
            ) : null}
          </Cluster>
        )}
        {error ? <Text size="sm" role="alert">{error}</Text> : null}
      </Stack>
    </div>
  );
}
