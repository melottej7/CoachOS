'use client';

import { useEffect, useRef } from 'react';
import { IconButton, Text } from '@/design';
import s from './exercise-picker.module.css';

/**
 * D-201 · Un seul panneau pour les blocs tout prêts : ceux que le coach a gardés (D-074) et les modèles CoachOS. Il remplace
 * les deux menus « Modèle rapide… » et « Mon bloc… ». Un toucher ajoute le bloc à la fin de la séance.
 */
export interface ReadyBlock { id: string; title: string; summary: string }

export function BlockPicker({ mine, presets, onPick, onClose }: {
  /** Blocs gardés par le coach pour ce sport ; `null` : cette page n’en propose pas. */
  mine: ReadyBlock[] | null;
  presets: ReadyBlock[];
  onPick: (from: 'mine' | 'preset', id: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const row = (from: 'mine' | 'preset', b: ReadyBlock) => (
    <li key={`${from}:${b.id}`} className={s.row}>
      <button type="button" className={s.ex} onClick={() => { onPick(from, b.id); ref.current?.close(); }}>
        <span className={s.mark} aria-hidden="true">+</span>
        <span className={s.exText}>
          <span className={s.exName}>{b.title}</span>
          <span className={s.exMeta}>{b.summary}</span>
        </span>
      </button>
    </li>
  );
  return (
    <dialog ref={ref} className={s.sheet} aria-labelledby="bp-title" onClose={onClose} onCancel={onClose}>
      <div className={s.head}>
        <h2 id="bp-title" className={s.title}>Ajouter un bloc tout prêt</h2>
        <IconButton icon="close" label="Fermer" onClick={() => ref.current?.close()} />
      </div>
      <div className={s.list}>
        {mine ? (
          <section aria-label="Mes blocs">
            <h3 className={s.kind}>Mes blocs</h3>
            {mine.length ? <ul className={s.exercises}>{mine.map((b) => row('mine', b))}</ul>
              : <Text size="sm" muted>Aucun bloc gardé pour ce sport. Sous le déroulé, « Ajouter des blocs à ma bibliothèque » enregistre ton échauffement ou ta série type.</Text>}
          </section>
        ) : null}
        {presets.length ? (
          <section aria-label="Modèles CoachOS">
            <h3 className={s.kind}>Modèles CoachOS</h3>
            <ul className={s.exercises}>{presets.map((b) => row('preset', b))}</ul>
          </section>
        ) : null}
      </div>
      <div className={s.foot}>
        <Text size="sm" muted>Le bloc s’ajoute à la fin de la séance ; tu l’ajustes ensuite.</Text>
      </div>
    </dialog>
  );
}
