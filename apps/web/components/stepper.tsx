'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '@/design';
import { cx } from '@/design/cx';
import s from './stepper.module.css';

/**
 * D-231 · « − champ + » : les flèches du navigateur ne se voient pas partout, et jamais sur téléphone. Un appui change
 * d’un cran, un appui long répète. Au clavier et au lecteur d’écran, le champ garde ses flèches haut et bas : les deux
 * boutons sont un raccourci pour la souris et le doigt, hors du parcours au clavier (comme les flèches du navigateur).
 */
export function Stepper({ onStep, className, children }: { onStep: (dir: 1 | -1) => void; className?: string; children: ReactNode }) {
  const step = useRef(onStep);
  step.current = onStep;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);
  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const hold = (dir: 1 | -1) => {
    stop();
    repeated.current = false;
    const again = () => { repeated.current = true; step.current(dir); timer.current = setTimeout(again, 90); };
    timer.current = setTimeout(again, 450);
  };
  const button = (dir: 1 | -1) => (
    <button type="button" tabIndex={-1} aria-hidden="true" data-step={dir > 0 ? 'up' : 'down'} className={s.button}
      onPointerDown={(e) => { if (e.button === 0) hold(dir); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (repeated.current) { repeated.current = false; return; } step.current(dir); }}>
      <Icon name={dir > 0 ? 'plus' : 'minus'} size={16} />
    </button>
  );
  return <span className={cx(s.stepper, className)}>{button(-1)}{children}{button(1)}</span>;
}
