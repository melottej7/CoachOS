'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

/** Élément tenu (souris ou doigt) ; `over` : jour (`data-day`) sous le pointeur. */
export interface DayDrag { id: string; label: string; sx: number; sy: number; x: number; y: number; touch: boolean; active: boolean; over: string | null }
const HOLD_MS = 300;

const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day ?? null;

/**
 * D-221, repris pour l’élève (D-258) · Glisser un élément d’un jour à l’autre. Souris : il part après 5 px. Doigt : après un
 * appui d’un instant (un balayage fait défiler la page) ; pendant le glisser la page ne défile plus d’elle-même, sauf près
 * des bords. Échap annule. Les jours portent `data-day` ; un élément marqué `data-no-drag` (menu) ne démarre rien.
 * `onDrop(id, jour, copie)` : copie = Option, Alt ou Ctrl tenu au lâcher.
 */
export function useDayDrag(onDrop: (id: string, day: string | null, copyKey: boolean) => void) {
  const [drag, setDrag] = useState<DayDrag | null>(null);
  const ref = useRef<DayDrag | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swallow = useRef(false);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;

  const end = useCallback(() => {
    if (hold.current) { clearTimeout(hold.current); hold.current = null; }
    ref.current = null;
    setDrag(null);
  }, []);

  /** À poser sur `onPointerDown` de l’élément ; `from` : son jour. */
  const start = useCallback((e: ReactPointerEvent<HTMLElement>, id: string, label: string, from: string) => {
    if (ref.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-no-drag]')) return;
    const touch = e.pointerType !== 'mouse';
    ref.current = { id, label, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, touch, active: false, over: null };
    if (touch) {
      hold.current = setTimeout(() => {
        const d = ref.current;
        if (!d) return;
        d.active = true;
        d.over = from;
        try { navigator.vibrate?.(12); } catch { /* sans vibreur */ }
        setDrag({ ...d });
      }, HOLD_MS);
    }
  }, []);

  // Écoutes posées une fois : elles ne font rien tant qu’aucun élément n’est tenu.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = ref.current;
      if (!d) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.active) {
        const far = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
        // Au doigt, bouger avant la fin de l’appui, c’est faire défiler : on lâche l’élément.
        if (d.touch) { if (far > 10) end(); return; }
        if (far < 5) return;
        d.active = true;
      }
      d.over = dayAt(e.clientX, e.clientY);
      setDrag({ ...d });
    };
    const onUp = (e: PointerEvent) => {
      const d = ref.current;
      if (!d) return;
      const done = d.active;
      end();
      if (!done) return;
      swallow.current = true;
      setTimeout(() => { swallow.current = false; }, 0);
      dropRef.current(d.id, dayAt(e.clientX, e.clientY) ?? d.over, e.altKey || e.ctrlKey);
    };
    const onCancel = () => { if (ref.current) end(); };
    const onTouchMove = (e: TouchEvent) => { if (ref.current?.active) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current) end(); };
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
  }, [end]);

  // Près du haut ou du bas de l’écran, la page défile pour atteindre les autres jours (téléphone : jours empilés).
  const active = Boolean(drag?.active);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => {
      const d = ref.current;
      if (!d?.active) return;
      const edge = 72, h = window.innerHeight;
      const v = d.y < edge ? -Math.ceil((edge - d.y) / 6) : d.y > h - edge ? Math.ceil((d.y - (h - edge)) / 6) : 0;
      if (v) {
        window.scrollBy(0, v);
        const over = dayAt(d.x, d.y);
        if (over !== d.over) { d.over = over; setDrag({ ...d }); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return {
    /** Élément tenu, pour l’affichage (jour visé, fantôme). */
    drag,
    start,
    /** À poser sur l’élément : pas d’ouverture du lien juste après un glisser. */
    onClickCapture: (e: ReactMouseEvent) => { if (swallow.current) { e.preventDefault(); e.stopPropagation(); } },
    /** Au doigt, pas de menu « copier le lien » pendant l’appui. */
    onContextMenu: (e: ReactMouseEvent) => { if (ref.current?.touch) e.preventDefault(); },
  };
}
