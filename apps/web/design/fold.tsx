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

/** Réglages rangés (30 décembre 2026) : une carte de lignes « titre · valeur actuelle », chacune s’ouvre sur place. */
export function FoldRows({ children }: { children: ReactNode }) {
  return <div className={s.rows}>{children}</div>;
}
export function FoldRow({ id, title, value, open, children }: { /** Une adresse finissant par « #id » ouvre la ligne et y descend. */ id?: string; title: ReactNode; /** Ce qui est réglé aujourd’hui, en deux mots. */ value?: ReactNode; /** Ouvre la ligne (une erreur à corriger dedans). */ open?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!id) return;
    const go = () => { if (ref.current && window.location.hash === `#${id}`) { ref.current.open = true; ref.current.scrollIntoView({ block: 'start' }); } };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [id]);
  return (
    <details ref={ref} id={id} className={s.row} open={open || undefined}>
      <summary className={s.rowSummary}>
        <span className={s.rowTitle}>{title}</span>
        {value ? <span className={s.rowValue}>{value}</span> : null}
        <Icon name="chevronDown" size={18} className={s.chevron} />
      </summary>
      <div className={s.rowBody}>{children}</div>
    </details>
  );
}
