import { Banner, Cluster, Heading, LinkButton, PublicShell, Stack, Text } from '@/design';
import { isUuid } from '@/server/repo/context';
import { isStravaNotice, STRAVA_NOTICES } from '@/views/athlete/strava-messages';

export const metadata = { title: 'Strava' };

/**
 * D-260 · Page sans session, après le retour de Strava quand ce navigateur n’a pas la session de l’élève (sur iPhone,
 * l’app installée et Safari sont séparés) : dit ce qui s’est passé et invite à revenir dans CoachOS.
 */
export default async function StravaDone({ searchParams }: { searchParams: Promise<{ r?: string; w?: string }> }) {
  const sp = await searchParams;
  const notice = STRAVA_NOTICES[isStravaNotice(sp.r) ? sp.r : 'erreur'];
  const wid = sp.w && isUuid(sp.w) ? sp.w : null;
  return (
    <PublicShell>
      <Stack gap={5}>
        <Heading level={1} size={2}>Strava</Heading>
        <Banner tone={notice.tone} title={notice.title}>{notice.body}</Banner>
        <Text muted>Tu peux fermer cette page et revenir dans l’application CoachOS : ton Profil se met à jour tout seul.</Text>
        <Cluster><LinkButton href={wid ? `/athlete/${wid}/setup#strava` : '/login'} variant="coach">Revenir à CoachOS</LinkButton></Cluster>
      </Stack>
    </PublicShell>
  );
}
