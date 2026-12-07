import { formatActive, GESTURE_LABELS, METHOD_LABELS, type CoachGesture, type GestureStat } from '@coachos/domain';
import { Banner, Card, Disclosure, Eyebrow, Grid, Heading, Numeric, Stack, Text } from '@/design';
import type { CoachTime } from '@/server/commands/coach-time';
import { TimeReference } from './time-reference';
import s from './settings.module.css';

/**
 * D-264 · Paramètres › Mon temps. En tête, le temps gagné du mois ; puis un encadré par geste : ce qui est mesuré
 * (fois, temps passé, temps habituel, par façon) et la référence « sans CoachOS » donnée par le coach. Pour lui seul.
 */

const UNIT: Record<CoachGesture, { one: string; per: string }> = {
  session: { one: 'séance', per: 'par séance' },
  review: { one: 'retour', per: 'par retour' },
  program: { one: 'programme', per: 'par programme' },
};
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
const measured = (n: number) => `${n} geste${n > 1 ? 's' : ''} mesuré${n > 1 ? 's' : ''}`;

/** « ≈ 1 h 20 » ; rien à montrer sans référence ; jamais de gain négatif présenté comme un gain. */
function savedText(seconds: number | null): string | null {
  if (seconds === null) return null;
  return seconds > 0 ? `≈ ${formatActive(seconds)}` : 'Pas de gain';
}

export function TimePanel({ wid, time }: { wid: string; time: CoachTime }) {
  const { week, month, recent } = time;
  const anyRef = Object.keys(time.references).length > 0;
  const monthSaved = savedText(month.savedSeconds);
  return (
    <Stack gap={5}>
      <Card pad={5}>
        <Stack gap={2}>
          <Eyebrow>Temps gagné ce mois</Eyebrow>
          <Numeric value={monthSaved ?? '–'} size={40} />
          <Text size="sm" muted>
            {anyRef ? `Cette semaine : ${savedText(week.savedSeconds) ?? '–'}. ` : 'Donne plus bas, pour chaque geste, ton temps sans CoachOS. '}
            Passé sur CoachOS : {formatActive(month.totalSeconds)} ce mois ({measured(month.count)}), {formatActive(week.totalSeconds)} cette semaine.
          </Text>
          {month.savedSeconds !== null && month.savedSeconds <= 0 ? (
            <Text size="sm" muted>Ce mois, tes gestes te prennent autant ou plus de temps qu’avant CoachOS. Dis-le-nous par « Une idée, un souci ? » : c’est exactement ce qu’on cherche à corriger.</Text>
          ) : null}
        </Stack>
      </Card>

      {recent.count === 0 ? (
        <Banner tone="info" title="Pas encore de mesure">Écris une séance, traite un retour ou crée un programme : CoachOS chronomètre le geste, et tes premiers chiffres arrivent ici.</Banner>
      ) : null}

      <Grid min={280} gap={4}>
        {month.gestures.map((g) => (
          <GestureCard key={g.gesture} wid={wid} g={g} recent={recent.gestures.find((x) => x.gesture === g.gesture)!} />
        ))}
      </Grid>

      <Disclosure summary="Comment c’est mesuré">
        <Stack gap={2}>
          <Text size="sm"><strong>Mesuré.</strong> Du moment où tu ouvres le geste (nouvelle séance, page d’un retour, programme avec l’IA, import, programme selon ta méthode) jusqu’à son enregistrement. Seul le temps actif compte : l’onglet ouvert à l’écran, et pas plus de deux minutes sans toucher l’écran, la souris ou le clavier.</Text>
          <Text size="sm"><strong>Façon.</strong> Une séance partie d’une séance type compte « depuis une séance type » ; dictée ou écrite avec l’IA, « avec l’IA ». Une réponse proposée par l’IA et envoyée compte « avec l’IA ».</Text>
          <Text size="sm"><strong>Pas mesuré.</strong> Une séance modifiée après coup, un retour traité depuis la file sans ouvrir sa page, le temps passé hors de CoachOS.</Text>
          <Text size="sm"><strong>Gagné.</strong> Nombre de fois × ton temps sans CoachOS, moins le temps mesuré. C’est une estimation : ton temps d’avant, c’est toi qui le donnes.</Text>
        </Stack>
      </Disclosure>
      <Banner tone="info" title="Pour toi seul">Aucun élève, aucun contenu : seulement le geste, sa façon et sa durée. Ni ton équipe ni l’IA ne voient ces chiffres ; l’équipe CoachOS voit seulement des chiffres de tous les coachs réunis, sans nom.</Banner>
    </Stack>
  );
}

function GestureCard({ wid, g, recent }: { wid: string; g: GestureStat; recent: GestureStat }) {
  const unit = UNIT[g.gesture];
  const saved = savedText(g.savedSeconds);
  return (
    <Card pad={4} as="section" aria-labelledby={`t-${g.gesture}`}>
      <Stack gap={3}>
        <Heading level={3} size={4} id={`t-${g.gesture}`}>{GESTURE_LABELS[g.gesture]}</Heading>
        <dl className={s.timeFacts}>
          <div><dt>Ce mois</dt><dd>{g.count} fois</dd></div>
          <div><dt>Temps passé</dt><dd>{g.count ? formatActive(g.totalSeconds) : '–'}</dd></div>
          <div><dt>D’habitude</dt><dd>{g.medianSeconds === null ? '–' : formatActive(g.medianSeconds)}</dd></div>
        </dl>
        {recent.byMethod.length ? (
          <Text size="sm" muted>
            Sur 90 jours, {unit.per} : {recent.byMethod.map((m) => `${METHOD_LABELS[m.method].toLowerCase()} ${formatActive(m.medianSeconds)} (${m.count} fois)`).join(' · ')}
          </Text>
        ) : null}
        <TimeReference wid={wid} gesture={g.gesture} unit={unit.per} initial={g.referenceMinutes} />
        <Text size="sm" strong={g.savedSeconds !== null && g.savedSeconds > 0} tone={g.savedSeconds !== null && g.savedSeconds > 0 ? 'success' : undefined}>
          {saved === null
            ? (g.referenceMinutes === null ? 'Temps gagné : donne ton temps sans CoachOS.' : `Temps gagné : aucun ${unit.one} mesuré ce mois.`)
            : g.savedSeconds! > 0 ? `${saved} gagnées ce mois` : `Pas de gain ce mois : ${formatActive(g.totalSeconds)} pour ${plural(g.count, unit.one)}.`}
        </Text>
      </Stack>
    </Card>
  );
}
