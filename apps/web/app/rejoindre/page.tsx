import Link from 'next/link';
import { getActor } from '@/server/auth/session';
import { supabaseConfigured } from '@/server/supabase/server';
import { Heading, PublicShell, Stack, Text } from '@/design';
import s from '@/views/athlete/install-guide.module.css';
import { JoinWithLink } from '@/views/invite/join-with-link';

export const metadata = { title: 'Rejoindre ton coach' };
export const dynamic = 'force-dynamic';

/** D-217 · Lien d’invitation unique de l’espace : l’élève crée son compte lui-même, ou se connecte, puis arrive chez son coach. */
export default async function Rejoindre() {
  const actor = await getActor();
  return (
    <PublicShell>
      <Stack gap={6}>
        <Stack gap={2}>
          <Heading level={1} size={1}>Rejoindre ton coach</Heading>
          <Text size="md" muted>Ton coach t’invite sur CoachOS pour retrouver tes séances sur ton téléphone et lui envoyer tes retours.</Text>
        </Stack>
        <JoinWithLink signedInAs={actor?.displayName ?? null} loginEnabled={supabaseConfigured()} />
        {/* D-171 : ce qui va se passer, avant de commencer. */}
        <Stack as="section" gap={3} aria-labelledby="join-steps">
          <Heading level={2} size={4} id="join-steps">Comment ça se passe</Heading>
          <ol className={s.steps}>
            <li><span className={s.num} aria-hidden="true">1</span><span><strong>Crée ton compte</strong> avec ton adresse e-mail et un mot de passe. 1 minute.</span></li>
            <li><span className={s.num} aria-hidden="true">2</span><span><strong>Fais connaissance</strong> : quelques questions pour que ton coach prépare un programme qui te ressemble. Aucune question sur ta santé.</span></li>
            <li><span className={s.num} aria-hidden="true">3</span><span><strong>Installe CoachOS sur ton téléphone</strong> : on te montre où toucher, étape par étape, puis un guide te fait faire le tour.</span></li>
          </ol>
        </Stack>
        <Text size="sm" muted>Tes données ne sont vues que par ton coach : <Link href="/confidentialite">comment CoachOS les protège</Link>.</Text>
      </Stack>
    </PublicShell>
  );
}
