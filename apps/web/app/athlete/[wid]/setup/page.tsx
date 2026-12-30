import { InstallGuide } from '@/views/athlete/install-guide';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { backgroundProgress, bilanCompletion, deriveBilan } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { profileAnswers, readAthleteProfile, readBilanDraft } from '@/server/commands/athlete-profile';
import { readAthleteBackground } from '@/server/commands/athlete-background';
import { readMe } from '@/server/commands/profile';
import { listMyPrivacyRequests } from '@/server/commands/privacy';
import { stravaStatus } from '@/server/commands/strava';
import { StravaCard } from '@/views/athlete/strava-card';
import { googleCalendarStatus } from '@/server/commands/google-calendar';
import { syncMineSoon } from '@/server/google/soon';
import { GoogleCalendarCard } from '@/views/shared/google-calendar-card';
import { isGoogleNotice } from '@/views/shared/google-calendar-messages';
import { isStravaNotice } from '@/views/athlete/strava-messages';
import { athleteContext } from '@/server/repo/context';
import { BilanFlow } from '@/views/bilan-flow';
import {
  Avatar, Badge, Banner, Button, Card, Cluster, Eyebrow, Heading, LinkButton, LinkList, LinkListItem, Stack, Text, ThemeChoiceGroup, type ThemeChoice,
} from '@/design';
import { ProfileForm } from '@/views/athlete/profile-form';
import { PrivacyPanel } from '@/views/privacy-panel';

export const metadata = { title: 'Profil' };

const fmt = (iso: string, tz: string) => new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', timeZone: tz }).format(new Date(iso));

/**
 * X07 / X45 et bilan d’arrivée (D-054), refonte Chrono (D-136) : à l’arrivée (`first=1`) ou sur demande (`bilan=1`),
 * une question par écran (reprise du brouillon, D-138). Sinon le Profil, disponible dès l’arrivée (audit d’usage) :
 * le bilan en première ligne tant qu’il n’est pas envoyé, puis apparence, informations, données, déconnexion.
 */
export default async function AthleteSetup({ params, searchParams }: { params: Promise<{ wid: string }>; searchParams: Promise<{ first?: string; notice?: string; bilan?: string; strava?: string; google?: string }> }) {
  const { wid } = await params;
  const { first, notice, bilan, strava: stravaNotice, google: googleNotice } = await searchParams;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const aid = ctx.athlete.id;
  const [me, profile, draft, requests, jar, strava, google] = await Promise.all([
    readMe(actor.userId),
    readAthleteProfile(actor.userId, wid, aid),
    readBilanDraft(actor.userId, wid, aid),
    listMyPrivacyRequests(actor.userId, wid),
    cookies(),
    stravaStatus(actor.userId, wid), // D-260
    googleCalendarStatus(actor.userId, wid), // décision 2026-12-12-google-agenda
  ]);
  if (google.connected) syncMineSoon(wid, actor.userId);
  const account = me ?? { displayName: actor.displayName, locale: 'fr' as const };
  const wizard = Boolean(first);
  const firstName = ctx.athlete.displayName.split(' ')[0] ?? ctx.athlete.displayName;
  const base = `/athlete/${wid}`;

  if (wizard || bilan === '1') {
    const initial = draft?.answers ?? (profile ? profileAnswers(profile) : {});
    const startAt = draft ? draft.step : profile ? 'recap' : 'sport';
    const c = bilanCompletion(deriveBilan(initial));
    return (
      <Stack gap={5}>
        <Cluster>
          {wizard
            ? <LinkButton href={`${base}/today`} variant="ghost" size="sm">Plus tard</LinkButton>
            : <LinkButton href={`${base}/setup`} variant="ghost" size="sm" icon="chevronLeft">Profil, sans rien changer</LinkButton>}
        </Cluster>
        <BilanFlow wid={wid} mode="athlete" firstName={firstName} initial={initial} startAt={startAt}
          intro={(
            <Stack gap={1}>
              <Eyebrow tone="coach">{ctx.workspace.name}</Eyebrow>
              <Heading level={1} size={1}>{wizard ? 'Faisons connaissance' : profile ? 'Mon bilan' : 'Ton bilan'}</Heading>
              <Text muted>
                {draft && !wizard ? `Tu reprends là où tu t’étais arrêté·e (${c.answered} réponse${c.answered > 1 ? 's' : ''} sur ${c.total}). ` : ''}
                Quelques questions pour que ton coach prépare un programme qui te ressemble. Aucune question sur ta santé.
              </Text>
            </Stack>
          )}
          after={wizard ? `${base}/setup/parcours?first=1` : `${base}/setup?notice=bilan`} />
      </Stack>
    );
  }

  const theme = (['light', 'dark'].includes(jar.get('coachos_theme')?.value ?? '') ? jar.get('coachos_theme')!.value : 'system') as ThemeChoice;
  const background = profile ? await readAthleteBackground(actor.userId, wid, aid, profile) : null;
  const more = profile && background ? backgroundProgress(profileAnswers(profile), background.answers) : null;
  const progress = !profile && draft ? bilanCompletion(deriveBilan(draft.answers)) : null;

  return (
    <Stack gap={8}>
      {notice === 'saved' ? <Banner tone="success" title="Profil enregistré" /> : notice === 'bilan' ? <Banner tone="success" title="Bilan envoyé à ton coach" /> : notice === 'parcours' ? <Banner tone="success" title="Réponses envoyées à ton coach" /> : null}
      <Cluster gap={4} nowrap>
        <Avatar name={ctx.athlete.displayName} size={64} />
        <Stack gap={1}>
          <Eyebrow tone="coach">{ctx.workspace.name}</Eyebrow>
          <Heading level={1} size={2}>{ctx.athlete.displayName}</Heading>
        </Stack>
      </Cluster>

      {profile ? (
        <Card as="section" pad={5} aria-labelledby="bilan-state">
          <Stack gap={3}>
            <Cluster between gap={2}>
              <Heading level={2} size={4} id="bilan-state">Mon bilan</Heading>
              {profile.status === 'confirmed' ? <Badge tone="success" dot>Confirmé</Badge> : <Badge tone="warning" dot>Envoyé</Badge>}
            </Cluster>
            <Text size="sm" muted>
              {profile.status === 'confirmed'
                ? `Ton coach l’a confirmé${profile.confirmedAt ? ` le ${fmt(profile.confirmedAt, ctx.athlete.timeZone)}` : ''}.`
                : 'Ton coach va le relire et le confirmer.'}
            </Text>
            <Cluster><LinkButton href={`${base}/setup?bilan=1`} icon="edit">Mettre à jour mon bilan</LinkButton></Cluster>
            {/* Décision 2026-12-30-bilan-approfondi : la suite facultative, tant qu’elle n’est pas envoyée puis pour y revenir. */}
            <LinkList label="Suite du bilan">
              <LinkListItem href={`${base}/setup/parcours`} title="Pour aller plus loin"
                meta={more ? `${more.answered} sur ${more.total}` : '4 min'} />
            </LinkList>
          </Stack>
        </Card>
      ) : (
        <Card as="section" pad={5} aria-labelledby="bilan-state" tinted>
          <Stack gap={3}>
            <Cluster between gap={2}>
              <Heading level={2} size={4} id="bilan-state">Ton bilan</Heading>
              <Badge tone="warning" dot>À faire</Badge>
            </Cluster>
            <Text size="sm" muted>
              {progress ? `${progress.answered} réponse${progress.answered > 1 ? 's' : ''} sur ${progress.total}. ` : '2 minutes, '}
              pour que ton coach prépare un programme qui te ressemble. Aucune question sur ta santé.
            </Text>
            <Cluster><LinkButton href={`${base}/setup?bilan=1`} variant="coach" icon="edit">{progress ? 'Continuer mon bilan' : 'Commencer mon bilan'}</LinkButton></Cluster>
          </Stack>
        </Card>
      )}

      <Cluster gap={2}>
        <LinkButton href={`${base}/coach`} icon="user" size="sm">Présentation de ton coach</LinkButton>
        <LinkButton href={`${base}/notifications`} icon="bell" size="sm">Notifications</LinkButton>
        <LinkButton href={`${base}/today?tour=start`} icon="info" size="sm" variant="ghost">Revoir la visite guidée</LinkButton>
      </Cluster>

      {strava.available ? (
        <StravaCard wid={wid} connected={strava.connected} connectedAt={strava.connectedAt} timeZone={ctx.athlete.timeZone}
          notice={isStravaNotice(stravaNotice) ? stravaNotice : null} />
      ) : null}

      {google.available ? (
        <GoogleCalendarCard wid={wid} role="athlete" account={google.account} lastSyncAt={google.lastSyncAt} problem={google.problem} timeZone={ctx.athlete.timeZone}
          notice={isGoogleNotice(googleNotice) ? googleNotice : null} />
      ) : null}

      <Stack as="section" gap={3} aria-labelledby="affichage">
        <Heading level={2} size={4} id="affichage">Apparence</Heading>
        <ThemeChoiceGroup initial={theme} hideLegend />
        <Text size="sm" muted>« Automatique » suit le réglage de ton téléphone. Les couleurs de ton coach restent les mêmes.</Text>
      </Stack>

      <InstallGuide variant="profile" />

      {profile ? (
        <Stack as="section" gap={4} aria-labelledby="mes-infos">
          <Heading level={2} size={4} id="mes-infos">Mes informations</Heading>
          <ProfileForm wid={wid} coachSpace={ctx.workspace.name} zones={Intl.supportedValuesOf('timeZone')} after={`${base}/setup?notice=saved`}
            initial={{
              displayName: account.displayName,
              locale: account.locale,
              timeZone: ctx.athlete.timeZone,
              profile: {
                sport: profile.sport, level: profile.level, experience: profile.experience, weeklySessions: profile.weeklySessions,
                weeklyHours: profile.weeklyHours, availableDays: profile.availableDays, mainGoal: profile.mainGoal,
                nextEventName: profile.nextEventName, nextEventDate: profile.nextEventDate,
                goalKind: profile.goalKind, goalGeneral: profile.goalGeneral, goalDistance: profile.goalDistance, goalTargetSeconds: profile.goalTargetSeconds,
                bilan: {
                  practiceStatus: profile.practiceStatus, breakLength: profile.breakLength, resumedSince: profile.resumedSince, longestRecent: profile.longestRecent,
                  weekdayMinutes: profile.weekdayMinutes, preferredTime: profile.preferredTime, longDay: profile.longDay, equipment: profile.equipment,
                  practicalConstraints: profile.practicalConstraints,
                  otherSports: profile.otherSports, strengthFocus: profile.strengthFocus, trainingPlaces: profile.trainingPlaces,
                  recentHours: profile.recentHours, refRunDistance: profile.refRunDistance, refRunSeconds: profile.refRunSeconds, refRunTestM: profile.refRunTestM,
                  refFtpW: profile.refFtpW, refSwim400S: profile.refSwim400S, refAge: profile.refAge, commitment: profile.commitment,
                  weekendMinutes: profile.weekendMinutes, intervalsTaste: profile.intervalsTaste,
                },
              },
            }} />
        </Stack>
      ) : null}

      <Stack as="section" gap={3} aria-labelledby="mes-donnees" id="donnees">
        <Heading level={2} size={4} id="mes-donnees">Mes données</Heading>
        <PrivacyPanel wid={wid} requests={requests} />
      </Stack>

      <form action="/auth/signout" method="post">
        <Button type="submit" variant="secondary" icon="logout" block>Se déconnecter</Button>
      </form>
    </Stack>
  );
}
