import { notFound } from 'next/navigation';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { listNotifications, readNotificationSettings } from '@/server/commands/notifications';
import { countMyPushDevices, publicVapidKey } from '@/server/commands/push';
import { Cluster, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { NotificationList, NotificationSettings, SettingsFold } from '@/views/notifications';
import { PushSettings } from '@/views/push-device';

export const metadata = { title: 'Notifications' };

/** D-067 (X36, C25-08), refonte Chrono (D-137) : notifications de l’élève dans cet espace, rappels et e-mails. */
export default async function AthleteNotifications({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const [items, settings, devices] = await Promise.all([listNotifications(actor.userId, wid), readNotificationSettings(actor.userId, wid), countMyPushDevices(actor.userId, wid)]);
  return (
    <Stack gap={8}>
      <Stack gap={4}>
        <Cluster><LinkButton href={`/athlete/${wid}/today`} variant="ghost" size="sm" icon="chevronLeft">Aujourd’hui</LinkButton></Cluster>
        <Stack gap={1}>
          <Eyebrow tone="coach">{ctx.workspace.name}</Eyebrow>
          <Heading level={1} size={1}>Notifications</Heading>
          <Text muted className="ds-hide-narrow">Séances publiées et messages de ton coach.</Text>
        </Stack>
      </Stack>
      {/* 13 déc. 2026 : le réglage du téléphone toujours visible (activer en un geste) ; seuls les e-mails sont repliés. */}
      <Stack as="section" gap={3} aria-labelledby="rappels">
        <Heading level={2} size={4} id="rappels">Sur cet appareil</Heading>
        <PushSettings wid={wid} user={actor.userId} publicKey={publicVapidKey()} devices={devices} />
      </Stack>
      <SettingsFold summary={`E-mails · ${settings.email === 'none' ? 'aucun' : 'l’essentiel'}`}>
        <Stack as="section" gap={3} aria-labelledby="emails">
          <Heading level={2} size={4} id="emails" className="ds-visually-hidden">E-mails</Heading>
          <NotificationSettings wid={wid} email={settings.email} />
        </Stack>
      </SettingsFold>
      <NotificationList wid={wid} items={items} timeZone={ctx.athlete.timeZone} />
    </Stack>
  );
}
