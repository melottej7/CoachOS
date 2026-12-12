'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';
import s from './fold.module.css';

/**
 * L’essentiel d’abord (9 déc. 2026) : au téléphone (moins de 560 px), des gestes secondaires repliés en une ligne à
 * toucher (titre court + chevron) ; sur ordinateur, toujours ouverts, sans la ligne. Natif (details/summary).
 */
export function PhoneFold({ summary, children, testId }: { summary: ReactNode; children: ReactNode; testId?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 560px)');
    const sync = () => { if (ref.current && mq.matches) ref.current.open = true; };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return (
    <details ref={ref} className={s.fold} data-testid={testId}>
      <summary className={s.summary}><span>{summary}</span><Icon name="chevronDown" size={16} className={s.chevron} /></summary>
      <div className={s.body}>{children}</div>
    </details>
  );
}
