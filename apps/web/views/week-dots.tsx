import { weekDotLabel, weekDotsSentence, type LocalDate, type WeekDots } from '@coachos/domain';
import { cx } from '@/design/cx';
import s from './week-dots.module.css';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * La semaine d’un élève en sept pastilles (lundi à dimanche). Chaque état a sa forme en plus de sa couleur (plein, moitié,
 * croix, point d’interrogation, cercle vide) et le compte est écrit à côté : jamais la couleur seule.
 * Le même code sur la page Élèves, dans le dossier de l’élève et dans la semaine que voit l’élève (décision 2026-12-08-pastilles-semaine-eleve).
 */
export function WeekDotsLine({ week, today, dotsOnly }: { week: WeekDots; today: LocalDate; /** Dans une liste serrée : les pastilles seules, le compte reste lu par les lecteurs d’écran. */ dotsOnly?: boolean }) {
  return (
    <span className={s.line} data-testid="week-dots">
      <span className={s.dots} role="img" aria-label={weekDotsSentence(week)}>
        {week.days.map((d, i) => (
          <span key={d.date} className={cx(s.day, d.date === today && s.today)} title={`${LETTERS[i]} · ${weekDotLabel(d.state, week.viewer)}`}>
            <span className={s.letter} aria-hidden="true">{LETTERS[i]}</span>
            <span className={cx(s.dot, s[d.state])} aria-hidden="true">{d.state === 'missed' ? '×' : d.state === 'silent' ? '?' : ''}</span>
          </span>
        ))}
      </span>
      {dotsOnly ? null : <span className={s.text}>{week.text}</span>}
    </span>
  );
}
