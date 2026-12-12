import { notFound } from 'next/navigation';
import { defaultAutonomyFor, LEARNING } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext } from '@/server/repo/context';
import { methodCandidates, readCoachMethod } from '@/server/commands/coach-method';
import { Disclosure, Eyebrow, Heading, Stack, Text } from '@/design';
import { MethodAutonomy, MethodCandidates, MethodIdentity, MethodNotesForm, MethodRules } from '@/views/coach/library/method';
import { MethodFramework } from '@/views/coach/library/method-framework';
import { aiEnabled } from '@/server/ai/settings';

export const metadata = { title: 'Ma méthode' };

const fmt = (iso: string, tz: string) => new Intl.DateTimeFormat('fr-BE', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(iso));

/** D-072, refonte Chrono (D-154) : ma méthode (Coach DNA). Règles du générateur, propositions tirées de mes corrections, philosophie. */
export default async function MethodPage({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx) notFound();
  const view = await readCoachMethod(actor.userId, wid);
  const candidates = await methodCandidates(actor.userId, wid, view.method);
  const tz = ctx.workspace.timeZone;
  return (
    <Stack gap={8} className="ds-narrow-wide">
      <Stack gap={1}>
        <Eyebrow>Coach DNA{view.version ? ` · version ${view.version}` : ''}</Eyebrow>
        <Heading level={1} size={1}>Ma méthode</Heading>
        <Text muted>Du général au particulier. Elle guide tes programmes et l’IA, et n’est jamais partagée avec un autre coach.</Text>
      </Stack>

      {/* D-275 : la méthode générale et ses principes, puis selon le niveau, puis selon le sport. */}
      <MethodFramework wid={wid} version={view.version} method={view.method} />

      <Stack as="section" gap={3} aria-labelledby="m-notes">
        <Stack gap={1}>
          <Heading level={2} size={3} id="m-notes">Ma méthode en quelques mots</Heading>
          <Text size="sm" muted>Ta façon d’écrire les séances : l’IA la lit pour écrire comme toi.</Text>
        </Stack>
        <Disclosure summary="Échauffement, repos, vocabulaire, ce que je ne fais jamais" open={Object.values(view.method.notes ?? {}).some(Boolean)}>
          <MethodNotesForm wid={wid} version={view.version} method={view.method} ai={await aiEnabled(actor.userId, wid)} />
        </Disclosure>
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="m-rules">
        <Stack gap={1}>
          <Heading level={2} size={3} id="m-rules">Mes règles automatiques</Heading>
          <Text size="sm" muted>Appliquées d’office à chaque programme généré ; les réglages d’un programme précis restent prioritaires.</Text>
        </Stack>
        <MethodRules wid={wid} version={view.version} method={view.method} />
        <Disclosure summary={candidates.length ? `Appris de tes corrections (${candidates.length})` : 'Appris de tes corrections'} open={candidates.length > 0}>
          <Stack gap={3}>
            <Text size="sm" muted>Sur les {LEARNING.windowDays} derniers jours, CoachOS observe tes retouches sur les programmes générés. Une règle n’est proposée qu’avec au moins {LEARNING.minSupport} observations sur {LEARNING.minWeeks} semaines et {Math.round(LEARNING.minConcordance * 100)} % dans le même sens, et ne s’applique que si tu l’acceptes.</Text>
            <MethodCandidates wid={wid} version={view.version} method={view.method} items={candidates} />
          </Stack>
        </Disclosure>
      </Stack>

      {/* Décision 2026-12-08-ajustements-et-regles : ce que CoachOS fait de lui-même, éteint par défaut. */}
      <Stack as="section" gap={3} aria-labelledby="m-autonomy" id="autonomie">
        <Stack gap={1}>
          <Heading level={2} size={3} id="m-autonomy">Ce que CoachOS fait de lui-même</Heading>
          <Text size="sm" muted>Pour suivre 20 à 100 élèves : CoachOS repère les retours très durs et les séances manquées, et te prépare l’ajustement selon tes bornes.</Text>
        </Stack>
        <MethodAutonomy wid={wid} version={view.version} method={view.method} defaults={defaultAutonomyFor(ctx.modules)} />
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="m-identity">
        <Heading level={2} size={3} id="m-identity">Mon style</Heading>
        <MethodIdentity wid={wid} version={view.version} method={view.method} />
      </Stack>

      {view.history.length ? (
        <Stack as="section" gap={3} aria-labelledby="m-history">
          <Heading level={2} size={3} id="m-history">Historique</Heading>
          <Disclosure summary={`${view.history.length} version${view.history.length > 1 ? 's' : ''} · les programmes déjà créés ne changent pas`}>
            <Stack as="ol" gap={1} style={{ margin: 0, paddingLeft: '1.2em' }}>
              {view.history.map((h) => <li key={h.version}><Text as="span" size="sm"><strong>Version {h.version}</strong> · {fmt(h.createdAt, tz)}{h.reason ? ` · ${h.reason}` : ''}</Text></li>)}
            </Stack>
          </Disclosure>
        </Stack>
      ) : null}
    </Stack>
  );
}
