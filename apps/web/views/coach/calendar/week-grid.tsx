'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DAY_FLAG_LABEL, dayOfMonth, dropAction, otherDays, formatDuration, formatShortDate, formatWeekday, RESULT_STATE_LABELS, SPORT_LABELS, WORKOUT_STATUS_LABELS } from '@coachos/domain';
import type { CoachWorkoutCard, RaceCard } from '@/server/repo/coach';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Banner, Button, Icon, Input, MenuItem, Popover, Text, Toast, type Tone } from '@/design';
import { cx } from '@/design/cx';
import s from './calendar.module.css';

const STATUS_TONE: Record<CoachWorkoutCard['status'], Tone> = { draft: 'neutral', published: 'success', changed: 'warning' };
const CLIP = 'coachos:calendar-clip';
const UNDO_MS = 10_000;

/** Séance copiée, gardée dans l’onglet : on peut la coller un autre jour, une autre semaine ou chez un autre élève. */
interface Clip { wid: string; aid: string; id: string; title: string }
interface Undo { text: string; run?: () => Promise<boolean>; publish?: () => Promise<void> }
/** D-221 : séance tenue (souris ou doigt). Au doigt, elle ne part qu’après un appui d’un instant : un balayage fait défiler la page. */
interface Drag { id: string; label: string; sx: number; sy: number; x: number; y: number; touch: boolean; active: boolean; over: string | null }
const HOLD_MS = 300;

const day = (d: string) => `${formatWeekday(d).toLowerCase()} ${formatShortDate(d)}`;
const readClip = (wid: string): Clip | null => {
  try { const c = JSON.parse(sessionStorage.getItem(CLIP) ?? 'null') as Clip | null; return c && c.wid === wid ? c : null; } catch { return null; }
};

/**
 * Semaine d’un élève (X18, refonte Chrono D-146), gestes du calendrier (D-158) : glisser une séance sur un autre jour pour
 * la déplacer (Option ou Alt : la copier) ; menu de chaque séance (déplacer, copier, retirer un brouillon) ; « Coller ici »
 * sur chaque jour tant qu’une séance est copiée, même dans une autre semaine ou chez un autre élève ; « Annuler » pendant
 * 10 secondes (aussi ⌘Z / Ctrl+Z). Clavier : ⌘C / Ctrl+C sur une séance la copie, ⌘V / Ctrl+V la colle au jour où l’on est.
 * Rien n’est publié : une séance publiée déplacée attend ta republication (« Publier » dans le message qui suit, D-221).
 * D-221 : le glisser marche au doigt (appuyer un instant, puis glisser ; la page défile près des bords) et « Déplacer au… »
 * propose les autres jours de la semaine en un toucher.
 */
export function WeekGrid({ wid, aid, first, days, workouts, today, tourDay, flagged = [], races = [] }: {
  wid: string; aid: string; first: string; days: string[]; workouts: CoachWorkoutCard[]; today: string; tourDay: string;
  /** D-213 : jours « Pas de grosse séance » signalés par l’élève, sans raison. */
  flagged?: string[];
  /** D-257 : courses de l’élève (objectifs datés), montrées sur leur jour. */
  races?: RaceCard[];
}) {
  const router = useRouter();
  const base = `/coach/${wid}/athletes/${aid}/workouts`;
  const api = (rest: string) => `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${rest}`;
  const [clip, setClip] = useState<Clip | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swallowClick = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flags = new Set(flagged);
  const flagNote = (d: string) => (flags.has(d) ? ` · jour signalé par ${first} : ${DAY_FLAG_LABEL.toLowerCase()}` : '');

  useEffect(() => { setClip(readClip(wid)); }, [wid]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const offerUndo = useCallback((u: Undo) => {
    if (timer.current) clearTimeout(timer.current);
    setUndo(u);
    timer.current = setTimeout(() => setUndo(null), UNDO_MS);
  }, []);

  async function call<T>(url: string, body: unknown): Promise<T | null> {
    setBusy(true); setError(null);
    const r = await mutate<T>('POST', url, body, newKey());
    setBusy(false);
    if (!r.ok) { setError(r.kind === 'error' ? (r.fields[0]?.rule ?? r.message) : 'Connexion perdue. Réessaie.'); return null; }
    return r.data;
  }

  async function move(w: CoachWorkoutCard, to: string) {
    if (to === w.localDate) return;
    const r = await call<{ workingRevision: number; previousDate: string; published: boolean }>(api(`${w.id}/move`), { expectedRevision: w.workingRevision, localDate: to });
    if (!r) return;
    router.refresh();
    offerUndo({
      text: `« ${w.title} » déplacée au ${day(to)}${r.published ? ` · à republier pour que ${first} la voie` : ''}${flagNote(to)}`,
      run: async () => Boolean(await call(api(`${w.id}/move`), { expectedRevision: r.workingRevision, localDate: r.previousDate })),
      // Publiée et sans autre changement en attente : republier d’un toucher, et l’élève voit la nouvelle date (D-221).
      publish: r.published && w.status === 'published' ? async () => {
        if (!(await call(`/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: [{ id: w.id, revision: r.workingRevision }] }))) return;
        router.refresh();
        offerUndo({ text: `Publiée : ${first} voit « ${w.title} » le ${day(to)}` });
      } : undefined,
    });
  }

  async function copyTo(c: Clip, to: string) {
    const r = await call<{ id: string; athleteId: string }>(`/api/v1/workspaces/${wid}/athletes/${c.aid}/workouts/${c.id}/copy`, { localDate: to, athleteId: aid });
    if (!r) return;
    router.refresh();
    offerUndo({
      text: `« ${c.title} » copiée au ${day(to)}, en brouillon${flagNote(to)}`,
      run: async () => Boolean(await call(`/api/v1/workspaces/${wid}/athletes/${r.athleteId}/workouts/${r.id}/discard`, { expectedRevision: 1 })),
    });
  }

  async function discard(w: CoachWorkoutCard) {
    const r = await call<{ workingRevision: number }>(api(`${w.id}/discard`), { expectedRevision: w.workingRevision });
    if (!r) return;
    router.refresh();
    offerUndo({ text: `Brouillon « ${w.title} » retiré`, run: async () => Boolean(await call(api(`${w.id}/restore`), { expectedRevision: r.workingRevision })) });
  }

  function takeClip(w: CoachWorkoutCard) {
    const c: Clip = { wid, aid, id: w.id, title: w.title };
    try { sessionStorage.setItem(CLIP, JSON.stringify(c)); } catch { /* commodité seulement */ }
    setClip(c);
  }
  function dropClip() {
    try { sessionStorage.removeItem(CLIP); } catch { /* commodité seulement */ }
    setClip(null);
  }

  async function runUndo() {
    const u = undo;
    if (!u?.run) return;
    setUndo(null);
    if (await u.run()) router.refresh();
  }

  // Raccourcis : ⌘C / Ctrl+C sur une séance, ⌘V / Ctrl+V dans un jour, ⌘Z / Ctrl+Z pour annuler le dernier geste.
  function onKeyDown(e: React.KeyboardEvent<HTMLOListElement>) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const k = e.key.toLowerCase();
    const el = document.activeElement as HTMLElement | null;
    if (k === 'c') {
      const id = el?.closest<HTMLElement>('[data-workout]')?.dataset.workout;
      const w = workouts.find((x) => x.id === id);
      if (w && !w.canceled && !window.getSelection()?.toString()) { e.preventDefault(); takeClip(w); }
    } else if (k === 'v' && clip) {
      const d = el?.closest<HTMLElement>('[data-day]')?.dataset.day;
      if (d) { e.preventDefault(); void copyTo(clip, d); }
    } else if (k === 'z' && undo?.run) {
      e.preventDefault(); void runUndo();
    }
  }

  const movable = (w: CoachWorkoutCard) => !w.canceled && !w.feedback;
  const latest = useRef({ workouts, busy, move, copyTo });
  latest.current = { workouts, busy, move, copyTo };

  /** Lâcher : Option (Mac) ou Alt / Ctrl (Windows), ou séance déjà renseignée : copier ; sinon déplacer. */
  const drop = useCallback((id: string, d: string | null, copyKey: boolean) => {
    const { workouts: ws, move: mv, copyTo: cp } = latest.current;
    const w = ws.find((x) => x.id === id);
    if (!w || !d) return;
    const what = dropAction({ localDate: w.localDate, canceled: w.canceled, done: Boolean(w.feedback) }, d, copyKey);
    if (what === 'move') void mv(w, d);
    else if (what === 'copy') void cp({ wid, aid, id: w.id, title: w.title }, d);
  }, [wid, aid]);

  const endDrag = useCallback(() => {
    if (hold.current) { clearTimeout(hold.current); hold.current = null; }
    dragRef.current = null;
    setDrag(null);
  }, []);

  function onCardPointerDown(e: ReactPointerEvent<HTMLLIElement>, w: CoachWorkoutCard) {
    if (w.canceled || latest.current.busy || dragRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-no-drag]')) return;
    const touch = e.pointerType !== 'mouse';
    dragRef.current = { id: w.id, label: w.title, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, touch, active: false, over: null };
    if (touch) {
      hold.current = setTimeout(() => {
        const d = dragRef.current;
        if (!d) return;
        d.active = true;
        d.over = w.localDate;
        try { navigator.vibrate?.(12); } catch { /* sans vibreur */ }
        setDrag({ ...d });
      }, HOLD_MS);
    }
  }

  // Écoutes posées une fois : elles ne font rien tant qu’aucune séance n’est tenue.
  useEffect(() => {
    const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day ?? null;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.active) {
        const far = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
        // Au doigt, bouger avant la fin de l’appui, c’est faire défiler : on lâche la séance.
        if (d.touch) { if (far > 10) endDrag(); return; }
        if (far < 5) return;
        d.active = true;
      }
      d.over = dayAt(e.clientX, e.clientY);
      setDrag({ ...d });
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const done = d.active;
      endDrag();
      if (!done) return;
      swallowClick.current = true;
      setTimeout(() => { swallowClick.current = false; }, 0);
      drop(d.id, dayAt(e.clientX, e.clientY) ?? d.over, e.altKey || e.ctrlKey);
    };
    const onCancel = () => { if (dragRef.current) endDrag(); };
    // Pendant le glisser au doigt, la page ne défile pas d’elle-même (c’est nous qui la faisons défiler près des bords).
    const onTouchMove = (e: TouchEvent) => { if (dragRef.current?.active) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && dragRef.current) endDrag(); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKey);
      if (hold.current) clearTimeout(hold.current);
    };
  }, [drop, endDrag]);

  // Près du haut ou du bas de l’écran, la page défile pour atteindre les autres jours (téléphone : jours empilés).
  const active = Boolean(drag?.active);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => {
      const d = dragRef.current;
      if (!d?.active) return;
      const edge = 72, h = window.innerHeight;
      const v = d.y < edge ? -Math.ceil((edge - d.y) / 6) : d.y > h - edge ? Math.ceil((d.y - (h - edge)) / 6) : 0;
      if (v) {
        window.scrollBy(0, v);
        const over = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>('[data-day]')?.dataset.day ?? null;
        if (over !== d.over) { d.over = over; setDrag({ ...d }); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return (
    <>
      {clip ? (
        <Banner tone="coach" title={`« ${clip.title} » est copiée`}
          action={<Button size="sm" variant="ghost" icon="close" onClick={dropClip}>Terminer</Button>}>
          Touche « Coller ici » sous un jour, ou change de semaine ou d’élève pour la coller ailleurs. Elle arrive en brouillon.
        </Banner>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <ol className={cx(s.week, drag?.active && s.sorting)} onKeyDown={onKeyDown} aria-busy={busy || undefined}>
        {days.map((d) => {
          const items = workouts.filter((w) => w.localDate === d);
          const dayRaces = races.filter((r) => r.localDate === d);
          return (
            <li key={d} data-day={d} data-flagged={flags.has(d) || undefined} className={cx(s.day, d === today && s.today, d < today && s.past, flags.has(d) && s.flagged, drag?.active && drag.over === d && s.dropTarget)} aria-current={d === today ? 'date' : undefined}>
              <h3 className={s.dayHead}><span>{formatWeekday(d)}</span> <strong>{dayOfMonth(d)}</strong>{d === today ? <span className="ds-visually-hidden"> (aujourd’hui)</span> : null}</h3>
              {flags.has(d) ? <span className={s.flag} title={`${first} a signalé ce jour, sans dire pourquoi`}><Icon name="flag" size={14} />{DAY_FLAG_LABEL}</span> : null}
              {dayRaces.map((r) => (
                <Link key={r.id} className={s.race} href={`/coach/${wid}/athletes/${aid}?onglet=progression#goals`} draggable={false}
                  aria-label={`Course : ${r.title}, ${SPORT_LABELS[r.sport]}${r.achieved ? ', atteinte' : ''}`}>
                  <span className={s.raceTag}><Icon name="flag" size={14} />{r.achieved ? 'Course · atteinte' : 'Course'}</span>
                  <span className={s.cardTitle}>{r.title}</span>
                </Link>
              ))}
              {items.length ? (
                <ul className={s.cards}>
                  {items.map((w) => (
                    <li key={w.id} data-workout={w.id} data-grab={w.canceled ? undefined : ''} className={cx(s.cardWrap, drag?.active && drag.id === w.id && s.dragging)}
                      onPointerDown={(e) => onCardPointerDown(e, w)}
                      onContextMenu={(e) => { if (dragRef.current?.touch) e.preventDefault(); }}
                      onClickCapture={(e) => { if (swallowClick.current) { e.preventDefault(); e.stopPropagation(); } }}>
                      <Link className={cx(s.card, s[w.status], w.canceled && s.canceled)} href={`${base}/${w.id}`} draggable={false}>
                        <span className={s.cardTitle}>{w.title}</span>
                        <span className={s.cardMeta}>{[SPORT_LABELS[w.sport], formatDuration(w.durationSeconds)].filter(Boolean).join(' · ')}</span>
                        <span className={s.badges}>
                          {w.canceled
                            ? <Badge tone="danger">{w.status === 'published' ? 'Annulée' : 'Annulée · à republier'}</Badge>
                            : w.addedByAthlete ? <Badge tone="info">Ajoutée par l’élève</Badge>
                              : <Badge tone={STATUS_TONE[w.status]}>{WORKOUT_STATUS_LABELS[w.status]}</Badge>}
                          {flags.has(d) && !w.canceled ? <Badge tone="signal">Jour signalé</Badge> : null}
                          {w.feedback ? <Badge tone={w.feedback.reviewed ? 'neutral' : 'signal'} dot={!w.feedback.reviewed}>{RESULT_STATE_LABELS[w.feedback.state]}{w.feedback.reviewed ? ' · traité' : ' · à traiter'}</Badge> : null}
                        </span>
                      </Link>
                      {w.canceled ? null : (
                        <span className={s.cardMenu} data-no-drag="">
                          <Popover label={`Gestes pour « ${w.title} »`} icon="more" iconOnly>
                            {(close) => <CardMenu w={w} days={days} movable={movable(w)} close={close} busy={busy}
                              onMove={(to) => void move(w, to)} onCopy={() => takeClip(w)} onDiscard={() => void discard(w)} />}
                          </Popover>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : dayRaces.length ? null : <p className={s.rest}>Rien de prévu</p>}
              {clip ? (
                <button type="button" className={s.paste} disabled={busy} onClick={() => void copyTo(clip, d)}
                  aria-label={`Coller « ${clip.title} » le ${day(d)}`}><Icon name="copy" size={16} />Coller ici</button>
              ) : null}
              <Link className={s.add} href={`${base}/new?date=${d}`} aria-label={`Ajouter une séance le ${day(d)}`} data-tour={d === tourDay ? 'day-add' : undefined}>
                <Icon name="plus" size={16} />Ajouter
              </Link>
            </li>
          );
        })}
      </ol>
      <Text size="sm" muted className="ds-hide-narrow">Glisse une séance sur un autre jour pour la déplacer ; avec Option (Alt), tu la copies. ⌘Z (Ctrl+Z) annule le dernier geste.</Text>
      <Text size="sm" muted className={s.narrowHint}>Pour déplacer une séance : appuie un instant dessus, puis glisse-la sur un autre jour. Ou ⋯ › « Déplacer au… ».</Text>
      {drag?.active ? <div className={s.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.label}</div> : null}
      {undo ? (
        <Toast action={undo.run ? { label: 'Annuler', onClick: () => void runUndo() } : undefined}
          extra={undo.publish ? { label: 'Publier', onClick: () => { const pub = undo.publish!; setUndo(null); void pub(); } } : undefined}>{undo.text}</Toast>
      ) : null}
    </>
  );
}

/** Menu d’une séance : déplacer à une date, copier pour la coller ailleurs, retirer un brouillon jamais publié. */
function CardMenu({ w, days, movable, close, busy, onMove, onCopy, onDiscard }: {
  w: CoachWorkoutCard; days: string[]; movable: boolean; close: () => void; busy: boolean;
  onMove: (to: string) => void; onCopy: () => void; onDiscard: () => void;
}) {
  const [moving, setMoving] = useState<false | 'days' | 'date'>(false);
  const [to, setTo] = useState(days.find((d) => d > w.localDate) ?? w.localDate);
  if (moving === 'days') {
    // D-221 : les autres jours de la semaine en un toucher ; une autre semaine par la date.
    return (
      <div className={s.menuForm} role="group" aria-label={`Déplacer « ${w.title} » au`}>
        <Text as="span" size="sm" strong>Déplacer au</Text>
        {otherDays(days, w.localDate).map((d) => (
          <MenuItem key={d} disabled={busy} onClick={() => { close(); setMoving(false); onMove(d); }}>{formatWeekday(d)} {formatShortDate(d)}</MenuItem>
        ))}
        <MenuItem icon="calendar" onClick={() => setMoving('date')}>Autre date…</MenuItem>
        <Button size="sm" variant="ghost" onClick={() => setMoving(false)}>Retour</Button>
      </div>
    );
  }
  if (moving === 'date') {
    return (
      <form className={s.menuForm} onSubmit={(e) => { e.preventDefault(); close(); setMoving(false); onMove(to); }}>
        <label htmlFor={`mv-${w.id}`}><Text as="span" size="sm" strong>Déplacer au</Text></label>
        <Input id={`mv-${w.id}`} type="date" value={to} onChange={(e) => setTo(e.target.value)} required />
        <Button type="submit" size="sm" variant="primary" disabled={busy || !to || to === w.localDate}>Déplacer</Button>
        <Button size="sm" variant="ghost" onClick={() => setMoving('days')}>Retour</Button>
      </form>
    );
  }
  return (
    <>
      {movable ? <MenuItem icon="calendar" onClick={() => setMoving('days')}>Déplacer au…</MenuItem> : null}
      <MenuItem icon="copy" onClick={() => { close(); onCopy(); }}>Copier (pour coller ailleurs)</MenuItem>
      {w.status === 'draft' && w.publishedRevision === null && !w.feedback
        ? <MenuItem icon="trash" tone="danger" disabled={busy} onClick={() => { close(); onDiscard(); }}>Retirer le brouillon</MenuItem> : null}
      {!movable ? <Text as="p" size="sm" muted>{w.feedback ? 'Déjà renseignée par l’élève : elle reste à sa date.' : ''}</Text> : null}
    </>
  );
}
