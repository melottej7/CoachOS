'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AnchorButton, Badge, Banner, Button, Card, Cluster, Heading, Stack, Text } from '@/design';
import { useIntent } from '@/components/use-intent';
import { STRAVA_NOTICES, type StravaNotice } from './strava-messages';
import s from './strava-card.module.css';

/**
 * D-260 · Strava dans le Profil de l’élève : relier, voir depuis quand, délier. Ce que voit son coach est dit en clair.
 * De retour dans l’app installée après l’écran de Strava (ouvert à part sur iPhone), la carte se met à jour seule.
 */
export function StravaCard({ wid, connected, connectedAt, timeZone, notice }: {
  wid: string; connected: boolean; connectedAt: string | null; timeZone: string; notice: StravaNotice | null;
}) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ connected: boolean }>();
  const [confirm, setConfirm] = useState(false);
  const [shown, setShown] = useState<StravaNotice | null>(notice);

  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [router]);

  async function unlink() {
    const r = await run('DELETE', `/api/v1/workspaces/${wid}/strava`, {});
    if (r) { setConfirm(false); setShown(null); router.refresh(); }
  }

  const since = connectedAt ? new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', timeZone }).format(new Date(connectedAt)) : null;
  const n = shown ? STRAVA_NOTICES[shown] : null;

  return (
    <Card as="section" pad={5} aria-labelledby="strava-title" id="strava" className={s.card}>
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="strava-title">Strava</Heading>
          {connected ? <Badge tone="success" dot>Relié</Badge> : null}
        </Cluster>
        {n ? <Banner tone={n.tone} title={n.title}>{n.body}</Banner> : null}
        {connected ? (
          <>
            <Text size="sm" muted>
              {since ? `Relié depuis le ${since}. ` : ''}Dans ton retour, « Depuis Strava » te montre tes sorties : tu choisis la bonne, elle seule part chez ton coach.
            </Text>
            {confirm ? (
              <Stack gap={2}>
                <Text size="sm">CoachOS ne lira plus ton compte Strava. Tes retours déjà envoyés restent tels quels.</Text>
                <Cluster gap={2}>
                  <Button variant="danger" size="sm" loading={pending} onClick={() => void unlink()}>Délier Strava</Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Garder</Button>
                </Cluster>
              </Stack>
            ) : (
              <Cluster><Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>Délier Strava</Button></Cluster>
            )}
          </>
        ) : (
          <>
            <Text size="sm" muted>
              Relie ton compte : tes sorties Strava se retrouvent dans tes retours, sans rien recopier. Tu choisis chaque activité envoyée à ton coach ; les autres restent chez toi. Rien ne part à une IA.
            </Text>
            <Cluster><AnchorButton href={`/api/strava/connect?w=${wid}`} variant="coach" icon="arrowUpRight">Relier mon compte Strava</AnchorButton></Cluster>
          </>
        )}
        {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
      </Stack>
    </Card>
  );
}
