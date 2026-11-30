import { exerciseMotion, motionThumbSvg, type Muscle } from '@coachos/domain';
import { cx } from '@/design/cx';
import s from './exercise-thumb.module.css';

/**
 * D-205, D-207 · Petite image d’un exercice dans les listes : son dessin quand il en a un (les 68 exercices sur
 * machine, D-179, et les 34 exercices de départ, D-207), sinon un pictogramme de son groupe musculaire (exercices créés
 * par le coach). Décorative : le nom suit toujours.
 * Les dessins se calculent une fois par exercice ; ils suivent le thème clair ou sombre (couleurs du système).
 */
const stills = new Map<string, string>();
function still(key: string): string | null {
  const spec = exerciseMotion(key);
  if (!spec) return null;
  let svg = stills.get(key);
  if (!svg) { svg = motionThumbSvg(spec); stills.set(key, svg); }
  return svg;
}

/** Pictogrammes 48 × 36, au trait : une silhouette par groupe. */
const ground = <line x1="6" y1="33" x2="42" y2="33" className={s.ground} />;
const PICTOS: Record<Muscle, React.ReactNode> = {
  // Squat.
  legs: <>{ground}<circle cx="19" cy="8" r="3" /><path d="M20 11 L25 21 L33 21 L31 32 M21.5 14 L31 14" /></>,
  // Pompe.
  push: <>{ground}<circle cx="38" cy="15" r="3" /><path d="M35 18 L9 26 L8 32 M31 19 L31 32" /></>,
  // Traction.
  pull: <><line x1="8" y1="5" x2="40" y2="5" className={s.ground} /><circle cx="24" cy="12" r="3" /><path d="M18 5 L21 15 M30 5 L27 15 M24 15 L24 24 L21 32 M24 24 L27 32" /></>,
  // Gainage sur les avant-bras.
  core: <>{ground}<circle cx="38" cy="17" r="3" /><path d="M35 20 L9 27 L8 32 M32 21 L32 31 L39 31" /></>,
  // Saut écart.
  full: <>{ground}<circle cx="24" cy="7" r="3" /><path d="M24 10 L24 21 L17 32 M24 21 L31 32 M24 13 L15 5 M24 13 L33 5" /></>,
  // Étirement latéral.
  mobility: <>{ground}<circle cx="16" cy="8" r="3" /><path d="M24 22 L19 32 M24 22 L29 32 M24 22 Q23 15 18 11 M18 11 Q22 3 31 6" /></>,
  // Course.
  cardio: <>{ground}<circle cx="29" cy="7" r="3" /><path d="M28 10 L23 20 L16 24 L13 31 M23 20 L29 25 L28 32 M26 13 L32 17 M26 13 L19 15" /></>,
  // Haltère.
  other: <><path d="M16 18 L32 18" /><rect x="11" y="12" width="5" height="12" rx="1.5" /><rect x="32" y="12" width="5" height="12" rx="1.5" /><rect x="7" y="14.5" width="4" height="7" rx="1" /><rect x="37" y="14.5" width="4" height="7" rx="1" /></>,
};

export function ExerciseThumb({ motionKey, muscle, size = 'md', className }: {
  /** Clé de l’exercice de machine (ou de départ) d’origine, s’il en a une. */
  motionKey?: string | null;
  muscle?: Muscle | null;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const svg = motionKey ? still(motionKey) : null;
  return (
    <span className={cx(s.thumb, s[size], svg ? s.drawn : s.picto, className)} aria-hidden="true">
      {svg ? <span className={s.svg} dangerouslySetInnerHTML={{ __html: svg }} />
        : <svg viewBox="0 0 48 36" className={s.icon} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{PICTOS[muscle ?? 'other']}</svg>}
    </span>
  );
}
