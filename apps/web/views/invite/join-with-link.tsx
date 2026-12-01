'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { CoachCardData } from '@/components/coach-card';
import { fieldError, useIntent } from '@/components/use-intent';
import { AccentScope, Banner, Button, Card, Checkbox, Field, Grid, Input, LinkButton, PasswordInput, Skeleton, Stack, Text } from '@/design';
import { CoachIdentity } from '@/views/coach-profile';
import { ErrorSummary } from '@/views/error-summary';

const KEY = 'coachos_pending_join';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

function readSaved(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { token?: string; at?: number };
    if (!v.token || !v.at || Date.now() - v.at > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return v.token;
  } catch {
    return null;
  }
}
function forget() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible : rien à effacer */
  }
}
const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

type Joined = { workspaceId: string; athleteId: string; already: boolean };
type You = { role: 'athlete' | 'coach'; workspaceId: string } | null;
type Preview = { state: 'loading' } | { state: 'ok'; workspace: CoachCardData; you: You } | { state: 'dead'; message: string } | { state: 'unknown' };

const landing = (j: Joined) => (j.already ? `/athlete/${j.workspaceId}` : `/athlete/${j.workspaceId}/setup?first=1`);

/** Case de la politique de confidentialité, jamais pré-cochée ; le serveur la vérifie aussi (D-217). */
function PrivacyCheck({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <Stack gap={1}>
      <Checkbox
        id="privacyAccepted"
        checked={checked}
        onChange={onChange}
        label={<span>J’ai lu la <Link href="/confidentialite" target="_blank">politique de confidentialité</Link> et j’accepte que mon coach voie mes séances et mes retours.</span>}
      />
      {error ? <Text size="sm" tone="danger">{error}</Text> : null}
    </Stack>
  );
}

/**
 * D-217 · Rejoindre un coach par le lien unique de son espace. Le jeton arrive dans le fragment (#token=…) : il n’est
 * jamais envoyé au serveur dans l’URL ; il est gardé dans ce navigateur le temps de la connexion, puis effacé.
 */
export function JoinWithLink({ signedInAs, loginEnabled }: { signedInAs: string | null; loginEnabled: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [opened, setOpened] = useState(0);
  const [preview, setPreview] = useState<Preview>({ state: 'loading' });
  const [accepted, setAccepted] = useState(false);
  const { run, pending, error } = useIntent<Joined>();

  useEffect(() => {
    const read = (first: boolean) => {
      const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('token');
      if (fromHash) {
        try {
          localStorage.setItem(KEY, JSON.stringify({ token: fromHash, at: Date.now() }));
        } catch {
          /* navigation privée : le jeton reste en mémoire pour cet onglet */
        }
        window.history.replaceState(null, '', window.location.pathname);
        setToken(fromHash);
        setOpened((n) => n + 1);
        return;
      }
      if (first) setToken(readSaved());
    };
    read(true);
    // Lien rouvert dans un onglet déjà sur cette page : seule la fin de l’adresse change, la page relit le lien.
    const onHash = () => read(false);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setPreview({ state: 'loading' });
    fetch('/api/v1/join/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (r) => {
        const b = (await r.json().catch(() => null)) as { workspace?: CoachCardData; you?: You; error?: { message?: string } } | null;
        if (!alive) return;
        if (r.ok && b?.workspace) setPreview({ state: 'ok', workspace: b.workspace, you: b.you ?? null });
        else if (r.status === 404 || r.status === 409) setPreview({ state: 'dead', message: b?.error?.message ?? 'Ce lien d’invitation n’est pas valable.' });
        else setPreview({ state: 'unknown' });
      })
      .catch(() => { if (alive) setPreview({ state: 'unknown' }); });
    return () => { alive = false; };
  }, [token, opened]);

  async function join() {
    if (!token) return;
    const done = await run('POST', '/api/v1/join/accept', { token, privacyAccepted: accepted, timeZone: browserTimeZone() });
    if (done) {
      forget();
      router.push(landing(done));
    }
  }

  if (token === undefined || (token && preview.state === 'loading')) {
    return (
      <Stack gap={3} aria-busy="true">
        <Skeleton height={96} radius={16} />
        <Text muted>Lecture du lien…</Text>
      </Stack>
    );
  }
  if (token === null) {
    return (
      <Banner tone="warning" title="Ce lien est incomplet">
        Ouvre de nouveau le lien que ton coach t’a envoyé, en entier, ou demande-le-lui encore une fois.
      </Banner>
    );
  }
  if (preview.state === 'dead') {
    return (
      <Stack gap={4}>
        <Banner tone="warning" title="Ce lien ne marche plus">{preview.message}</Banner>
        {signedInAs ? null : <Text size="sm" muted>Tu as déjà un compte ? <Link href="/login">Se connecter</Link></Text>}
      </Stack>
    );
  }

  const intro = preview.state === 'ok' ? (
    <AccentScope accent={(preview.workspace.profile as { accent?: string } | null)?.accent ?? 'emerald'}>
      <section aria-label="Espace qui t’invite">
        <Card tinted pad={5}><CoachIdentity data={preview.workspace} eyebrow="Ton coach t’invite" level={2} /></Card>
      </section>
    </AccentScope>
  ) : null;
  const you = preview.state === 'ok' ? preview.you : null;

  if (you?.role === 'athlete') {
    return (
      <Stack gap={5}>
        {intro}
        <Banner tone="success" title="Tu fais déjà partie de cet espace">Inutile de recommencer : tes séances t’attendent.</Banner>
        <LinkButton href={`/athlete/${you.workspaceId}`} variant="primary" size="lg" block onClick={forget}>Ouvrir mes séances</LinkButton>
      </Stack>
    );
  }
  if (you?.role === 'coach') {
    return (
      <Stack gap={5}>
        {intro}
        <Banner tone="info" title="C’est ton lien d’invitation">
          Partage-le à tes élèves : chacun crée son compte et arrive dans ta liste. Pour l’essayer toi-même, ouvre-le dans une fenêtre de navigation privée.
        </Banner>
        <LinkButton href={`/coach/${you.workspaceId}/athletes`} variant="secondary" block onClick={forget}>Revenir à mes élèves</LinkButton>
      </Stack>
    );
  }

  if (!signedInAs) {
    return <Stack gap={5}>{intro}<SignedOutJoin token={token} loginEnabled={loginEnabled} /></Stack>;
  }
  return (
    <Stack gap={5}>
      {intro}
      <Stack gap={4}>
        <Text size="md">Tu vas rejoindre cet espace avec le compte <strong>{signedInAs}</strong>.</Text>
        <ErrorSummary error={error?.kind === 'error' && error.fields.length ? null : error} onRetry={() => void join()} />
        <PrivacyCheck checked={accepted} onChange={setAccepted} error={fieldError(error, 'privacyAccepted')} />
      </Stack>
      <Stack gap={2}>
        <Button variant="primary" size="lg" block loading={pending} onClick={() => void join()}>Rejoindre l’espace</Button>
        <form action="/auth/signout" method="post">
          <input type="hidden" name="next" value="/rejoindre" />
          <Button type="submit" variant="ghost" block>Ce n’est pas ton compte ? Changer de compte</Button>
        </form>
      </Stack>
    </Stack>
  );
}

/** Pas encore connecté·e : créer son compte (cas courant) ou se connecter à un compte existant, puis rejoindre. */
function SignedOutJoin({ token, loginEnabled }: { token: string; loginEnabled: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<'create' | 'login'>('create');
  const [accepted, setAccepted] = useState(false);
  const { run, pending, error } = useIntent<Joined>();

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const done = await run('POST', '/auth/join-register', {
      token,
      firstName: String(f.get('firstName') ?? ''),
      lastName: String(f.get('lastName') ?? ''),
      email: String(f.get('email') ?? ''),
      password: String(f.get('password') ?? ''),
      privacyAccepted: accepted,
      ...(browserTimeZone() ? { timeZone: browserTimeZone() } : {}),
    });
    if (done) {
      forget();
      router.push(landing(done));
      router.refresh();
    }
  }

  if (mode === 'login') {
    return (
      <Card pad={5}>
        <Stack gap={5}>
          <Text>Connecte-toi avec ton compte CoachOS. Tu reviendras ensuite ici pour rejoindre l’espace.</Text>
          {loginEnabled ? (
            <form action="/auth/login" method="post"><Stack gap={4}>
              <input type="hidden" name="next" value="/rejoindre" />
              <Field id="login-email" label="Adresse e-mail">
                <Input id="login-email" name="email" type="email" autoComplete="email" inputMode="email" required />
              </Field>
              <Field id="login-password" label="Mot de passe">
                <PasswordInput id="login-password" autoComplete="current-password" />
              </Field>
              <Button type="submit" variant="primary" size="lg" block>Se connecter</Button>
              <Text size="sm" muted><Link href="/forgot-password">Mot de passe oublié ?</Link></Text>
            </Stack></form>
          ) : (
            <LinkButton href="/demo" variant="primary" size="lg" block>Choisir une identité de démonstration</LinkButton>
          )}
          <Button variant="ghost" block onClick={() => setMode('create')}>Je n’ai pas encore de compte</Button>
        </Stack>
      </Card>
    );
  }

  const firstError = fieldError(error, 'firstName');
  const lastError = fieldError(error, 'lastName');
  const emailError = fieldError(error, 'email');
  const passwordError = fieldError(error, 'password');
  const privacyError = fieldError(error, 'privacyAccepted');
  return (
    <Card pad={5}>
      <Stack gap={5}>
        <Text>Crée ton compte avec ton adresse e-mail et choisis ton mot de passe. 1 minute.</Text>
        <ErrorSummary error={error} labels={{ firstName: 'Prénom', lastName: 'Nom', privacyAccepted: 'Politique de confidentialité' }} ids={{ privacyAccepted: 'privacyAccepted' }} />
        <form onSubmit={create} noValidate><Stack gap={4}>
          <Grid min={160} gap={4}>
            <Field id="firstName" label="Prénom" error={firstError}>
              <Input id="firstName" name="firstName" autoComplete="given-name" required maxLength={50} invalid={!!firstError} />
            </Field>
            <Field id="lastName" label="Nom" error={lastError}>
              <Input id="lastName" name="lastName" autoComplete="family-name" required maxLength={50} invalid={!!lastError} />
            </Field>
          </Grid>
          <Field id="email" label="Adresse e-mail" error={emailError}>
            <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={254} invalid={!!emailError} />
          </Field>
          <Field id="password" label="Mot de passe" hint={passwordError ? undefined : '8 caractères minimum'} error={passwordError}>
            <PasswordInput id="password" autoComplete="new-password" minLength={8} hasHint={!passwordError} invalid={!!passwordError} />
          </Field>
          <PrivacyCheck checked={accepted} onChange={setAccepted} error={privacyError} />
          <Button type="submit" variant="primary" size="lg" block loading={pending}>Créer mon compte et rejoindre</Button>
          <Button variant="ghost" block onClick={() => setMode('login')}>J’ai déjà un compte</Button>
        </Stack></form>
      </Stack>
    </Card>
  );
}
