'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from './cx';
import s from './activity-bars.module.css';

/**
 * D-220 · Barres par semaine qui remplissent la largeur (4, 13 ou 52 colonnes), façon Strava : une seule série,
 * la semaine choisie en couleur pleine, les autres en teinte. On touche ou on glisse le doigt pour choisir une
 * semaine ; au clavier, flèches, Début et Fin (c’est un curseur pour les lecteurs d’écran). Le détail s’affiche
 * hors du graphique, jamais dans la seule couleur ; le tableau équivalent est proposé à côté.
 */
export function ActivityBars({ values, labels, ticks, tickLabel, selected, onSelect, label, valueText, height }: {
  values: number[];
  /** Étiquette sous la colonne, ou null pour ne rien écrire (une étiquette tous les n colonnes). */
  labels: (string | null)[];
  ticks: number[];
  tickLabel: (v: number) => string;
  selected: number;
  onSelect: (i: number) => void;
  label: string;
  valueText: (i: number) => string;
  /** Hauteur du graphique en px (168 par défaut ; plus petit pour un aperçu). */
  height?: number;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const top = ticks.at(-1) || 1;
  const n = values.length;
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = plot.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)));
    if (i !== selected) onSelect(i);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? selected - 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? selected + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    onSelect(Math.max(0, Math.min(n - 1, next)));
  };
  const dense = n > 20;
  return (
    <div className={s.chart}>
      <div className={s.body}>
        <div
          ref={plot}
          className={s.plot}
          style={height ? { height } : undefined}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={selected + 1}
          aria-valuetext={valueText(selected)}
          onKeyDown={key}
          onPointerDown={pick}
          onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); }}
        >
          {ticks.map((t) => <span key={t} className={cx(s.grid, t === 0 && s.base)} style={{ bottom: `${(t / top) * 100}%` }} aria-hidden="true" />)}
          <div className={cx(s.cols, dense && s.dense)} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">
            {values.map((v, i) => (
              <span key={i} className={cx(s.col, i === selected && s.on)}>
                {v > 0 ? <span className={s.bar} style={{ height: `max(3px, ${(v / top) * 100}%)` }} /> : null}
              </span>
            ))}
          </div>
        </div>
        <div className={s.ticks} aria-hidden="true" style={height ? { height } : undefined}>
          {ticks.map((t) => <span key={t} className={s.tick} style={{ bottom: `${(t / top) * 100}%` }}>{tickLabel(t)}</span>)}
        </div>
      </div>
      <div className={s.labels} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">
        {labels.map((l, i) => <span key={i} className={cx(s.label, i === selected && s.labelOn)}>{l ?? ''}</span>)}
      </div>
    </div>
  );
}
