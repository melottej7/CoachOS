import { Heading, LinkButton, PublicShell, Stack, Text } from '@/design';
import { OpenRecoveryLink } from '@/views/auth/open-recovery-link';

export const metadata = { title: 'Ouverture du lien' };
export const dynamic = 'force-dynamic';

/** Passage d’une seconde entre le lien de l’e-mail et « Nouveau mot de passe ». */
export default function RecoveryLink() {
  return (
    <PublicShell home="/login">
      <Stack gap={6}>
        <Stack gap={1}>
          <Heading level={1} size={1}>Ouverture du lien…</Heading>
          <Text muted>Tu vas pouvoir choisir ton nouveau mot de passe.</Text>
        </Stack>
        <OpenRecoveryLink />
        <noscript>Active JavaScript dans ce navigateur, puis demande un nouveau lien.</noscript>
        <LinkButton href="/forgot-password" variant="ghost">Rien ne se passe ? Demander un nouveau lien</LinkButton>
      </Stack>
    </PublicShell>
  );
}
