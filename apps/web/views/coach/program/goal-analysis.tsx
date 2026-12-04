'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { GOAL_REALISM_LABELS, type GoalAnalysis, type GoalRealism } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Badge, Banner, Button, Card, Cluster, Disclosure, Stack, Text, type Tone } from '@/design';

/**
 * D-245 · « Analyser l’objectif » : à la demande du coach, l’IA lit le profil et l’objectif de l’élève et rend réalisme,
 * durée et séances conseillées, axes et points d’attention. La demande préparée part ensuite vers « Avec l’IA ».
 */
interface View { suggestionId: string; source: 'simulation' | 'claude'; analysis: GoalAnalysis; createdAt: string; stale: boolean }

const TONES: Record<GoalRealism, Tone> = { realiste: 'success', ambitieux: 'warning', difficile: 'danger', a_preciser: 'neutral' };

export function GoalAnalysisCard({ wid, aid, first, initial }: { wid: string; aid: string; first: string; initial: View | null }) {
  const router = useRouter();
  const [view, setView] = useState<View | null>(initial);
  const { run, pending, error } = useIntent<View>();
  const a = view?.analysis ?? null;

  async function analyze() {
    const r = await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/goal-analysis`, {});
    if (r) { setView(r); router.refresh(); }
  }

  return (
    <Card pad={5}>
      <Stack gap={4} aria-live="polite">
        <Cluster gap={2} between>
          <Cluster gap={2}>
            <Text strong>Analyse de l’IA</Text>
            {view ? <Badge tone={view.source === 'claude' ? 'coach' : 'neutral'}>{view.source === 'claude' ? 'CoachOS' : 'IA simulée'}</Badge> : null}
            {a && a.status === 'ready' ? <Badge tone={TONES[a.realisme]}>{GOAL_REALISM_LABELS[a.realisme]}</Badge> : null}
          </Cluster>
        </Cluster>
        {!view ? <Text size="sm" muted>L’IA lit le profil, les repères et l’objectif de {first}, sans son nom : réalisme, durée conseillée, axes de travail et une demande prête pour « Avec l’IA ». Rien n’est créé.</Text> : null}
        {view?.stale ? <Banner tone="warning">L’objectif de {first} a changé depuis cette analyse : relance-la.</Banner> : null}
        {a ? (
          <Stack gap={3}>
            {a.resume ? <Text strong>{a.resume}</Text> : null}
            {a.explication ? <Text size="sm" prose>{a.explication}</Text> : null}
            {a.status === 'ready' ? <Text size="sm"><strong>Conseil</strong> : {a.semaines} semaine{a.semaines > 1 ? 's' : ''} · {a.seancesParSemaine} séance{a.seancesParSemaine > 1 ? 's' : ''} par semaine</Text> : null}
            {a.axes.length ? (
              <Stack gap={1}>
                <Text size="sm" strong>Axes de travail</Text>
                <ul style={{ margin: 0, paddingLeft: '1.2em' }}>{a.axes.map((x, k) => <li key={k}><Text as="span" size="sm">{x}</Text></li>)}</ul>
              </Stack>
            ) : null}
            {a.attention.length ? (
              <Stack gap={1}>
                <Text size="sm" strong>Points d’attention</Text>
                <ul style={{ margin: 0, paddingLeft: '1.2em' }}>{a.attention.map((x, k) => <li key={k}><Text as="span" size="sm">{x}</Text></li>)}</ul>
              </Stack>
            ) : null}
            {a.demande ? <Disclosure summary="Demande préparée pour l’IA"><Text size="sm" prose>{a.demande}</Text></Disclosure> : null}
          </Stack>
        ) : null}
        <Cluster gap={3}>
          <Button variant={view ? 'secondary' : 'primary'} icon="bolt" loading={pending} onClick={() => void analyze()}>{view ? 'Relancer l’analyse' : 'Analyser l’objectif'}</Button>
          {pending ? <Text as="span" size="sm" muted role="status">L’IA lit le profil ; jusqu’à une minute.</Text> : null}
        </Cluster>
        {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? (error.fields?.[0]?.rule ?? error.message) : 'Pas de connexion : réessaie.'}</Text> : null}
      </Stack>
    </Card>
  );
}
