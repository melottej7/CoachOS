'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { cleanTitle, moveItem, sessionView, type Block, type LibraryWorkout } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Button, Cluster, IconButton, Input, Select, SessionRows, SessionStats, SessionStrip, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import s from './library.module.css';

let seq = 0;
const newRowKey = () => `r${++seq}`;

/**
 * D-221 · Aperçu d’une séance de la bibliothèque, ouvert d’un clic sur sa carte : exercices, séries, repos et consignes, tels que
 * l’élève les lira. Pour une séance du coach : « Renommer » sur place et l’ordre des exercices changé à la poignée (souris, doigt,
 * flèches du clavier), enregistrés aussitôt. Une séance CoachOS, ou partagée par un autre coach, se lit seulement : on la copie
 * pour la modifier.
 */
export function TemplatePreview({ wid, id, revision, workout, badges, editable, rename = false, footer, onClose, onSaved }: {
  wid: string;
  /** Séance type du coach ; absent pour une séance CoachOS. */
  id?: string;
  revision?: number;
  workout: LibraryWorkout;
  badges: ReactNode;
  editable: boolean;
  /** Ouvrir directement sur « Renommer » (menu de la carte). */
  rename?: boolean;
  footer: (close: () => void) => ReactNode;
  onClose: () => void;
  /** Appelé à la fermeture si quelque chose a été enregistré. */
  onSaved?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(workout.title);
  const [blocks, setBlocks] = useState<Block[]>(workout.intervals);
  const [keys, setKeys] = useState<string[]>(() => workout.intervals.map(newRowKey));
  const [renaming, setRenaming] = useState(rename && editable);
  const [draft, setDraft] = useState(workout.title);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'conflict'>('idle');
  const rev = useRef(revision ?? 0);
  const latest = useRef({ title, blocks, keys });
  latest.current = { title, blocks, keys };
  const saved = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Décision 2026-12-08-bibliotheque-fiche-a-cote : sur grand écran, la fiche se pose à droite et la liste reste utilisable.
  const [side, setSide] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const wide = window.matchMedia('(min-width: 1100px)').matches;
    setSide(wide);
    if (!wide) { d.showModal(); return; }
    d.show();
    const main = document.getElementById('contenu');
    main?.setAttribute('data-side', '');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) d.close(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); main?.removeAttribute('data-side'); };
  }, []);


  /** Enregistre l’état courant (titre et ordre), une requête à la fois, avec la dernière révision connue. */
  const save = useCallback(() => {
    if (!id) return;
    chain.current = chain.current.then(async () => {
      setState('saving');
      const { title: t, blocks: b } = latest.current;
      const r = await mutate<{ revision: number }>('PATCH', `/api/v1/workspaces/${wid}/templates/${id}`,
        { expectedRevision: rev.current, workout: { ...workout, title: t, intervals: b } }, newKey());
      if (r.ok) { rev.current = r.data.revision; saved.current = true; setState('saved'); return; }
      setState(r.kind === 'error' && r.code === 'CONFLICT_OR_QUOTA' ? 'conflict' : 'error');
    });
  }, [id, wid, workout]);
  const saveSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 450);
  }, [save]);

  // Changer de fiche sans fermer : l’enregistrement en attente part quand même.
  const flush = useRef(() => {});
  flush.current = () => {
    if (!timer.current) return;
    clearTimeout(timer.current); timer.current = null; save();
    void chain.current.then(() => { if (saved.current) onSaved?.(); });
  };
  useEffect(() => () => flush.current(), []);

  const close = useCallback(() => ref.current?.close(), []);
  /** Fermer : un enregistrement en attente part tout de suite ; la page se met à jour une fois tout enregistré. */
  const onDialogClose = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; save(); }
    void chain.current.then(() => { if (saved.current) onSaved?.(); });
    onClose();
  };

  const moveRow = useCallback((from: number, to: number) => {
    const { blocks: b, keys: k } = latest.current;
    if (from === to || to < 0 || to >= b.length) return false;
    const nb = moveItem(b, from, to), nk = moveItem(k, from, to);
    latest.current = { ...latest.current, blocks: nb, keys: nk };
    setBlocks(nb); setKeys(nk);
    return true;
  }, []);

  // Glisser la poignée : la ligne suit le doigt ou la souris ; l’ordre s’enregistre au lâcher.
  useEffect(() => {
    if (!dragKey) return;
    const before = latest.current.keys.join();
    const onMove = (e: PointerEvent) => {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];
      const from = latest.current.keys.indexOf(dragKey);
      const at = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
      const p = at === -1 ? rows.length : at;
      moveRow(from, p > from ? p - 1 : p);
    };
    const onUp = () => {
      setDragKey(null);
      if (latest.current.keys.join() === before) return;
      setSaid(`Exercice déplacé en position ${latest.current.keys.indexOf(dragKey) + 1}`);
      save();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragKey, moveRow, save]);

  function onHandleKey(i: number, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const key = keys[i]!, to = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (!moveRow(i, to)) return;
    setSaid(`Exercice déplacé en position ${to + 1}`);
    saveSoon();
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-grip="${key}"]`)?.focus());
  }

  function submitRename() {
    const t = cleanTitle(title, draft);
    setRenaming(false);
    if (!t) { setDraft(title); return; }
    latest.current = { ...latest.current, title: t };
    setTitle(t);
    setSaid(`Séance renommée « ${t} »`);
    save();
  }

  const view = sessionView(blocks, workout.sport);
  const sortable = editable && Boolean(id) && blocks.length > 1;
  const name = (i: number) => view.rows[i]?.title ?? `Exercice ${i + 1}`;

  return (
    <dialog ref={ref} className={cx(s.sheet, side && s.side)} aria-label={title} onClose={onDialogClose}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className={s.sheetHead}>
        <div className={s.sheetTitle}>
          <div className={s.cardTop}>{badges}</div>
          {renaming ? (
            <form className={s.rename} onSubmit={(e) => { e.preventDefault(); submitRename(); }}>
              <label className="ds-visually-hidden" htmlFor="tpv-name">Nouveau nom de la séance</label>
              <Input id="tpv-name" value={draft} maxLength={120} autoFocus onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(title); setRenaming(false); } }} />
              <Cluster gap={2}>
                <Button type="submit" size="sm" variant="primary">Enregistrer</Button>
                <Button size="sm" variant="ghost" onClick={() => { setDraft(title); setRenaming(false); }}>Annuler</Button>
              </Cluster>
            </form>
          ) : (
            <Cluster gap={1} align="center">
              <h2 className={s.sheetName}>{title}</h2>
              {editable && id ? <IconButton icon="edit" size="sm" label="Renommer la séance" onClick={() => { setDraft(title); setRenaming(true); }} /> : null}
            </Cluster>
          )}
        </div>
        <IconButton icon="close" label="Fermer" onClick={close} />
      </div>
      <div className={s.sheetBody}>
        {blocks.length ? <SessionStats view={view} /> : null}
        <SessionStrip view={view} />
        {sortable ? <Text size="sm" muted>Glisse la poignée <span aria-hidden="true">⠿</span> d’un exercice pour changer l’ordre<span className="ds-hide-narrow"> (au clavier : flèches haut et bas)</span>. C’est enregistré aussitôt.</Text> : null}
        <div ref={list} className={cx(dragKey && s.sorting)}>
          <SessionRows view={view} label="Exercices de la séance"
            row={(i) => ({ key: keys[i], data: keys[i], className: dragKey === keys[i] ? s.rowDragging : undefined })}
            lead={sortable ? (_r, i) => (
              <button type="button" className={s.grip} data-grip={keys[i]} aria-label={`Déplacer « ${name(i)} » : glisser, ou flèches haut et bas`} title="Glisser pour changer l’ordre"
                onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); setDragKey(keys[i]!); }}
                onKeyDown={(e) => onHandleKey(i, e)}>
                <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden="true">
                  {[3, 10, 17].map((y) => [4, 10].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" fill="currentColor" />))}
                </svg>
              </button>
            ) : undefined} />
        </div>
        {!blocks.length && !workout.instructions ? <Text muted>Séance libre, sans exercice détaillé.</Text> : null}
        {workout.instructions ? (
          <Stack gap={1}>
            <Text size="sm" strong>Consignes</Text>
            <p className={s.notes}>{workout.instructions}</p>
          </Stack>
        ) : null}
        <span className="ds-visually-hidden" role="status">{said}</span>
      </div>
      <div className={s.sheetFoot}>
        {state === 'saving' ? <Text as="span" size="sm" muted>Enregistrement…</Text> : null}
        {state === 'saved' ? <Text as="span" size="sm" muted>Enregistré</Text> : null}
        {state === 'error' ? <Text as="span" size="sm" tone="danger" role="alert">Pas enregistré (connexion ?). Ferme et réessaie.</Text> : null}
        {state === 'conflict' ? <Text as="span" size="sm" tone="danger" role="alert">Cette séance a été modifiée ailleurs : ferme et rouvre-la.</Text> : null}
        <div className={s.sheetActions}>{footer(close)}</div>
      </div>
    </dialog>
  );
}

/** Choisir l’élève et la date, puis continuer (« Utiliser pour un élève »), sur la carte comme dans l’aperçu. */
export function UseForm({ label, idPrefix, athletes, who, setWho, date, setDate, busy, onSubmit, onCancel }: {
  label: string; idPrefix: string; athletes: { id: string; name: string }[];
  who: string; setWho: (v: string) => void; date: string; setDate: (v: string) => void;
  busy?: boolean; onSubmit: () => void; onCancel: () => void;
}) {
  return (
    <form className={s.use} aria-label={label} onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <Select id={`${idPrefix}-who`} aria-label="Pour quel élève" value={who} onChange={(e) => setWho(e.target.value)}>
        {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
      <Input id={`${idPrefix}-date`} aria-label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      <Cluster gap={2}>
        <Button type="submit" size="sm" variant="primary" iconRight="arrowRight" disabled={!who} loading={busy}>Continuer</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Annuler</Button>
      </Cluster>
    </form>
  );
}
