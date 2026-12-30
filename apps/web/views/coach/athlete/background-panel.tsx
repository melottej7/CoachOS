import type { ReactNode } from 'react';
import {
  AGE_BAND_LABELS, AMBITION_LABELS, backgroundProgress, BREAK_REASON_LABELS, COACHING_SHORT, COACH_STYLE_SHORT, describeCourse, describeOtherRace, describePeak, describeRace, DRIVE_SHORT,
  formatChrono, GOAL_DONE_LABELS, goalPast, HILLS_SHORT, OBSTACLE_SHORT, PAST_SPORT_LABELS, PAST_YEARS_LABELS, raceGoalTitle, sportOfEvent,
  type BackgroundField, type BilanAnswers, type InterviewPoint, type LocalDate,
} from '@coachos/domain';
import type { AthleteBackground } from '@/server/commands/athlete-background';
import { Badge, Cluster, Facts, Icon, Stack, Text, type IconName } from '@/design';
import { ActionButton } from '../action-button';
import s from './background.module.css';

const ICON: Record<'watch' | 'ask' | 'good', IconName> = { watch: 'alert', ask: 'chat', good: 'check' };
const TONE: Record<'watch' | 'ask' | 'good', string> = { watch: 'À surveiller', ask: 'À demander', good: 'Point d’appui' };
type Line = readonly [field: BackgroundField, label: string, value: ReactNode | null | undefined | false];

/** Ce qu’il y a à creuser avant d’appeler, en tête de l’onglet Bilan ; l’icône est doublée d’un mot pour les lecteurs d’écran. */
export function InterviewPoints({ points }: { points: readonly InterviewPoint[] }) {
  return (
    <ul className={s.points}>
      {points.map((p) => (
        <li key={p.key} data-tone={p.tone}><Icon name={ICON[p.tone]} size={18} /><span><span className="ds-visually-hidden">{TONE[p.tone]} : </span>{p.text}</span></li>
      ))}
    </ul>
  );
}

/**
 * « Pour aller plus loin » vu par le coach (décision 2026-12-30-bilan-approfondi) : les réponses par thème, mots de l’élève
 * compris, et les autres courses à mettre au calendrier d’un geste.
 */
export function BackgroundPanel({ wid, aid, bilan, background, today, planned }: {
  wid: string; aid: string; bilan: BilanAnswers; background: AthleteBackground; today: LocalDate;
  /** Dates déjà prises par un objectif au calendrier. */
  planned: readonly (string | null)[];
}) {
  const b = background.answers;
  const past = goalPast(bilan, b);
  const mark = (f: BackgroundField, v: ReactNode) => <>{v}{background.sources[f] === 'interview' ? <> <Badge>Entretien</Badge></> : null}</>;
  const cap = (t: string | null | undefined) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : null);
  const quote = (t: string | null | undefined) => (t ? <span className={s.quote}>« {t} »</span> : null);
  const group = (title: string, lines: readonly Line[]) => {
    const kept = lines.filter(([, , v]) => v !== null && v !== undefined && v !== false && v !== '');
    return kept.length ? (
      <Stack gap={2}>
        <Text as="h3" strong>{title}</Text>
        <Facts items={kept.map(([f, label, v]) => ({ label, value: mark(f, v) }))} />
      </Stack>
    ) : null;
  };
  const races = (b.otherRaces ?? []).filter((r) => r.date >= today);

  return (
    <Stack gap={5}>
      {group('Parcours', [
        ['races', 'Courses déjà faites', b.races?.length ? <ul className={s.lines}>{b.races.map((r, i) => <li key={i}>{describeRace(r)}</li>)}</ul> : b.raced === false ? 'Aucune pour l’instant' : null],
        ['peakHours', 'Plus grosse période', describePeak(b)],
        ['pastSports', 'Sports pratiqués', b.pastSports?.length ? [b.pastSports.map((x) => PAST_SPORT_LABELS[x]).join(', '), b.pastYears ? PAST_YEARS_LABELS[b.pastYears].toLowerCase() : null].filter(Boolean).join(' · ') : null],
        ['pastNote', 'Précisions', quote(b.pastNote)],
        ['coaching', 'Programme déjà suivi', b.coaching ? COACHING_SHORT[b.coaching] : null],
        ['coachingNote', 'Ce qui a aidé ou non', quote(b.coachingNote)],
        ['breakReasons', 'Raison de l’arrêt', b.breakReasons?.map((x) => BREAK_REASON_LABELS[x]).join(', ')],
      ])}
      {group('Objectif', [
        ['goalWhy', 'Pourquoi il compte', quote(b.goalWhy)],
        ['goalVision', 'Dans un an', quote(b.goalVision)],
        ['ambition', 'Le jour de la course', b.ambition ? AMBITION_LABELS[b.ambition] : null],
        ['goalKm', 'Parcours', describeCourse(b.goalKm, b.goalClimbM)],
        ['goalDone', 'Déjà fait cette épreuve', past.done ? [GOAL_DONE_LABELS[past.done], past.bestSeconds ? `meilleur chrono ${formatChrono(past.bestSeconds)}` : null].filter(Boolean).join(' · ') : null],
        ['confidence', 'Y croit aujourd’hui', b.confidence ? `${b.confidence} sur 5` : null],
      ])}
      {races.length ? (
        <Stack gap={2}>
          <Text as="h3" strong>Autres courses en vue</Text>
          <ul className={s.races}>
            {races.map((r) => (
              <li key={`${r.date}-${r.name}`}>
                <Text as="span">{describeOtherRace(r)}</Text>
                {planned.includes(r.date) ? <Badge tone="success" dot>Au calendrier</Badge> : (
                  <ActionButton method="POST" url={`/api/v1/workspaces/${wid}/athletes/${aid}/goals`} body={{ title: raceGoalTitle(r), sport: sportOfEvent(r.event, bilan.sport ?? 'running'), targetDate: r.date }}
                    variant="secondary" icon="flag" label={`Ajouter au calendrier : ${r.name}`}>Ajouter au calendrier</ActionButton>
                )}
              </li>
            ))}
          </ul>
        </Stack>
      ) : null}
      {group('Quotidien', [
        ['ageBand', 'Âge', b.ageBand ? AGE_BAND_LABELS[b.ageBand] : null],
        ['sessionsWanted', 'Séances souhaitées par semaine', b.sessionsWanted ? (b.sessionsWanted >= 7 ? '7 ou plus' : String(b.sessionsWanted)) : null],
        ['weeklyKm', 'Kilomètres par semaine', b.weeklyKm != null ? `${b.weeklyKm} km` : null],
        ['hills', 'Côtes', b.hills ? HILLS_SHORT[b.hills] : null],
        ['fixedSessions', 'Séances déjà fixées', quote(b.fixedSessions)],
        ['drives', 'Ce qui fait tenir', cap(b.drives?.map((x) => DRIVE_SHORT[x]).join(', '))],
        ['obstacles', 'Ce qui fait décrocher', cap(b.obstacles?.map((x) => OBSTACLE_SHORT[x]).join(', '))],
        ['coachStyle', 'Suivi préféré', b.coachStyle ? COACH_STYLE_SHORT[b.coachStyle] : null],
        ['expectations', 'Attend de toi', quote(b.expectations)],
      ])}
      <Text size="sm" muted>L’IA lit les choix et les chiffres, jamais les phrases.</Text>
    </Stack>
  );
}

/** « Envoyé », ou où en est l’élève. */
export function BackgroundBadge({ bilan, background }: { bilan: BilanAnswers; background: AthleteBackground | null }) {
  const { answered, total } = backgroundProgress(bilan, background?.answers ?? {});
  if (!background || !answered) return <Badge>Pas commencé</Badge>;
  return background.completedAt ? <Badge tone="success" dot>{answered} sur {total}</Badge> : <Badge tone="warning" dot>En cours · {answered} sur {total}</Badge>;
}
