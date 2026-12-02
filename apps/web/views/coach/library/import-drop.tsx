'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';
import { previewProgramImport } from '@coachos/domain';
import { Banner, Button, Cluster, Icon, Stack, Text } from '@/design';
import { batchBody, batches, readFiles, sortFiles } from './import-files';
import s from './library.module.css';

type Picked = { key: number; file: File };
type Note = { tone: 'info' | 'warning'; lines: string[] };
const size = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1000))} Ko`);

/** Le texte se lit-il déjà sans IA ? La plupart des séances doivent avoir une structure reconnue. */
function readable(text: string): boolean {
  const all = previewProgramImport(text, { defaultSport: 'running' }).programs.flatMap((p) => p.weeks.flatMap((w) => w.sessions));
  return all.length > 0 && all.filter((x) => x.blocks.length > 0).length >= all.length * 0.7;
}

/**
 * D-232 · Fichiers d’un programme : plusieurs d’un coup, de tout type (photos, captures, PDF, Word, Excel, texte, zip), par
 * le bouton, en les glissant ou en les collant. Un texte déjà clair n’appelle pas l’IA ; le reste est recopié par elle.
 */
export function ImportDrop({ wid, ai, text, onText }: { wid: string; ai: boolean; text: string; onText: (t: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const busy = progress !== null;

  function add(files: File[]) {
    if (!files.length) return;
    setNote(null);
    setPicked((now) => {
      const known = new Set(now.map((x) => `${x.file.name}|${x.file.size}|${x.file.lastModified}`));
      const fresh = sortFiles(files).filter((f) => !known.has(`${f.name}|${f.size}|${f.lastModified}`));
      return [...now, ...fresh.map((file) => ({ key: (nextKey.current += 1), file }))];
    });
  }

  // Coller une capture d’écran, où que soit le curseur ; coller du texte garde son effet habituel.
  useEffect(() => {
    if (busy) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      // Excel et Word copient aussi une image de la sélection : le texte passe d’abord.
      if (!files.length || e.clipboardData?.types.includes('text/plain')) return;
      e.preventDefault(); add(files);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [busy]);

  function onDrop(e: DragEvent) {
    e.preventDefault(); setOver(false);
    if (!busy) add([...e.dataTransfer.files]);
  }

  async function read() {
    setNote(null); setProgress('J’ouvre tes fichiers…');
    const lines: string[] = [];
    let got = '', source: string | null = null, failed = false;
    const base = text.trim() ? `${text.trim()}\n` : '';
    try {
      const { pieces, problems } = await readFiles(picked.map((x) => x.file));
      lines.push(...problems);
      const plain = pieces.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
      if (pieces.length && plain.length === pieces.length && (!ai || readable(plain.join('\n')))) got = plain.join('\n');
      else if (!ai) {
        got = plain.join('\n');
        if (plain.length < pieces.length) lines.push('Les photos et les PDF demandent l’assistant CoachOS : allume-le dans Paramètres, ou colle le texte ci-dessous.');
      } else {
        const sends = batches(pieces);
        for (const [i, send] of sends.entries()) {
          setProgress(sends.length > 1 ? `Lecture : partie ${i + 1} sur ${sends.length}…` : 'Lecture…');
          const r = await fetch(`/api/v1/workspaces/${wid}/ai-import`, { method: 'POST', body: batchBody(send, (base + got).slice(-600)), credentials: 'same-origin' });
          const p = (await r.json().catch(() => null)) as { status?: 'ready' | 'abstain'; text?: string; note?: string; source?: string; error?: { message?: string; fields?: { rule: string }[] } } | null;
          if (!r.ok) { failed = true; lines.push(r.status === 413 ? 'Envoi trop lourd : essaie avec moins de fichiers.' : p?.error?.fields?.[0]?.rule ?? p?.error?.message ?? 'Lecture impossible. Réessaie.'); break; }
          if (p?.status === 'ready' && p.text) { got += `${got ? '\n' : ''}${p.text.trim()}`; source = p.source ?? null; if (p.note && !lines.includes(p.note)) lines.push(p.note); if (p.source === 'simulation') break; }
          else lines.push(p?.note || 'Je n’ai pas reconnu de programme dans ces fichiers.');
        }
      }
    } catch { failed = true; lines.push('Connexion perdue. Réessaie.'); }
    if (got) {
      onText(base + got);
      const first = source === 'simulation' ? 'IA simulée : relis le texte et l’aperçu ci-dessous.' : source ? 'Recopié : relis le texte et l’aperçu ci-dessous, surtout les chiffres.' : 'Texte lu : vérifie l’aperçu ci-dessous.';
      setNote({ tone: failed || lines.some((l) => l.startsWith('«')) ? 'warning' : 'info', lines: [failed ? 'Une partie seulement a été lue. Efface le texte et relance la lecture, ou complète-le à la main.' : first, ...lines] });
      if (!failed) setPicked([]);
    } else setNote({ tone: 'warning', lines: lines.length ? lines : ['Je n’ai rien trouvé à lire dans ces fichiers.'] });
    setProgress(null);
  }

  return (
    <Stack gap={3}>
      <div className={s.drop} data-over={over ? '' : undefined}
        onDragOver={(e) => { e.preventDefault(); if (!busy) setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={onDrop}>
        <Button variant={picked.length ? 'secondary' : 'primary'} icon="upload" disabled={busy} onClick={() => inputRef.current?.click()}>{picked.length ? 'Ajouter d’autres fichiers' : 'Choisir mes fichiers'}</Button>
        <Text as="span" size="sm" muted>Photos, captures, PDF, Word, Excel, texte… Plusieurs à la fois.<span className={s.dropMouse}> Tu peux aussi les glisser ou les coller ici.</span></Text>
        <input ref={inputRef} type="file" multiple className="ds-visually-hidden" tabIndex={-1} aria-hidden="true" data-testid="import-files"
          onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; add(f); }} />
      </div>
      {picked.length ? (
        <>
          <ul className={s.dropList} aria-label="Fichiers à lire">
            {picked.map((x) => (
              <li key={x.key}>
                <span className={s.dropName}>{x.file.name}</span>
                <Text as="span" size="sm" muted>{size(x.file.size)}</Text>
                <button type="button" className={s.dropX} disabled={busy} aria-label={`Retirer ${x.file.name}`} onClick={() => setPicked((now) => now.filter((y) => y.key !== x.key))}><Icon name="close" size={18} /></button>
              </li>
            ))}
          </ul>
          {ai ? <Text size="sm" muted>CoachOS fait lire ces fichiers à Claude (Anthropic) et ne les garde pas. Cache d’abord les noms, les activités Strava et tout ce qui touche à la santé.</Text> : null}
          <Cluster gap={2}>
            <Button variant="primary" loading={busy} onClick={() => void read()}>{picked.length > 1 ? `Lire mes ${picked.length} fichiers` : 'Lire mon fichier'}</Button>
            {progress ? <Text as="span" size="sm" muted role="status">{progress}</Text> : null}
          </Cluster>
        </>
      ) : null}
      {note ? <Banner tone={note.tone}>{note.lines.map((l, i) => <span key={i} className={s.dropLine}>{l}</span>)}</Banner> : null}
    </Stack>
  );
}
