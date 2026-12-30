'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DAY_FLAG_LABEL, dayOfMonth, distanceShort, dropAction, otherDays, formatDuration, formatShortDate, formatWeekday, RESULT_STATE_LABELS, SPORT_LABELS, WORKOUT_STATUS_LABELS, type Sport } from '@coachos/domain';
import type { CoachWorkoutCard, RaceCard } from '@/server/repo/coach';
import { mutate, newKey } from '@/components/api-client';
import { useDayDrag } from '@/design/use-day-drag';
import { Badge, Banner, Button, Icon, Input, MenuItem, Popover, Text, Toast, ZoneStrip, type Tone, type ZoneLevel } from '@/design';
import { cx } from '@/design/cx';
import s from './calendar.module.css';

const STATUS_TONE: Record<CoachWorkoutCard['status'], Tone> = { draft: 'neutral', published: 'success', changed: 'warning' };
const CLIP = 'coachos:calendar-clip';
const UNDO_MS = 10_000;

/** Séance copiée, gardée dans l’onglet : on peut la coller un autre jour, une autre semaine ou chez un autre élève. */
interface Clip { wid: string; aid: string; id: string; title: string }
interface Undo { text: string; run?: () => Promise<boolean>; publish?: () => Promise<void> }

const day = (d: string) => `${formatWeekday(d).toLowerCase()} ${formatShortDate(d)}`;
const readClip = (wid: string): Clip | null => {
  try { const c = JSON.parse(sessionStorage.getItem(CLIP) ?? 'null') as Clip | null; return c && c.wid === wid ? c : null; } catch { return null; }
};

/**
 * Semaine d’un élève (X18, refonte Chrono D-146), gestes du calendrier (D-158) : glisser une séance sur un autre jour pour
 * la déplacer (Option ou Alt : la copier) ; menu de chaque séance (déplacer, copier, supprimer) ; « Coller ici »
 * sur chaque jour tant qu’une séance est copiée, même dans une autre semaine ou chez un autre élève ; « Annuler » pendant
 * 10 secondes (aussi ⌘Z / Ctrl+Z). Clavier : ⌘C / Ctrl+C sur une séance la copie, ⌘V / Ctrl+V la colle au jour où l’on est.
 * Rien n’est publié : une séance publiée déplacée attend ta republication (« Publier » dans le message qui suit, D-221).
 * D-221 : le glisser marche au doigt (appuyer un instant, puis glisser ; la page défile près des bords) et « Déplacer au… »
 * propose les autres jours de la semaine en un toucher.
 * D-269 : ⋯ › « Publier pour … » publie une séance seule (brouillon ou modification), après confirmation.
 */
export function WeekGrid({ wid, aid, first, days, workouts, today, tourDay, flagged = [], sport = null, races = [], joined = true }: {
  wid: string; aid: string; first: string; joined?: boolean; days: string[]; workouts: CoachWorkoutCard[]; today: string; tourDay: string;
  /** D-213 : jours « Pas de grosse séance » signalés par l’élève, sans raison. */
  flagged?: string[];
  /** D-257 : courses de l’élève (objectifs datés), montrées sur leur jour. */
  races?: RaceCard[];
  /** Son sport habituel : seul un autre sport est écrit sur la carte. */
  sport?: Sport | null;
}) {
  const router = useRouter();
  const base = `/coach/${wid}/athletes/${aid}/workouts`;
  const api = (rest: string) => `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${rest}`;
  const [clip, setClip] = useState<Clip | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flags = new Set(flagged);
  // Visite guidée : la carte montrée est de préférence une séance déjà faite (elle porte le réalisé).
  const tourCard = (workouts.find((w) => w.feedback && !w.canceled) ?? workouts.find((w) => !w.canceled))?.id;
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

  /** D-269 : une séance seule, l’élève prévenu comme pour une publication de la semaine. */
  async function publishOne(w: CoachWorkoutCard) {
    const r = await call(`/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: [{ id: w.id, revision: w.workingRevision }] });
    router.refresh();
    if (r) offerUndo({ text: `Publiée : ${first} voit « ${w.title} » le ${day(w.localDate)}` });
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

  /** Décision 2026-12-13-supprimer-seance : brouillon retiré sans bruit ; séance publiée supprimée et l’élève prévenu. */
  async function discard(w: CoachWorkoutCard) {
    const r = await call<{ workingRevision: number; published?: boolean }>(api(`${w.id}/discard`), { expectedRevision: w.workingRevision });
    if (!r) return;
    router.refresh();
    offerUndo({
      text: r.published ? `« ${w.title} » supprimée · ${first} est prévenu·e` : `« ${w.title} » supprimée`,
      run: async () => Boolean(await call(api(`${w.id}/restore`), { expectedRevision: r.workingRevision })),
    });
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

  // D-221 : glisser à la souris ou au doigt, mécanique commune avec la semaine de l’élève (D-258).
  const { drag, start: startDrag, onClickCapture, onContextMenu } = useDayDrag(drop);

  function onCardPointerDown(e: ReactPointerEvent<HTMLLIElement>, w: CoachWorkoutCard) {
    if (w.canceled || latest.current.busy) return;
    startDrag(e, w.id, w.title, w.localDate);
  }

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
            <li key={d} data-day={d} data-flagged={flags.has(d) || undefined} data-empty={items.length || dayRaces.length ? undefined : ''} className={cx(s.day, d === today && s.today, d < today && s.past, flags.has(d) && s.flagged, drag?.active && drag.over === d && s.dropTarget)} aria-current={d === today ? 'date' : undefined}>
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
                    <li key={w.id} data-workout={w.id} data-tour={w.id === tourCard ? 'week-card' : undefined} data-grab={w.canceled ? undefined : ''} className={cx(s.cardWrap, drag?.active && drag.id === w.id && s.dragging)}
                      onPointerDown={(e) => onCardPointerDown(e, w)}
                      onContextMenu={onContextMenu} onClickCapture={onClickCapture}>
                      <Link className={cx(s.card, s[w.status], w.canceled && s.canceled)} href={`${base}/${w.id}`} draggable={false}>
                        <span className={s.cardTime}>{w.minutes ? formatDuration(w.minutes * 60) : SPORT_LABELS[w.sport]}</span>
                        <span className={s.cardTitle}>{w.title}</span>
                        {w.minutes && w.sport !== sport ? <span className={s.cardMeta}>{SPORT_LABELS[w.sport]}</span> : null}
                        {w.profile.length && !w.canceled ? <CardZones profile={w.profile} /> : null}
                        <CardState w={w} />
                      </Link>
                      {w.canceled ? null : (
                        <span className={s.cardMenu} data-no-drag="">
                          <Popover label={`Gestes pour « ${w.title} »`} icon="more" iconOnly>
                            {(close) => <CardMenu w={w} first={first} joined={joined} days={days} movable={movable(w)} close={close} busy={busy}
                              onMove={(to) => void move(w, to)} onCopy={() => takeClip(w)} onDiscard={() => void discard(w)} onPublish={() => void publishOne(w)} />}
                          </Popover>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : dayRaces.length ? null : <p className="ds-visually-hidden">Rien de prévu</p>}
              {clip ? (
                <button type="button" className={s.paste} disabled={busy} onClick={() => void copyTo(clip, d)}
                  aria-label={`Coller « ${clip.title} » le ${day(d)}`}><Icon name="copy" size={16} />Coller ici</button>
              ) : null}
              <Link className={s.add} href={`${base}/new?date=${d}&from=semaine`} title="Ajouter une séance" aria-label={`Ajouter une séance le ${day(d)}`} data-tour={d === tourDay ? 'day-add' : undefined}>
                <Icon name="plus" size={18} />
              </Link>
            </li>
          );
        })}
      </ol>
      {drag?.active ? <div className={s.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.label}</div> : null}
      {undo ? (
        <Toast action={undo.run ? { label: 'Annuler', onClick: () => void runUndo() } : undefined}
          extra={undo.publish ? { label: 'Publier', onClick: () => { const pub = undo.publish!; setUndo(null); void pub(); } } : undefined}>{undo.text}</Toast>
      ) : null}
    </>
  );
}

/** Bande de zones du déroulé : où est l’effort, d’un coup d’œil. */
function CardZones({ profile }: { profile: CoachWorkoutCard['profile'] }) {
  const top = Math.max(...profile.map(([z]) => z));
  return <ZoneStrip height={20} profile title={`Intensité : jusqu’en Z${top}`} segments={profile.map(([zone, seconds]) => ({ zone: zone as ZoneLevel, seconds }))} />;
}

const DONE_ICON = { completed: 'check', partial: 'half', postponed: 'arrowRight', missed: 'close' } as const;

/**
 * Où en est la séance, en un seul état, le plus utile : ce que l’élève a fait, sinon ce qui attend le coach, sinon « Vue ».
 * « Publiée » est le cas normal : dit aux lecteurs d’écran, pas écrit sur chaque carte.
 */
function CardState({ w }: { w: CoachWorkoutCard }) {
  if (w.canceled) return <span className={s.badges}><Badge tone="danger">{w.status === 'published' ? 'Annulée' : 'Annulée · à republier'}</Badge></span>;
  const f = w.feedback;
  const done = f ? [RESULT_STATE_LABELS[f.state], f.doneSeconds ? formatDuration(f.doneSeconds) : null, f.doneMeters ? distanceShort(f.doneMeters) : null].filter(Boolean).join(' · ') : null;
  return (
    <>
      {f ? <span className={s.cardDone} data-state={f.state}><Icon name={DONE_ICON[f.state]} size={14} />{done}</span> : null}
      <span className={s.badges}>
        {f && !f.reviewed ? <Badge tone="signal" dot>À traiter</Badge> : null}
        {w.addedByAthlete ? <Badge tone="info">Hors programme</Badge>
          : w.movedByAthlete ? <Badge tone="info">Déplacée par l’élève</Badge>
          : w.status !== 'published' ? <Badge tone={STATUS_TONE[w.status]}>{WORKOUT_STATUS_LABELS[w.status]}</Badge>
          : <span className="ds-visually-hidden">Publiée</span>}
        {/* Décision 2026-12-08-vue-par-eleve : ouverte par l’élève, tant qu’il n’a pas encore fait son retour. */}
        {w.seen && !f && !w.addedByAthlete ? <span className={s.seen}>Vue<span className="ds-visually-hidden"> par l’élève</span></span> : null}
      </span>
    </>
  );
}

/** Menu d’une séance : la publier (D-269), déplacer à une date, copier pour la coller ailleurs, la supprimer (décision 2026-12-13-supprimer-seance). */
function CardMenu({ w, first, joined, days, movable, close, busy, onMove, onCopy, onDiscard, onPublish }: {
  w: CoachWorkoutCard; first: string; joined: boolean; days: string[]; movable: boolean; close: () => void; busy: boolean;
  onMove: (to: string) => void; onCopy: () => void; onDiscard: () => void; onPublish: () => void;
}) {
  const [moving, setMoving] = useState<false | 'days' | 'date' | 'publish' | 'delete'>(false);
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
  if (moving === 'publish') {
    // D-269 : geste explicite, comme à la page de la séance : quoi, pour qui, quel jour.
    return (
      <div className={s.menuForm} role="group" aria-label={`Publier « ${w.title} »`}>
        <Text as="p" size="sm" strong>{w.status === 'changed' ? 'Publier la modification de' : 'Publier'} « {w.title} » pour {first}, le {day(w.localDate)} ?</Text>
        <Text as="p" size="sm" muted>{joined ? `${first} la voit tout de suite, avec une notification.` : `${first} y aura accès en rejoignant ton espace.`}</Text>
        <Button size="sm" variant="primary" icon="send" disabled={busy} onClick={() => { close(); setMoving(false); onPublish(); }}>Publier</Button>
        <Button size="sm" variant="ghost" onClick={() => setMoving(false)}>Retour</Button>
      </div>
    );
  }
  if (moving === 'delete') {
    // Décision 2026-12-13-supprimer-seance : l’élève voit déjà cette séance, la supprimer le prévient.
    return (
      <div className={s.menuForm} role="group" aria-label={`Supprimer « ${w.title} »`}
        ref={(el) => { el?.scrollIntoView?.({ block: 'center' }); }}>
        <Text as="p" size="sm" strong>Supprimer « {w.title} » du {day(w.localDate)} ?</Text>
        <Text as="p" size="sm" muted>{first} la voit déjà : elle passera en « Annulée », avec une notification. Tu pourras annuler juste après.</Text>
        <Button size="sm" variant="danger" icon="trash" disabled={busy} onClick={() => { close(); setMoving(false); onDiscard(); }}>Supprimer</Button>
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
      {w.status !== 'published' ? <MenuItem icon="send" disabled={busy} onClick={() => setMoving('publish')}>Publier pour {first}…</MenuItem> : null}
      {movable ? <MenuItem icon="calendar" onClick={() => setMoving('days')}>Déplacer au…</MenuItem> : null}
      <MenuItem icon="copy" onClick={() => { close(); onCopy(); }}>Copier (pour coller ailleurs)</MenuItem>
      {w.feedback ? null : w.publishedRevision === null
        ? <MenuItem icon="trash" tone="danger" disabled={busy} onClick={() => { close(); onDiscard(); }}>Supprimer</MenuItem>
        : <MenuItem icon="trash" tone="danger" disabled={busy} onClick={() => setMoving('delete')}>Supprimer…</MenuItem>}
      {!movable ? <Text as="p" size="sm" muted>{w.feedback ? 'Déjà renseignée par l’élève : elle reste à sa date et dans son historique.' : ''}</Text> : null}
    </>
  );
}
