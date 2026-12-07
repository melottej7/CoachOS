import Link from 'next/link';
import s from './home.module.css';

export interface BriefTile {
  key: string; count: number; label: string; sub: string; href: string;
  /** La phrase complète, lue par les lecteurs d’écran (« 1 élève sans séance publiée sur 7 jours »). */
  full: string;
  /** urgent : à traiter aujourd’hui (retour, message, tâche en retard) ; quiet : une information, rien à faire. */
  tone?: 'urgent' | 'quiet';
}

/**
 * D-271 · Le brief du jour en tuiles : un chiffre, deux mots, un toucher. Seules les tuiles non nulles s’affichent,
 * de la plus urgente à la moins urgente. Le sens est porté par le texte, la couleur n’est qu’un appui.
 */
export function BriefTiles({ items }: { items: BriefTile[] }) {
  return (
    <ul className={s.tiles} aria-label="Aujourd’hui">
      {items.map((t) => (
        <li key={t.key}>
          <Link href={t.href} className={s.tile} data-tone={t.tone} aria-label={t.full}>
            <span className={s.tileCount}>{t.count}</span>
            <span className={s.tileText}>
              <span className={s.tileLabel}>{t.label}</span>
              <span className={s.tileSub}>{t.sub}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
