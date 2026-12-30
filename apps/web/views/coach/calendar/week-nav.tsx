import { addDays, formatWeekRange, relativeWeekLabel, weekStart } from '@coachos/domain';
import { Cluster, IconLinkButton, LinkButton, Text } from '@/design';
import s from './calendar.module.css';

/**
 * D-269 · Naviguer d’une semaine à l’autre (calendrier, fiche de l’élève, semaine d’un groupe). Entre les flèches, la
 * semaine affichée et où elle se trouve (« Dans 3 semaines ») : ce n’est pas un bouton. « Revenir à cette semaine »
 * vient à part, seulement depuis une autre semaine (retour du fondateur : « Cette semaine » entre les flèches se lisait
 * comme la semaine affichée).
 */
export function WeekNav({ monday, today, href, size }: {
  monday: string;
  /** Aujourd’hui dans le fuseau de l’élève (ou du coach pour un groupe). */
  today: string;
  href: (monday: string) => string;
  size?: 'sm';
}) {
  const thisMonday = weekStart(today);
  return (
    <Cluster gap={2} className={s.weekNav}>
      <IconLinkButton href={href(addDays(monday, -7))} icon="chevronLeft" label="Semaine précédente" />
      <span className={s.weekLabel} data-testid="semaine-affichee">
        <Text as="span" size="sm" strong>{formatWeekRange(monday)}</Text>
        <Text as="span" size="sm" muted>{relativeWeekLabel(monday, today)}</Text>
      </span>
      <IconLinkButton href={href(addDays(monday, 7))} icon="chevronRight" label="Semaine suivante" />
      {monday === thisMonday ? null : <LinkButton href={href(thisMonday)} size={size} variant="secondary" icon="calendar" className={s.backNow}>Revenir à cette semaine</LinkButton>}
    </Cluster>
  );
}
