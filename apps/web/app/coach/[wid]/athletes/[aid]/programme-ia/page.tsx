import { notFound } from 'next/navigation';
import { addDays, describeGoal, hasGoal, todayIn, weekStart } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { aiEnabled } from '@/server/ai/settings';
import { coachContext, isUuid } from '@/server/repo/context';
import { athleteFile } from '@/server/repo/portfolio';
import { readAthleteProfile } from '@/server/commands/athlete-profile';
import { readGoalAnalysis } from '@/server/commands/ai-goal';
import { Cluster, Eyebrow, Heading, LinkButton, Stack, Text } from '@/design';
import { AiProgramDraft } from '@/views/coach/program/ai-program-draft';

export const metadata = { title: 'Programme avec l’IA' };

/**
 * IA-3 (D-191) · « Préparer un programme avec l’IA » pour un élève : brouillon relu, enregistré sans publier.
 * D-247 : depuis « Créer son programme » (`depuis=objectif`), la demande et la durée viennent de l’analyse de l’objectif,
 * ou à défaut de l’objectif lui-même ; le coach peut tout changer avant de lancer.
 */
export default async function AthleteAiProgram({ params, searchParams }: { params: Promise<{ wid: string; aid: string }>; searchParams: Promise<{ depuis?: string }> }) {
  const { wid, aid } = await params;
  const fromGoal = (await searchParams).depuis === 'objectif';
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx || !isUuid(aid)) notFound();
  const a = (await athleteFile(actor.userId, wid, aid, ctx.workspace.timeZone)).entry;
  if (!a || !(await aiEnabled(actor.userId, wid))) notFound();
  const base = `/coach/${wid}`;
  const first = a.name.split(' ')[0] ?? a.name;
  let defaultText = '';
  let defaultWeeks = 4;
  if (fromGoal) {
    const analysis = await readGoalAnalysis(actor.userId, wid, aid);
    const profile = await readAthleteProfile(actor.userId, wid, aid);
    if (analysis && !analysis.stale && analysis.analysis.status === 'ready' && analysis.analysis.demande) {
      defaultText = analysis.analysis.demande; defaultWeeks = analysis.analysis.semaines;
    } else if (profile && hasGoal(profile)) {
      defaultText = [`Objectif de l’élève : ${describeGoal(profile) ?? 'voir les précisions'}.`, profile.mainGoal ? `Précisions : ${profile.mainGoal}` : null].filter(Boolean).join(' ');
    }
  }
  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={fromGoal ? `${base}/athletes/${aid}/creer-programme` : `${base}/athletes/${aid}`} variant="ghost" size="sm" icon="chevronLeft">{fromGoal ? 'Créer son programme' : a.name}</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach">Élève · {a.name}</Eyebrow>
        <Heading level={1} size={1}>Programme avec l’IA</Heading>
        <Text muted>L’IA lit le profil, les repères, les charges réalisées, la bibliothèque et les séances déjà prévues de {first}, sans son nom. Tu relis et corriges chaque séance ; « Enregistrer en brouillon » ne publie rien.</Text>
      </Stack>
      <AiProgramDraft wid={wid} target={{ kind: 'athlete', id: aid }} targetLabel={first} defaultMonday={addDays(weekStart(todayIn(a.timeZone)), 7)} calendarHref={`${base}/calendar?athlete=${aid}`}
        defaultText={defaultText} defaultWeeks={defaultWeeks} />
    </Stack>
  );
}
