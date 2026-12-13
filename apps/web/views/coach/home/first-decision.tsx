import Link from 'next/link';
import { effortWord, isRoutineReview, RESULT_STATE_LABELS } from '@coachos/domain';
import type { ReviewRow } from '@/server/repo/coach';
import type { HomeTask } from '@/server/repo/portfolio';
import { Card, Cluster, Heading, LinkButton, Stack, Text } from '@/design';
import s from './home.module.css';

const firstName = (name: string) => name.split(' ')[0] ?? name;

/** La phrase du retour, avec les mots de l’élève : « Dur · « J’ai ralenti dans la côte… » ». Aucune IA. */
export function reviewLine(r: Pick<ReviewRow, 'resultState' | 'rpe' | 'excerpt'>): string {
  const parts = [r.resultState ? RESULT_STATE_LABELS[r.resultState] : null, r.rpe !== null ? effortWord(r.rpe) : null].filter(Boolean);
  const words = r.excerpt ? `« ${r.excerpt.length >= 160 ? `${r.excerpt.trimEnd()}…` : r.excerpt} »` : null;
  return [...parts, words].filter(Boolean).join(' · ');
}

/**
 * Audit UX du 13 décembre (priorité 2) : la première décision visible dès le haut de l’Accueil, avant la barre basse du
 * téléphone. D’abord le retour qui le mérite (pas fait, dur, commenté), cité tel quel, avec « Lire et répondre » ; puis deux
 * suivis au plus ; le reste dans la file « À décider » plus bas. Rien n’est inventé pour remplir l’écran.
 */
export function FirstDecision({ base, reviews, tasks }: { base: string; reviews: ReviewRow[]; tasks: HomeTask[] }) {
  // D’abord ce qui pèse (pas faite, en partie, dur), puis ce qui est commenté ; à poids égal, l’ordre de la file.
  const weight = (r: ReviewRow) => (r.resultState !== 'completed' || (r.rpe ?? 0) >= 8 ? 0 : 1);
  const lead = reviews.filter((r) => !isRoutineReview(r)).map((r, i) => ({ r, i })).sort((a, b) => weight(a.r) - weight(b.r) || a.i - b.i)[0]?.r ?? null;
  const rest = tasks.filter((t) => !(lead && t.rule === 'feedback_review' && t.ref === lead.id) && t.link);
  const head = lead ? null : rest[0] ?? null;
  const next = (lead ? rest : rest.slice(1)).slice(0, 2);
  const more = Math.max(0, rest.length - next.length - (head ? 1 : 0));
  return (
    <Card as="section" pad={5} aria-labelledby="decide-title" data-testid="premiere-decision">
      <Stack gap={4}>
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="decide-title">À décider</Heading>
          {more ? <Link href="#a-faire" className={s.adjustLink}>Voir les autres suivis ({more})</Link> : null}
        </Cluster>
        {lead ? (
          <Stack gap={2}>
            <Text strong>{firstName(lead.athleteName)}{lead.title ? ` · ${lead.title}` : ''}</Text>
            <Text>{reviewLine(lead)}</Text>
            <Cluster><LinkButton href={`${base}/review/${lead.id}`} variant="primary" icon="chat">Lire et répondre</LinkButton></Cluster>
          </Stack>
        ) : head ? (
          <Stack gap={2}>
            <Text strong>{head.title}{head.athlete ? ` · ${head.athlete.name}` : ''}</Text>
            <Text size="sm" muted>{head.reason}</Text>
            <Cluster><LinkButton href={head.link!} variant="primary">Ouvrir</LinkButton></Cluster>
          </Stack>
        ) : (
          <Stack gap={2}>
            <Text>Rien à décider pour l’instant.</Text>
            <Cluster><LinkButton href={`${base}/to-plan`} icon="calendar">Préparer la semaine</LinkButton></Cluster>
          </Stack>
        )}
        {next.length ? (
          <ul className={s.decideNext}>
            {next.map((t) => (
              <li key={t.key}><Link href={t.link!}>{t.title}{t.athlete ? ` · ${firstName(t.athlete.name)}` : ''}</Link><span>{t.reason}</span></li>
            ))}
          </ul>
        ) : null}
      </Stack>
    </Card>
  );
}
