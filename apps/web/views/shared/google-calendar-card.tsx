'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AnchorButton, Badge, Banner, Button, Card, Cluster, FoldRow, Heading, Stack, Text } from '@/design';
import { useIntent } from '@/components/use-intent';
import { GOOGLE_NOTICES, type GoogleNotice } from './google-calendar-messages';

/**
 * décision 2026-12-12-google-agenda · Google Agenda, pour le coach (Calendrier › « Le mien ») et pour l’élève (Profil) : relier, synchroniser,
 * délier. Ce qui part chez Google et ce qui en revient est dit en clair, en deux lignes.
 */
export function GoogleCalendarCard({ wid, role, account, lastSyncAt, problem, timeZone, notice }: {
  wid: string; role: 'coach' | 'athlete'; account: string | null; lastSyncAt: string | null;
  problem: 'reconnect' | 'temporary' | null; timeZone: string; notice: GoogleNotice | null;
}) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ synced: boolean; pulled: number }>();
  const [confirm, setConfirm] = useState(false);
  const [shown, setShown] = useState<GoogleNotice | null>(notice);
  const [done, setDone] = useState<string | null>(null);
  const connected = Boolean(account);

  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [router]);

  async function sync() {
    setShown(null);
    const r = await run('POST', `/api/v1/workspaces/${wid}/google-calendar/sync`, {});
    if (r) { setDone(r.pulled ? `À jour · ${r.pulled} changement${r.pulled > 1 ? 's' : ''} repris de Google` : 'À jour'); router.refresh(); }
  }
  async function unlink() {
    const r = await run('DELETE', `/api/v1/workspaces/${wid}/google-calendar`, {});
    if (r) { setConfirm(false); setShown(null); setDone(null); router.refresh(); }
  }

  const when = lastSyncAt ? new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(lastSyncAt)) : null;
  const n = shown ? GOOGLE_NOTICES[shown] : null;
  const sends = role === 'coach'
    ? 'Tes rendez-vous et les courses de tes élèves vont dans un agenda « CoachOS » de ton Google Agenda.'
    : 'Tes séances, avec leurs consignes, et tes courses vont dans ton Google Agenda.';
  const back = role === 'coach'
    ? 'Déplace un rendez-vous dans Google : CoachOS suit. Tes heures occupées s’affichent ici, sans titre ni détail.'
    : 'Déplace une séance dans Google : CoachOS suit. Ton coach voit tes heures occupées, sans titre ni détail.';
  const connect = `/api/google/connect?w=${wid}`;

  const state = problem === 'reconnect' ? 'À relier à nouveau' : connected ? 'Relié' : 'À relier';
  const body = (
      <Stack gap={3}>
        {n ? <Banner tone={n.tone} title={n.title}>{n.body}</Banner> : null}
        {problem === 'reconnect' ? (
          <Banner tone="warning" title="Google a retiré l’accès">Relie ton compte à nouveau pour reprendre la synchronisation.</Banner>
        ) : null}
        <Text size="sm" muted>{sends} {back}</Text>
        {connected ? (
          <>
            <Text size="sm">
              Compte <strong>{account}</strong>{when ? ` · dernière mise à jour le ${when}` : ''}{problem === 'temporary' ? ' · Google n’a pas répondu, nouvel essai au prochain passage' : ''}.
            </Text>
            {done ? <Text size="sm" tone="success" role="status">{done}</Text> : null}
            {confirm ? (
              <Stack gap={2}>
                <Text size="sm">CoachOS n’écrira plus dans ton Google Agenda. L’agenda « CoachOS » y reste : supprime-le dans Google si tu veux.</Text>
                <Cluster gap={2}>
                  <Button variant="danger" size="sm" loading={pending} onClick={() => void unlink()}>Délier Google Agenda</Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Garder</Button>
                </Cluster>
              </Stack>
            ) : (
              <Cluster gap={2}>
                {problem === 'reconnect'
                  ? <AnchorButton href={connect} variant="coach" size="sm" icon="arrowUpRight">Relier à nouveau</AnchorButton>
                  : <Button size="sm" loading={pending} onClick={() => void sync()}>Synchroniser maintenant</Button>}
                <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>Délier</Button>
              </Cluster>
            )}
          </>
        ) : (
          <Cluster><AnchorButton href={connect} variant="coach" icon="arrowUpRight">Relier Google Agenda</AnchorButton></Cluster>
        )}
        {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
      </Stack>
  );
  if (role === 'athlete') return <FoldRow id="google" title="Google Agenda" value={state} open={Boolean(notice) || problem === 'reconnect'}>{body}</FoldRow>;
  return (
    <Card as="section" pad={4} aria-labelledby="google-title" id="google">
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="google-title">Google Agenda</Heading>
          {connected ? <Badge tone={problem === 'reconnect' ? 'warning' : 'success'} dot>{state}</Badge> : null}
        </Cluster>
        {body}
      </Stack>
    </Card>
  );
}
