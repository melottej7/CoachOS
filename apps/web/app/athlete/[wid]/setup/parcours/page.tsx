import { notFound, redirect } from 'next/navigation';
import { backgroundProgress, resumeBackground, todayIn } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { readAthleteBackground } from '@/server/commands/athlete-background';
import { profileAnswers, readAthleteProfile } from '@/server/commands/athlete-profile';
import { athleteContext } from '@/server/repo/context';
import { Banner, Cluster, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { BilanBackgroundFlow } from '@/views/bilan-background-flow';

export const metadata = { title: 'Pour aller plus loin' };

/**
 * « Pour aller plus loin » côté élève (décision 2026-12-30-bilan-approfondi) : juste après l’essentiel (`first=1`), ou plus
 * tard depuis Aujourd’hui et le Profil. Reprise à la première question sans réponse ; déjà envoyé : le récapitulatif.
 */
export default async function AthleteBackgroundPage({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ first?: string }> }) {
  const { wid } = await params;
  const { first } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const base = `/athlete/${wid}`;
  const profile = await readAthleteProfile(actor.userId, wid, ctx.athlete.id);
  if (!profile) redirect(`${base}/setup?bilan=1`); // l’essentiel d’abord : ces questions en dépendent
  const saved = await readAthleteBackground(actor.userId, wid, ctx.athlete.id, profile);
  const bilan = profileAnswers(profile);
  const answers = saved?.answers ?? {};
  const { answered } = backgroundProgress(bilan, answers);
  const wizard = Boolean(first);
  const home = `${base}/today?notice=joined&tour=start`;
  return (
    <Stack gap={5}>
      <Cluster>
        {wizard ? <LinkButton href={home} variant="ghost" size="sm">Plus tard</LinkButton> : <LinkButton href={`${base}/setup`} variant="ghost" size="sm" icon="chevronLeft">Profil</LinkButton>}
      </Cluster>
      <BilanBackgroundFlow wid={wid} mode="athlete" firstName={ctx.athlete.displayName.split(' ')[0] ?? ctx.athlete.displayName} bilan={bilan} initial={answers}
        startAt={saved?.completedAt ? 'recap' : resumeBackground(bilan, answers)} today={todayIn(ctx.athlete.timeZone)} after={wizard ? home : `${base}/setup?notice=parcours`}
        intro={(
          <Stack gap={3}>
            {wizard ? <Banner tone="success" title="Bilan envoyé à ton coach" /> : null}
            <Stack gap={1}>
              <Eyebrow tone="coach">{ctx.workspace.name}</Eyebrow>
              <Heading level={1} size={1}>Pour aller plus loin</Heading>
              <Text muted>
                {answered ? '' : '4 minutes. '}Tout est facultatif, rien sur ta santé. Ton coach voit tes réponses au fur et à mesure.
              </Text>
            </Stack>
          </Stack>
        )} />
    </Stack>
  );
}
