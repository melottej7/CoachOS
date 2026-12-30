import { notFound, redirect } from 'next/navigation';
import { resumeBackground, todayIn } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { readAthleteBackground } from '@/server/commands/athlete-background';
import { profileAnswers, readAthleteProfile } from '@/server/commands/athlete-profile';
import { listAssignedAthletes } from '@/server/repo/coach';
import { isUuid } from '@/server/repo/context';
import { Cluster, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { BilanBackgroundFlow } from '@/views/bilan-background-flow';
import { AthleteLink } from '@/views/coach/athlete-link';

export const metadata = { title: 'Pour aller plus loin en entretien' };

/** Le coach complète « Pour aller plus loin » pendant l’appel (décision 2026-12-30-bilan-approfondi), à partir des réponses de l’élève. */
export default async function CoachBackgroundPage({ params }: { params: Promise<{ wid: string; aid: string }> }) {
  const { wid, aid } = await params;
  if (!isUuid(aid)) notFound();
  const actor = await requireActor();
  const athlete = (await listAssignedAthletes(actor.userId, wid)).find((a) => a.id === aid && a.state === 'active');
  if (!athlete) notFound();
  const back = `/coach/${wid}/athletes/${aid}`;
  const profile = await readAthleteProfile(actor.userId, wid, aid);
  if (!profile) redirect(`${back}/bilan`); // l’essentiel d’abord
  const saved = await readAthleteBackground(actor.userId, wid, aid, profile);
  const bilan = profileAnswers(profile);
  const answers = saved?.answers ?? {};
  const first = athlete.displayName.split(' ')[0] ?? athlete.displayName;
  return (
    <Stack gap={5} className="ds-narrow">
      <Cluster><LinkButton href={`${back}?onglet=bilan`} variant="ghost" size="sm" icon="chevronLeft">Fiche de {first}</LinkButton></Cluster>
      <BilanBackgroundFlow wid={wid} mode="coach" aid={aid} firstName={first} bilan={bilan} initial={answers} startAt={resumeBackground(bilan, answers)}
        today={todayIn(athlete.timeZone)} after={`${back}?onglet=bilan&notice=parcours`}
        intro={(
          <Stack gap={1}>
            <Eyebrow tone="coach"><AthleteLink wid={wid} id={aid}>{athlete.displayName}</AthleteLink> · entretien</Eyebrow>
            <Heading level={1} size={1}>Aller plus loin avec {first}</Heading>
            <Text muted>Tout est facultatif, rien sur la santé.</Text>
          </Stack>
        )} />
    </Stack>
  );
}
