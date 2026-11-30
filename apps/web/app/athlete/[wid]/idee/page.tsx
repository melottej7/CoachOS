import { Heading, Stack, Text } from '@/design';
import { IdeaForm } from '@/views/shared/idea-form';

export const metadata = { title: 'Une idée, un souci ?' };

/** D-211 · « Une idée, un souci ? » : un message à l’équipe CoachOS, avec la page d’où il part. L’accès à l’espace est vérifié par la mise en page. */
export default async function AthleteIdea({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ depuis?: string }> }) {
  const { wid } = await params;
  const { depuis } = await searchParams;
  return (
    <Stack gap={5}>
      <Stack gap={2}>
        <Heading level={1} size={1}>Une idée, un souci ?</Heading>
        <Text muted>Dis-le en quelques mots : chaque message aide à rendre CoachOS plus simple.</Text>
      </Stack>
      <IdeaForm wid={wid} space="athlete" from={typeof depuis === 'string' ? depuis : null} />
    </Stack>
  );
}
