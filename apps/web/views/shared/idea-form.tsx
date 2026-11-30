'use client';

import { useEffect, useId, useState } from 'react';
import { Banner, Button, ChoiceGroup, Field, LinkButton, Stack, Text, Textarea } from '@/design';
import { mutate, newKey } from '@/components/api-client';
import s from './idea-form.module.css';

type Kind = 'idea' | 'problem';

/** Le chemin d’une page de l’application, sans paramètres (rien d’autre ne part avec le message). */
const pathOf = (v: string | null | undefined): string | null => {
  if (!v || !v.startsWith('/') || v.startsWith('//')) return null;
  return v.split(/[?#]/)[0] || null;
};

/** Pour l’œil : « /coach/…/planning » (les identifiants ne disent rien à personne). */
const shown = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…');

/**
 * D-211 · « Une idée, un souci ? » : un message à l’équipe CoachOS, en deux gestes. La page d’où il part est jointe
 * (chemin seul) pour comprendre sans demander. Lu par le fondateur, jamais par le coach ou les élèves de l’espace.
 */
export function IdeaForm({ wid, space, from }: { wid: string; space: 'coach' | 'athlete'; from: string | null }) {
  const id = useId();
  const [kind, setKind] = useState<Kind>('idea');
  const [message, setMessage] = useState('');
  const [key, setKey] = useState(newKey);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  // Sans « depuis », la page précédente du même site (lien direct ou ⌘K).
  const [page, setPage] = useState<string | null>(pathOf(from));
  useEffect(() => {
    if (page) return;
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.origin === window.location.origin && r.pathname !== window.location.pathname) setPage(pathOf(r.pathname));
    } catch { /* adresse illisible : la page reste inconnue */ }
  }, [page]);

  const send = async () => {
    if (message.trim().length < 3) { setError('Écris au moins quelques mots.'); return; }
    setState('busy');
    setError(null);
    const r = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/product-feedback`, { space, kind, message, ...(page ? { page } : {}) }, key);
    if (r.ok) { setState('sent'); return; }
    setState('idle');
    setError(r.kind === 'network' ? 'Pas de connexion : ton message est gardé ici, réessaie dans un instant.' : r.fields[0]?.rule ?? r.message);
  };

  if (state === 'sent') {
    return (
      <Stack gap={3} aria-live="polite" className={s.wrap}>
        <Banner tone="success" title="Merci, c’est envoyé.">Le fondateur de CoachOS lit chaque message. Il te répondra s’il a besoin d’en savoir plus.</Banner>
        <Stack gap={2}>
          {page ? <LinkButton href={page} variant="coach" icon="chevronLeft">Revenir où j’étais</LinkButton> : null}
          <Button variant="ghost" onClick={() => { setMessage(''); setKey(newKey()); setState('idle'); }}>Écrire un autre message</Button>
        </Stack>
      </Stack>
    );
  }
  return (
    <form className={s.wrap} onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Stack gap={4}>
        <ChoiceGroup legend="C’est…" name="kind" value={kind} onChange={setKind} columns={2}
          options={[{ value: 'idea', label: 'Une idée', icon: 'bolt' }, { value: 'problem', label: 'Un souci', icon: 'flag' }]} />
        <Field id={`${id}-msg`} label="Ton message" error={error}
          hint={kind === 'problem' ? 'Ce que tu faisais, ce qui s’est passé, ce que tu attendais.' : 'Ce qui te ferait gagner du temps, ou ce qui manque.'}>
          <Textarea id={`${id}-msg`} rows={6} maxLength={2000} value={message} invalid={Boolean(error)} hasHint
            onChange={(e) => { setMessage(e.target.value); if (error) setError(null); }} />
        </Field>
        <Text size="sm" muted>
          {space === 'athlete' ? 'Lu par l’équipe CoachOS, pas par ton coach.' : 'Lu par l’équipe CoachOS, pas par tes élèves.'}{' '}
          N’y mets pas de données de santé.{page ? <> La page d’où tu viens est jointe : <code className={s.page}>{shown(page)}</code>.</> : null}
        </Text>
        <Button type="submit" variant="coach" size="lg" icon="send" disabled={state === 'busy'}>{state === 'busy' ? 'Envoi…' : 'Envoyer'}</Button>
      </Stack>
    </form>
  );
}
