'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { MenuItem, Popover } from './popover';
import { useDayDrag } from './use-day-drag';
import { ZoneChip, type ZoneLevel } from './zones';
import { Badge } from './core';
import { Icon } from './icons';
import s from './calendar.module.css';
import z from './zones.module.css';

/** Onglets segmentés par liens (Semaine / Mois). */
export function SegmentedLinks({ label, items }: { label: string; items: { href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className={s.segmented}>
      {items.map((i) => <Link key={i.href} href={i.href} className={s.segment} aria-current={i.current ? 'page' : undefined}>{i.label}</Link>)}
    </nav>
  );
}

/** `tag` remplace « Zn » quand la séance n’a pas d’intensité (renforcement : « Force »). */
export interface CalendarItem { id: string; href: string; title: string; zone: number; tag?: string; meta?: string; done?: boolean; canceled?: boolean;
  /** D-258 : peut changer de jour (glisser, ou « Changer de jour »). */
  movable?: boolean; note?: string }
export interface CalendarDay { date: string; name: string; num: string; today?: boolean; out?: boolean; href?: string; items: CalendarItem[];
  /** Décision 2026-12-10-seance-libre-rapide : un jour de repos passé ou du jour, « Ajouter » ce qui a été fait. */
  addHref?: string }

const zoneLevel = (n: number) => Math.max(0, Math.min(7, n)) as ZoneLevel;

/**
 * Semaine jour par jour, jours de repos compris : le rythme se lit d’un coup d’œil. D-258 : avec `onMove`, une séance
 * `movable` se glisse sur un autre jour (souris, ou au doigt après un appui d’un instant) ou passe par « Changer de jour ».
 */
export function WeekDays({ days, label, onMove }: { days: CalendarDay[]; label: string; onMove?: (id: string, to: string) => void }) {
  const { drag, start, onClickCapture, onContextMenu } = useDayDrag((id, to) => {
    const from = days.find((d) => d.items.some((i) => i.id === id))?.date;
    if (to && from && to !== from) onMove?.(id, to);
  });
  const sorting = Boolean(drag?.active);
  return (
    <>
      <ol className={cx(s.days, sorting && s.sorting)} aria-label={label}>
        {days.map((d) => (
          <li key={d.date} data-day={d.date} className={cx(s.day, d.today && s.dayToday, sorting && drag!.over === d.date && s.dropTarget)} aria-current={d.today ? 'date' : undefined}>
            <span className={s.date}><span className={s.dateName}>{d.name}</span><span className={s.dateNum}>{d.num}</span></span>
            {d.items.length ? (
              <span className={s.items}>
                {d.items.map((i) => {
                  const movable = Boolean(onMove && i.movable);
                  const link: ReactNode = (
                    <Link href={i.href} className={cx(s.item, i.canceled && s.canceled)} draggable={movable ? false : undefined}>
                      {/* Petits nettoyages (2026-12-09) : sans zone ni étiquette, pas de pastille « — » vide. */}
                      {i.zone ? <span className={s.lead}><ZoneChip zone={zoneLevel(i.zone)} /></span> : i.tag ? <span className={s.lead}><span className={s.tag}>{i.tag}</span></span> : null}
                      <span className={s.itemText}><span className={s.itemTitle}>{i.title}</span>{i.meta ? <span className={s.itemMeta}>{i.meta}</span> : null}{i.note ? <span className={s.itemMeta}>{i.note}</span> : null}</span>
                      {i.canceled ? <Badge tone="warning">Annulée</Badge> : i.done ? <Badge tone="success" dot>Faite</Badge> : null}
                    </Link>
                  );
                  if (!movable) return <span key={i.id} className={s.itemRow}>{link}</span>;
                  return (
                    <span key={i.id} className={cx(s.itemRow, s.grab, sorting && drag!.id === i.id && s.dragging)}
                      onPointerDown={(e) => start(e, i.id, i.title, d.date)} onClickCapture={onClickCapture} onContextMenu={onContextMenu}>
                      {link}
                      <span data-no-drag="">
                        <Popover label={`Changer de jour : ${i.title}`} icon="calendar" iconOnly>
                          {(close) => days.filter((o) => o.date !== d.date).map((o) => (
                            <MenuItem key={o.date} onClick={() => { close(); onMove!(i.id, o.date); }}>{o.name} {o.num}</MenuItem>
                          ))}
                        </Popover>
                      </span>
                    </span>
                  );
                })}
              </span>
            ) : d.addHref ? (
              <span className={s.restRow}>
                <span className={s.rest}>Repos</span>
                <Link href={d.addHref} className={s.addDay} aria-label={`Ajouter une séance faite, ${d.name} ${d.num}`}><Icon name="plus" size={16} />Ajouter</Link>
              </span>
            ) : <span className={s.rest}>Repos</span>}
          </li>
        ))}
      </ol>
      {sorting ? <div className={s.ghost} style={{ left: drag!.x, top: drag!.y }} aria-hidden="true">{drag!.label}</div> : null}
    </>
  );
}

/** Mois en grille : une pastille par séance (couleur de sa zone), un total par semaine. */
export function MonthGrid({ weeks, label, dayNames }: { weeks: { days: CalendarDay[]; total: { main: string; sub: string } }[]; label: string; dayNames: string[] }) {
  return (
    <section className={s.month} aria-label={label}>
      <div className={s.monthHead} aria-hidden="true">{dayNames.map((n) => <span key={n}>{n}</span>)}<span>Total</span></div>
      {weeks.map((w, k) => (
        <div key={k} className={s.monthWeek}>
          {w.days.map((d) => {
            const desc = `${d.name} ${d.num}${d.items.length ? ` : ${d.items.map((i) => `${i.title}${i.done ? ' (faite)' : i.canceled ? ' (annulée)' : ''}`).join(', ')}` : ', repos'}`;
            return (
              <Link key={d.date} href={d.href ?? '#'} aria-label={desc} className={cx(s.cell, d.out && s.cellOut, d.today && s.cellToday)} aria-current={d.today ? 'date' : undefined}>
                <span className={s.cellNum}>{d.num}</span>
                <span className={s.dots} aria-hidden="true">
                  {d.items.map((i) => <span key={i.id} className={cx(s.dot, i.zone ? z[`z${zoneLevel(i.zone)}`] : s.dotFree, i.done && s.dotDone, i.canceled && s.dotCanceled)} />)}
                </span>
                <span className={s.cellTitles} aria-hidden="true">{d.items.map((i) => <span key={i.id}>{i.title}</span>)}</span>
              </Link>
            );
          })}
          <div className={s.total}>{w.total.main ? <span className={s.totalMain}>{w.total.main}</span> : null}<span className={s.totalSub}>{w.total.sub}</span></div>
        </div>
      ))}
    </section>
  );
}
