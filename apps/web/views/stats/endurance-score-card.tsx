import { scoreDeltaText, scoreRules, scoreSentence, scoreWord, type EnduranceScore } from '@coachos/domain';
import { Disclosure, Heading, Meter, Stack, Text } from '@/design';
import { Spark } from './spark';
import s from './endurance-score-card.module.css';

/**
 * D-238 · Score d’endurance : un chiffre, un mot, le chemin parcouru en quatre semaines. L’élève se compare à son propre
 * programme ; aucun classement, aucune couleur d’alerte quand le score baisse. Même carte pour l’élève et son coach.
 */
export const scoreTitle = (kind: EnduranceScore['kind'], you: boolean) =>
  kind === 'strength' ? (you ? 'Ton score de régularité' : 'Score de régularité') : (you ? 'Ton score d’endurance' : 'Score d’endurance');

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;

function noFeedbackText(n: number, you: boolean): string {
  const start = `${plural(n, 'séance')} sans retour sur 4 semaines`;
  if (you) return `${start} : dis si tu ${n > 1 ? 'les as faites' : 'l’as faite'}, ton score suivra.`;
  return `${start}, comptée${n > 1 ? 's' : ''} comme non faite${n > 1 ? 's' : ''}.`;
}

export function EnduranceScoreCard({ data: d, you, headingId }: { data: EnduranceScore; you: boolean; headingId?: string }) {
  const delta = scoreDeltaText(d.delta);
  // En pause ou en période calme : aucun décompte, rien ne doit presser l’élève.
  const calm = d.status === 'paused' || d.status === 'resting';
  const dir = !d.delta ? 'flat' : d.delta > 0 ? 'up' : 'down';
  return (
    <Stack gap={3}>
      {headingId ? <Heading level={2} size={4} id={headingId}>{scoreTitle(d.kind, you)}</Heading> : null}
      {d.score === null ? <Text muted>{scoreSentence(d, you)}</Text> : (
        <>
          <div className={s.head}>
            <Stack gap={1}>
              <p className={s.value}>
                <span className={s.big}>{d.score}</span>
                <span className={s.max}>sur 100 · {scoreWord(d.score)}</span>
              </p>
              {delta ? <p className={s.delta} data-dir={dir}>{dir === 'flat' ? null : <span aria-hidden="true">{dir === 'up' ? '↑ ' : '↓ '}</span>}{delta}</p> : null}
            </Stack>
            <Spark values={d.weeks.map((w) => w.score)} width={112} height={44} />
          </div>
          <Meter value={d.score} />
          <Text>{scoreSentence(d, you)}</Text>
          {!calm && d.week.planned ? <Text size="sm" muted>Cette semaine : {plural(d.week.done, 'séance')} faite{d.week.done > 1 ? 's' : ''} sur {d.week.planned}.</Text> : null}
          {!calm && d.noFeedback ? <Text size="sm" muted>{noFeedbackText(d.noFeedback, you)}</Text> : null}
        </>
      )}
      <Disclosure summary="Comment ce score est calculé">
        <ul className={s.rules}>{scoreRules(d, you).map((r) => <li key={r}>{r}</li>)}</ul>
      </Disclosure>
    </Stack>
  );
}
