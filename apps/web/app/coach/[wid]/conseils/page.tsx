import { notFound } from 'next/navigation';
import { ADVICE_DISCLAIMER } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { portfolio } from '@/server/repo/portfolio';
import { myAdvice } from '@/server/commands/advice';
import { aiEnabled } from '@/server/ai/settings';
import { Heading, Stack, Text } from '@/design';
import { AdviceManager } from '@/views/coach/advice/advice-manager';

export const metadata = { title: 'Conseils' };

/** Décision 2026-12-08-conseils : les fiches conseils du coach (nutrition, récupération, sommeil…), publiées à ses élèves. */
export default async function CoachAdvicePage({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const [mine, p, ai] = await Promise.all([myAdvice(actor.userId, wid), portfolio(actor.userId, wid, ctx.workspace.timeZone), aiEnabled(actor.userId, wid)]);
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Stack gap={1}>
        <Heading level={1} size={1}>Conseils</Heading>
        <Text muted className="ds-hide-narrow">Nutrition, récupération, sommeil, avant course : tes élèves les retrouvent dans leur onglet « Conseils ».</Text>
        <Text size="sm" muted className="ds-hide-narrow">{ADVICE_DISCLAIMER} Ce rappel s’affiche sous les fiches de tes élèves.</Text>
      </Stack>
      <AdviceManager wid={wid} mine={mine} ai={ai}
        teams={p.teams.filter((t) => !t.archived && t.members > 0).map((t) => ({ id: t.id, name: t.name }))}
        athletes={p.roster.map((a) => ({ id: a.id, name: a.name }))} />
    </Stack>
  );
}
