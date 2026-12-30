import Link from 'next/link';
import s from './home.module.css';

export interface BriefTile {
  key: string; count: number; label: string; href: string;
  /** La phrase complète, lue par les lecteurs d’écran (« 1 élève sans séance publiée sur 7 jours »). */
  full: string;
  /** urgent : à traiter aujourd’hui (retour, message, tâche en retard) ; quiet : une information, rien à faire. */
  tone?: 'urgent' | 'quiet';
}

/**
 * D-271 · La journée en chiffres : un nombre, un mot, un toucher, sur une ligne. Seuls les nombres non nuls s’affichent,
 * du plus urgent au moins urgent. Le sens est porté par le texte, la couleur n’est qu’un appui.
 */
export function BriefTiles({ items }: { items: BriefTile[] }) {
  return (
    <ul className={s.tiles} aria-label="Aujourd’hui">
      {items.map((t) => (
        <li key={t.key}>
          <Link href={t.href} className={s.tile} data-tone={t.tone} aria-label={t.full}>
            <span className={s.tileCount}>{t.count}</span>{t.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
