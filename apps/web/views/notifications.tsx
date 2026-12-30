'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EMAIL_PREFERENCES, EMAIL_PREFERENCE_LABELS, type EmailPreference, type NotificationKind } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, ChoiceGroup, Cluster, EmptyState, Icon, Stack, Text, type IconName } from '@/design';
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
