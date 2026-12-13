'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EMAIL_PREFERENCES, EMAIL_PREFERENCE_LABELS, type EmailPreference, type NotificationKind } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Badge, Button, ChoiceGroup, Cluster, EmptyState, Icon, Stack, Text, type IconName } from '@/design';
import { cx } from '@/design/cx';
import s from './notifications.module.css';
import d from '@/design/disclosure.module.css';

// D-067, D-118, refonte Chrono (D-137) : centre de notifications, rappels sur l’appareil et e-mails. Aucun contenu de message.

const ICON: Record<NotificationKind, IconName> = { workouts_published: 'calendar', message: 'chat', feedback: 'check', bilan_submitted: 'edit', group_message: 'users', athlete_joined: 'user' };
const when = (iso: string, tz: string) => new Intl.DateTimeFormat('fr-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date(iso));

export function NotificationList({ wid, items, timeZone, role = 'athlete' }: {
  wid: string; timeZone: string; role?: 'athlete' | 'coach';
  items: { id: string; kind: NotificationKind; text: string; createdAt: string; read: boolean }[];
}) {
  const router = useRouter();
  const all = useIntent<unknown>();
  const unread = items.filter((n) => !n.read).length;
  // L’essentiel d’abord (9 déc. 2026) : les 10 plus récentes, les suivantes à la demande.
  const [shown, setShown] = useState(10);
  if (!items.length) return <EmptyState icon="bell" title="Rien de neuf">{role === 'coach' ? 'Tu seras prévenu·e ici quand un élève arrive par ton lien, envoie un retour, un bilan ou un message.' : 'Tu seras prévenu·e ici quand ton coach publie une séance ou t’écrit.'}</EmptyState>;
  return (
    <Stack gap={3}>
      <Cluster between gap={2}>
        <Text size="sm" muted>{unread ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Tout est lu.'}</Text>
        {unread ? <Button size="sm" loading={all.pending} icon="check"
          onClick={async () => { if (await all.run('POST', `/api/v1/workspaces/${wid}/notifications/read-all`, {})) router.refresh(); }}>Tout marquer lu</Button> : null}
      </Cluster>
      <ul className={s.list}>
        {items.slice(0, shown).map((n) => (
          <li key={n.id}>
            <a href={`/n/${wid}/${n.id}`} className={cx(s.row, !n.read && s.unread)}>
              <span className={s.icon} aria-hidden="true"><Icon name={ICON[n.kind]} size={18} /></span>
              <span className={s.text}>
                <span className={s.what}>{n.text}{n.read ? null : <span className="ds-visually-hidden"> (non lue)</span>}</span>
                <span className={s.when}>{when(n.createdAt, timeZone)}</span>
              </span>
              {n.read ? null : <span className={s.dot} aria-hidden="true" />}
            </a>
          </li>
        ))}
      </ul>
      {items.length > shown ? (
        <Cluster><Button size="sm" variant="ghost" onClick={() => setShown((v) => v + 20)}>Voir plus ({items.length - shown})</Button></Cluster>
      ) : null}
    </Stack>
  );
}

/**
 * L’essentiel d’abord (9 déc. 2026, retour de Jérôme : « je dois descendre tout en bas ») : les réglages en haut de la
 * page, repliés en une ligne qui dit l’état ; ouverts d’office si l’adresse vise #rappels ou #emails.
 */
export function SettingsFold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!ref.current || !['#rappels', '#emails'].includes(window.location.hash)) return;
    ref.current.open = true;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <details ref={ref} className={d.details}>
      <summary className={d.summary}><Icon name="chevronRight" size={18} />{summary}</summary>
      <div className={d.body}><Stack gap={6}>{children}</Stack></div>
    </details>
  );
}

export function NotificationSettings({ wid, email }: { wid: string; email: EmailPreference }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<unknown>();
  const [value, setValue] = useState(email);
  const [saved, setSaved] = useState(false);
  return (
    <Stack gap={3}>
      <ChoiceGroup legend="E-mails" hideLegend name="notif-email" columns={1} value={value} disabled={pending}
        options={EMAIL_PREFERENCES.map((p) => ({ value: p, label: EMAIL_PREFERENCE_LABELS[p] }))}
        onChange={async (p) => {
          setValue(p); setSaved(false);
          if (await run('PUT', `/api/v1/workspaces/${wid}/notification-settings`, { email: p })) { setSaved(true); router.refresh(); }
        }} />
      <Text size="sm" muted>Les e-mails ne contiennent jamais le texte d’un message : seulement ce qui s’est passé et un lien. Les invitations et la sécurité du compte restent toujours envoyées.</Text>
      {saved ? <Text size="sm" tone="success" role="status">Réglage enregistré.</Text> : null}
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
    </Stack>
  );
}

type PushState = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

function toKey(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function iosNotInstalled(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]);

/**
 * D-118 · Rappels sur cet appareil : un abonnement push par navigateur et par espace. Activer = permission du
 * navigateur puis enregistrement sur le serveur ; désactiver = oubli côté serveur puis côté navigateur.
 */
export function PushSettings({ wid, publicKey, devices, role = 'athlete' }: { wid: string; publicKey: string | null; devices: number; role?: 'athlete' | 'coach' }) {
  const { run, pending, error } = useIntent<{ id: string; devices: number } | { removed: boolean }>();
  const [state, setState] = useState<PushState>('checking');
  const [count, setCount] = useState(devices);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const probe = useIntent<{ ok: boolean; status: number | null; reason: string | null } | { id: string; devices: number }>();
  const url = `/api/v1/workspaces/${wid}/push-subscriptions`;

  /** Envoie une notification d’essai à cet appareil et dit clairement ce que le service du téléphone a répondu. */
  async function test(sub: PushSubscription) {
    setProblem(null); setSentOk(false);
    const r = await probe.run('POST', `${url}/test`, { endpoint: sub.endpoint });
    if (!r || !('ok' in r)) { setProblem('L’essai n’a pas pu partir. Vérifie ta connexion, puis touche « Tester ».'); return; }
    if (r.ok) { setSentOk(true); return; }
    if (r.status === 404 || r.status === 410) {
      await sub.unsubscribe().catch(() => undefined);
      setState('off');
      setProblem('Ton téléphone avait oublié cet abonnement. Touche « Activer » pour le refaire.');
      return;
    }
    const what = r.status ? `a refusé l’envoi (code ${r.status}${r.reason ? `, ${r.reason}` : ''})` : 'n’a pas pu être joint par le serveur';
    setProblem(`Le service de notifications de ton téléphone ${what}. Envoie cette phrase à CoachOS par « Une idée, un souci ? » : c’est un réglage du serveur à corriger.`);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || !window.isSecureContext) {
        if (alive) setState(iosNotInstalled() ? 'ios-install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') { if (alive) setState('denied'); return; }
      try {
        const reg = await ready();
        if (!reg) { if (alive) setState('unsupported'); return; }
        const sub = await reg.pushManager.getSubscription();
        if (alive) setState(sub ? 'on' : 'off');
        // Abonnement connu du téléphone : on le redonne au serveur (sans effet s’il le connaît déjà), pour cet espace aussi.
        if (sub && alive) {
          const json = sub.toJSON();
          const r = await probe.run('POST', url, { endpoint: json.endpoint, keys: json.keys });
          if (alive && r && 'devices' in r) setCount(r.devices);
        }
      } catch { if (alive) setState('unsupported'); }
    })();
    return () => { alive = false; };
  }, []);

  // Chaque échec dit quoi faire : le bouton ne reste jamais sans réponse.
  async function enable() {
    if (!publicKey) return;
    setProblem(null);
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'denied') { setState('denied'); return; }
      if (permission !== 'granted') { setProblem('La demande a été fermée sans réponse. Touche à nouveau le bouton, puis « Autoriser ».'); return; }
      const reg = await ready();
      if (!reg) { setProblem('CoachOS n’est pas encore prête sur cet appareil. Recharge la page, puis réessaie.'); return; }
      let sub: PushSubscription;
      try {
        sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
      } catch { setProblem('Ton téléphone a refusé l’abonnement. Ferme CoachOS complètement, rouvre-la depuis son icône, puis réessaie.'); return; }
      const json = sub.toJSON();
      const r = await run('POST', url, { endpoint: json.endpoint, keys: json.keys });
      if (r && 'devices' in r) { setCount(r.devices); setState('on'); await test(sub); } else await sub.unsubscribe().catch(() => undefined);
    } catch {
      setProblem('L’activation n’a pas abouti. Recharge la page, puis réessaie.');
    } finally { setBusy(false); }
  }

  async function disable() {
    const reg = await ready();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const r = await run('DELETE', url, { endpoint: sub.endpoint });
      if (!r) return;
      await sub.unsubscribe().catch(() => undefined);
      setCount((c) => Math.max(0, c - 1));
    }
    setState('off');
    setSentOk(false);
  }

  async function retest() {
    const reg = await ready();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) await test(sub); else { setState('off'); setProblem('Cet appareil n’est plus abonné. Touche « Activer ».'); }
  }

  const note = !publicKey ? 'Les notifications sur téléphone ne sont pas encore réglées sur ce serveur.'
    : state === 'checking' ? 'Vérification…'
    : state === 'unsupported' ? 'Ce navigateur ne permet pas les notifications. Essaie Chrome, Edge, Firefox ou Safari récent.'
    : state === 'ios-install' ? 'Sur iPhone, installe d’abord CoachOS sur l’écran d’accueil (les étapes sont dans ton Profil), puis ouvre-la depuis son icône et reviens ici.'
    : state === 'denied' ? 'Les notifications sont bloquées pour CoachOS dans les réglages de ton téléphone ou de ton navigateur.'
    : null;

  return (
    <Stack gap={3}>
      <Text size="sm" muted>{role === 'coach' ? 'Une alerte courte quand un élève arrive par ton lien, envoie un retour, un bilan ou un message. Jamais le texte du message.' : 'Une alerte courte quand ton coach publie une séance, t’écrit ou écrit au groupe. Jamais le texte du message.'}</Text>
      {note ? <Text size="sm">{note}</Text> : state === 'on' ? (
        <Cluster between gap={2}>
          <Badge tone="success" dot>Notifications activées{count > 1 ? ` · ${count} appareils` : ''}</Badge>
          <Cluster gap={2}>
            <Button size="sm" variant="ghost" icon="bell" loading={probe.pending} onClick={() => void retest()}>Tester</Button>
            <Button size="sm" variant="ghost" loading={pending} onClick={() => void disable()}>Désactiver</Button>
          </Cluster>
        </Cluster>
      ) : (
        <Cluster between gap={2}><Badge tone="neutral">Notifications désactivées</Badge><Button icon="bell" variant={role === 'coach' ? 'primary' : 'coach'} loading={pending || busy} onClick={() => void enable()}>{pending || busy ? 'Activation…' : 'Activer'}</Button></Cluster>
      )}
      {sentOk ? <Text size="sm" tone="success" role="status">Notification d’essai envoyée : elle doit s’afficher dans quelques secondes. Sinon, vérifie que le mode Concentration ou Ne pas déranger est coupé.</Text> : null}
      {problem ? <Text size="sm" tone="danger" role="alert">{problem}</Text> : null}
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
    </Stack>
  );
}
