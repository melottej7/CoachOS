import { notFound } from 'next/navigation';
import { coachosProgramsFor, describeGoal, GOAL_KIND_LABELS, hasGoal } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { aiEnabled } from '@/server/ai/settings';
import { readAthleteProfile } from '@/server/commands/athlete-profile';
import { readGoalAnalysis } from '@/server/commands/ai-goal';
import { coachContext, isUuid } from '@/server/repo/context';
import { athleteFile } from '@/server/repo/portfolio';
import { Card, Cluster, Eyebrow, Grid, Heading, Icon, LinkButton, Stack, Text, type IconName } from '@/design';
import { GoalAnalysisCard } from '@/views/coach/program/goal-analysis';

export const metadata = { title: 'Créer son programme' };

/**
 * D-247 · « Créer son programme » : l’objectif de l’élève, l’analyse de l’IA à la demande, puis trois façons de créer
 * le programme, chacune en une phrase : à la main, depuis la bibliothèque, avec l’IA. Toujours en brouillons.
 */
export default async function CreateProgram({ params }: { params: Promise<{ wid: string; aid: string }> }) {
  const { wid, aid } = await params;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx || !isUuid(aid)) notFound();
  const a = (await athleteFile(actor.userId, wid, aid, ctx.workspace.timeZone)).entry;
  if (!a) notFound();
  const aiOn = await aiEnabled(actor.userId, wid);
  const profile = await readAthleteProfile(actor.userId, wid, aid);
  const goalSet = Boolean(profile && hasGoal(profile));
  const analysis = aiOn && goalSet ? await readGoalAnalysis(actor.userId, wid, aid) : null;
  const base = `/coach/${wid}`;
  const first = a.name.split(' ')[0] ?? a.name;
  const line = profile ? describeGoal(profile) : null;
  // Décision 2026-12-08-programmes-coachos : les programmes CoachOS des sports de l’espace, juste au-dessus des semaines types.
  const programs = coachosProgramsFor(ctx.modules).length > 0;

  const choices: { key: string; icon: IconName; title: string; text: string; when: string; href: string; cta: string; extra?: { href: string; label: string } }[] = [
    { key: 'main', icon: 'calendar', title: 'À la main', text: `Tu places et écris chaque séance dans le calendrier de ${first}.`, when: 'Pour tout décider, séance par séance.',
      href: `${base}/calendar?athlete=${aid}`, cta: 'Ouvrir son calendrier' },
    { key: 'bibliotheque', icon: 'library', title: 'Depuis ta bibliothèque', text: `Tu choisis une semaine ou un programme type déjà prêt${programs ? ' (le tien ou un programme CoachOS)' : ''} et tu le donnes à ${first} à partir d’un lundi.`, when: 'Quand tu as déjà un plan qui convient.',
      href: `${base}/library?pour=${aid}#${programs ? 'programmes-coachos' : 'semaines'}`, cta: 'Choisir dans ma bibliothèque', extra: { href: `${base}/library/import?mode=programme&eleve=${aid}`, label: 'ou importer un fichier (Excel, Word, photo)' } },
    ...(aiOn ? [{ key: 'ia', icon: 'bolt' as IconName, title: 'Avec l’IA', text: `L’IA rédige un brouillon à partir de l’objectif${analysis && !analysis.stale ? ' et de l’analyse' : ''} ; tu relis, tu demandes des modifications, puis tu enregistres.`,
      when: 'Pour gagner du temps sur un programme complet.', href: `${base}/athletes/${aid}/programme-ia?depuis=objectif`, cta: 'Préparer avec l’IA' }] : []),
  ];

  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={`${base}/athletes/${aid}`} variant="ghost" size="sm" icon="chevronLeft">{a.name}</LinkButton></Cluster>
      <Stack gap={1}>
        <Eyebrow tone="coach">Élève · {a.name}</Eyebrow>
        <Heading level={1} size={1}>Créer son programme</Heading>
        <Text muted>Pars de l’objectif de {first}, puis choisis comment créer le programme. Dans les trois cas, les séances arrivent en brouillons : {first} ne voit rien avant que tu publies.</Text>
      </Stack>

      <Card pad={5}>
        <Stack gap={2}>
          <Text strong>Objectif de {first}</Text>
          {goalSet && profile ? (
            <>
              {profile.goalKind ? <Text>{GOAL_KIND_LABELS[profile.goalKind]} : {line ?? 'à préciser'}</Text> : line ? <Text>{line}</Text> : null}
              {profile.mainGoal ? <Text size="sm" prose>{profile.goalKind ? `Précisions : ${profile.mainGoal}` : profile.mainGoal}</Text> : null}
              <Text size="sm" muted>Donné par {profile.sources.goalKind === 'interview' || profile.sources.mainGoal === 'interview' ? 'toi en entretien' : first} dans son bilan.</Text>
            </>
          ) : (
            <Text size="sm" muted>{first} n’a pas encore donné d’objectif. Il peut le faire dans son profil, ou toi pendant un entretien.</Text>
          )}
          <Cluster><LinkButton href={`${base}/athletes/${aid}/bilan`} size="sm" variant="ghost" icon="edit">{goalSet ? 'Modifier en entretien' : 'Remplir en entretien'}</LinkButton></Cluster>
        </Stack>
      </Card>

      {aiOn && goalSet ? <GoalAnalysisCard wid={wid} aid={aid} first={first} initial={analysis} /> : null}

      <Stack as="section" gap={3} aria-labelledby="facons">
        <Heading level={2} size={3} id="facons">{choices.length === 3 ? 'Trois façons' : 'Deux façons'} de créer le programme</Heading>
        <Grid min={240} gap={4}>
          {choices.map((c) => (
            <Card key={c.key} pad={5}>
              <Stack gap={3}>
                <Cluster gap={2}><Icon name={c.icon} size={20} /><Text strong>{c.title}</Text></Cluster>
                <Text size="sm">{c.text}</Text>
                <Text size="sm" muted>{c.when}</Text>
                <Cluster><LinkButton href={c.href} variant={c.key === 'ia' && analysis && !analysis.stale ? 'primary' : 'secondary'} icon={c.icon}>{c.cta}</LinkButton></Cluster>
                {c.extra ? <LinkButton href={c.extra.href} size="sm" variant="ghost" icon="upload">{c.extra.label}</LinkButton> : null}
              </Stack>
            </Card>
          ))}
        </Grid>
      </Stack>
    </Stack>
  );
}
