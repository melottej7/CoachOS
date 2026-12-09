'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { formatShortDate } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { AnchorButton, Badge, Banner, Button, Card, Cluster, Disclosure, Heading, Input, MenuItem, MenuLink, Popover, Stack, Text } from '@/design';
import r from './roster.module.css';
import { ErrorSummary } from '@/views/error-summary';

export interface JoinLinkData { id: string; url: string; paused: boolean; createdAt: string; arrivals: number }

/**
 * D-217 · Le lien d’invitation unique de l’espace, en tête de la page Élèves (propriétaire seulement) : le créer, le copier,
 * le partager (feuille de partage du téléphone, WhatsApp), le mettre en pause ou le changer.
 */
export function JoinLinkCard({ wid, link, coachFirstName, pushDevices = 0, footer, compact = false }: {
  wid: string; link: JoinLinkData | null; coachFirstName: string; pushDevices?: number;
  /** Accueil (D-219) : les autres façons d’ajouter un élève, sous le lien. */
  footer?: ReactNode;
  /** Page Élèves (l’essentiel d’abord, 9 déc. 2026) : une ligne « Lien d’invitation · actif » + « Copier » ; le reste dans « ⋯ ». */
  compact?: boolean;
}) {
  const router = useRouter();
  const { run, pending, error } = useIntent<JoinLinkData>();
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  useEffect(() => { setCanShare(typeof navigator.share === 'function'); }, []);
  useEffect(() => { setCopied(false); setConfirmChange(false); }, [link?.url]);

  const url = `/api/v1/workspaces/${wid}/join-link`;
  async function create() {
    if (await run('POST', url, {})) router.refresh();
  }
  async function setPaused(paused: boolean) {
    if (await run('PATCH', url, { paused })) router.refresh();
  }
  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      // Presse-papiers refusé : le lien est sélectionné, il reste à le copier à la main.
      const field = document.getElementById('join-link') as HTMLInputElement | null;
      field?.select();
      setCopied(false);
    }
  }

  const message = link ? `${coachFirstName} t’invite sur CoachOS pour retrouver tes séances et lui envoyer tes retours. Crée ton compte ici : ${link.url}` : '';
  if (compact) {
    const state = !link ? 'pas encore créé' : link.paused ? 'en pause' : 'actif';
    return (
      <section className={r.joinRow} aria-labelledby="join-link-title" data-tour="join-link">
        <div className={r.joinLine}>
          <div className={r.joinText}>
            <Heading level={2} size={4} id="join-link-title" className={r.joinTitle}>Lien d’invitation</Heading>
            <span className={link?.paused ? r.joinPaused : undefined}> · {state}</span>
            {link ? (
              <span className="ds-hide-narrow">
                {' · '}{link.arrivals ? `${link.arrivals} élève${link.arrivals > 1 ? 's' : ''} arrivé${link.arrivals > 1 ? 's' : ''} par ce lien` : 'personne encore arrivé'}
              </span>
            ) : null}
          </div>
          {!link ? (
            <Button size="sm" icon="plus" loading={pending} onClick={() => void create()}>Créer le lien</Button>
          ) : (
            <Cluster gap={2} nowrap>
              <Button size="sm" icon={copied ? 'check' : 'copy'} onClick={() => void copy()}>{copied ? 'Copié' : 'Copier'}</Button>
              <Popover label="Plus d’options pour le lien" icon="more" iconOnly>
                {(close) => confirmChange ? (
                  <Stack gap={2}>
                    <Text size="sm" strong>L’ancien lien ne marchera plus : il faudra envoyer le nouveau.</Text>
                    <MenuItem tone="danger" icon="repeat" disabled={pending} onClick={() => { void create().then(close); }}>Oui, changer de lien</MenuItem>
                    <MenuItem onClick={() => setConfirmChange(false)}>Annuler</MenuItem>
                  </Stack>
                ) : (
                  <>
                    {canShare ? <MenuItem icon="send" onClick={() => { close(); void navigator.share({ title: 'Rejoins-moi sur CoachOS', text: message }).catch(() => undefined); }}>Partager…</MenuItem> : null}
                    <MenuLink icon="chat" href={`https://wa.me/?text=${encodeURIComponent(message)}`} external>WhatsApp</MenuLink>
                    <MenuItem icon={link.paused ? 'play' : 'pause'} disabled={pending} onClick={() => { close(); void setPaused(!link.paused); }}>{link.paused ? 'Réactiver le lien' : 'Mettre en pause'}</MenuItem>
                    <MenuItem icon="repeat" onClick={() => setConfirmChange(true)}>Changer de lien</MenuItem>
                    {!pushDevices ? <MenuLink icon="bell" href={`/coach/${wid}/notifications#rappels`}>Alerte à chaque arrivée</MenuLink> : null}
                    <MenuLink icon="info" href={`/coach/${wid}/aide/lien-invitation`}>Comment ça marche</MenuLink>
                  </>
                )}
              </Popover>
            </Cluster>
          )}
        </div>
        {link ? <input id="join-link" className="ds-visually-hidden" readOnly value={link.url} tabIndex={-1} aria-label="Lien d’invitation de ton espace" /> : null}
        <ErrorSummary error={error} />
        {link?.paused ? <Text size="sm" muted>Lien en pause : personne ne peut s’inscrire. Réactive-le dans « ⋯ », le même lien remarchera.</Text> : null}
      </section>
    );
  }
  return (
    <Card as="section" pad={5} aria-labelledby="join-link-title" data-tour="join-link">
      <Stack gap={4}>
        <Cluster between gap={2}>
          <Cluster gap={2} align="baseline">
            <Heading level={2} size={4} id="join-link-title">Ton lien d’invitation</Heading>
          </Cluster>
          {link ? <Badge tone={link.paused ? 'warning' : 'success'} dot>{link.paused ? 'En pause' : 'Actif'}</Badge> : null}
        </Cluster>
        <Text muted>
            Un seul lien pour tous tes élèves : envoie-le sur WhatsApp, par SMS ou dans ton groupe. Chacun crée son compte avec son adresse et son mot de passe, et arrive dans ta liste. Tu n’as rien à saisir.{' '}
            <Link href={`/coach/${wid}/aide/lien-invitation`}>Comment ça marche</Link>
          </Text>
        <ErrorSummary error={error} />
        {!link ? (
          <Cluster gap={2}>
            <Button variant="primary" icon="plus" loading={pending} onClick={() => void create()}>Créer mon lien d’invitation</Button>
          </Cluster>
        ) : (
          <Stack gap={3}>
            {link.paused ? (
              <Banner tone="warning" title="Lien en pause">Personne ne peut s’inscrire avec ce lien. Réactive-le pour accueillir de nouveaux élèves : le même lien remarchera.</Banner>
            ) : null}
            <label className="ds-visually-hidden" htmlFor="join-link">Lien d’invitation de ton espace</label>
            <Input id="join-link" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
            <Cluster gap={2}>
              <Button variant="primary" icon={copied ? 'check' : 'copy'} onClick={() => void copy()}>{copied ? 'Lien copié' : 'Copier le lien'}</Button>
              {canShare ? (
                <Button icon="send" onClick={() => void navigator.share({ title: 'Rejoins-moi sur CoachOS', text: message }).catch(() => undefined)}>Partager…</Button>
              ) : null}
              <AnchorButton href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" icon="chat">WhatsApp</AnchorButton>
            </Cluster>
            <Text size="sm" muted>
              {link.arrivals ? `${link.arrivals} élève${link.arrivals > 1 ? 's' : ''} arrivé${link.arrivals > 1 ? 's' : ''} par ce lien` : 'Personne n’est encore arrivé par ce lien'} · créé le {formatShortDate(link.createdAt.slice(0, 10))}
            </Text>
            {/* D-218 : comment le coach est prévenu d’une arrivée, et ce qu’il manque pour l’être sur son téléphone. */}
            {pushDevices ? (
              <Text size="sm" muted>À chaque arrivée, tu es prévenu·e : notification dans CoachOS, e-mail et rappel sur ton téléphone.</Text>
            ) : (
              <Banner tone="info" title="Être prévenu·e sur ton téléphone">
                À chaque arrivée, tu reçois déjà une notification dans CoachOS et un e-mail. Pour une alerte sur ton téléphone : ouvre CoachOS installée sur ton écran d’accueil › Notifications › « Activer les rappels sur cet appareil ».{' '}
                <Link href={`/coach/${wid}/notifications#rappels`}>Activer les rappels</Link>
              </Banner>
            )}
            <Disclosure summary="Mettre en pause ou changer de lien">
              <Stack gap={3}>
                <Text size="sm">
                  <strong>En pause</strong> : personne ne peut s’inscrire ; tu le réactives quand tu veux. <strong>Changer de lien</strong> : l’ancien ne marche plus du tout, utile s’il a circulé trop loin. Les élèves déjà arrivés restent dans les deux cas.
                </Text>
                {confirmChange ? (
                  <Stack gap={2}>
                    <Text size="sm" strong>Changer de lien ? L’ancien lien ne marchera plus : il faudra envoyer le nouveau.</Text>
                    <Cluster gap={2}>
                      <Button variant="danger" size="sm" loading={pending} onClick={() => void create()}>Oui, changer de lien</Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmChange(false)}>Annuler</Button>
                    </Cluster>
                  </Stack>
                ) : (
                  <Cluster gap={2}>
                    <Button size="sm" loading={pending} onClick={() => void setPaused(!link.paused)}>{link.paused ? 'Réactiver le lien' : 'Mettre en pause'}</Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmChange(true)}>Changer de lien</Button>
                  </Cluster>
                )}
              </Stack>
            </Disclosure>
          </Stack>
        )}
        {footer}
      </Stack>
    </Card>
  );
}
