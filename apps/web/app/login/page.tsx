import Link from 'next/link';
import { redirect } from 'next/navigation';
import { demoAuthEnabled, getActor } from '@/server/auth/session';
import { safeNext, supabaseConfigured } from '@/server/supabase/server';
import { Banner, Button, Divider, EntryShell, Field, Heading, Input, LinkButton, PasswordInput, Stack, Text } from '@/design';
import { waitSentence } from '@/server/rate-limit';

export const metadata = { title: 'Connexion' };
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  credentials: 'Adresse e-mail ou mot de passe incorrect.',
  rate: 'Trop de tentatives rapprochées. Patiente une minute avant de réessayer.',
  link: 'Ce lien n’est plus valable (déjà utilisé ou expiré). Recommence la demande.',
  browser: 'Ce lien s’est ouvert dans un autre navigateur que celui de ta demande. Connecte-toi ici avec ton adresse et ton mot de passe.',
};
/** D-162 : la limite atteinte donne le temps d’attente réel ; sans lui (limite de Supabase), la phrase générale. */
const errorText = (sp: { error?: string; wait?: string }) =>
  sp.error === 'rate' ? (waitSentence(sp.wait) ?? ERRORS.rate) : sp.error ? ERRORS[sp.error] : undefined;
const NOTICES: Record<string, string> = {
  confirm: 'Compte créé. Confirme ton adresse depuis l’e-mail reçu, puis connecte-toi.',
};

/** X02, refonte Chrono (D-156), portail d’entrée (décision 2026-12-08-portail-entree) : connexion par adresse et mot de passe (D-020). Formulaire classique : marche sans JavaScript. */
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; wait?: string; notice?: string }> }) {
  if (!supabaseConfigured()) redirect('/demo');
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const actor = await getActor();
  if (actor?.source === 'supabase') redirect(next === '/' ? '/choose-workspace' : next);
  const q = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <EntryShell>
      <Stack gap={4}>
        <Heading level={1} size={1}>Connexion</Heading>
        {errorText(sp) ? <Banner tone="danger">{errorText(sp)}</Banner> : null}
        {sp.notice && NOTICES[sp.notice] ? <Banner tone="success">{NOTICES[sp.notice]}</Banner> : null}
        <form action="/auth/login" method="post">
          <Stack gap={4}>
            <input type="hidden" name="next" value={next} />
            <Field id="email" label="Adresse e-mail">
              <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus />
            </Field>
            <Field id="password" label="Mot de passe">
              <PasswordInput id="password" autoComplete="current-password" />
            </Field>
            <Button type="submit" variant="primary" size="lg" block>Se connecter</Button>
            <Text size="sm"><Link href="/forgot-password">Mot de passe oublié ?</Link></Text>
          </Stack>
        </form>
        <Divider />
        <LinkButton href={`/signup${q}`} icon="plus" block>Créer un compte coach</LinkButton>
        <Text size="sm" muted>Élève ? Ouvre le lien d’invitation de ton coach.</Text>
        {demoAuthEnabled() ? <Text size="sm" muted>Développement : <Link href="/demo">identités de démonstration</Link>.</Text> : null}
      </Stack>
    </EntryShell>
  );
}
