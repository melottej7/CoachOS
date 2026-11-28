'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { mutate, newKey } from '@/components/api-client';
import { Icon } from '@/design';
import { cx } from '@/design/cx';
import s from './favorite-button.module.css';

/**
 * D-203 · L’étoile d’un exercice ou d’une séance type. Un toucher la pose ou la retire ; l’affichage change aussitôt,
 * revient en arrière si l’enregistrement échoue, puis la page relit la bibliothèque (les favoris passent en tête).
 */
export function FavoriteButton({ url, on, name, className }: {
  /** Route « …/favorite » de l’exercice ou de la séance type. */
  url: string;
  on: boolean;
  name: string;
  className?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setValue(on); }, [on]);
  const label = value ? `Retirer « ${name} » des favoris` : `Mettre « ${name} » en favori`;
  return (
    <button type="button" className={cx(s.star, value && s.on, className)} aria-pressed={value} aria-label={label} title={label} disabled={busy}
      onClick={async () => {
        const next = !value;
        setValue(next); setBusy(true);
        const r = await mutate<{ favorite: boolean }>('PUT', url, { favorite: next }, newKey());
        setBusy(false);
        if (!r.ok) { setValue(!next); return; }
        router.refresh();
      }}>
      <Icon name={value ? 'starFilled' : 'star'} size={18} />
    </button>
  );
}
