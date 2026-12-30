import Link from 'next/link';
import { notFound } from 'next/navigation';
import { coachosProgramsFor, describeGoal, GOAL_KIND_LABELS, hasGoal } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { aiEnabled } from '@/server/ai/settings';
import { readAthleteProfile } from '@/server/commands/athlete-profile';
import { readGoalAnalysis } from '@/server/commands/ai-goal';
import { coachContext, isUuid } from '@/server/repo/context';
import { athleteFile } from '@/server/repo/portfolio';
import { Card, Cluster, Heading, Icon, LinkButton, Stack, Text, type IconName } from '@/design';
import { GoalAnalysisCard } from '@/views/coach/program/goal-analysis';
import s from '@/views/coach/program/create-choices.module.css';

export const metadata = { title: 'Créer son programme' };

/**
 * D-247 · « Créer son programme » : l’objectif de l’élève en une ligne, puis les façons de créer le programme, toutes de
 * même taille : importer (30 décembre 2026 : le fondateur ne trouvait pas l’import, écrit en petit sous la bibliothèque),
 * bibliothèque, IA, à la main. L’analyse de l’IA à la demande vient ensuite. Toujours en brouillons.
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

  const choices: { key: string; icon: IconName; title: string; note: string; href: string }[] = [
    { key: 'import', icon: 'upload', title: 'Importer un programme', note: 'Texte collé, Word, Excel, PDF ou photo', href: `${base}/library/import?mode=programme&eleve=${aid}` },
    { key: 'bibliotheque', icon: 'library', title: 'Choisir dans ma bibliothèque', note: programs ? 'Les miens ou un programme CoachOS' : 'Une semaine ou un programme type', href: `${base}/library?pour=${aid}#${programs ? 'programmes-coachos' : 'semaines'}` },
    ...(aiOn ? [{ key: 'ia', icon: 'bolt' as IconName, title: 'Préparer avec l’IA', note: analysis && !analysis.stale ? 'Un brouillon, d’après l’analyse' : 'Un brouillon à relire', href: `${base}/athletes/${aid}/programme-ia?depuis=objectif` }] : []),
    { key: 'main', icon: 'calendar', title: 'Écrire à la main', note: 'Séance par séance, dans son calendrier', href: `${base}/calendar?athlete=${aid}` },
  ];

  return (
    <Stack gap={6} className="ds-narrow-wide">
      <Cluster><LinkButton href={`${base}/athletes/${aid}`} variant="ghost" size="sm" icon="chevronLeft">{a.name}</LinkButton></Cluster>
      <Stack gap={1}>
        <Heading level={1} size={1}>Créer son programme</Heading>
        <Text muted>Tout arrive en brouillon : {first} ne voit rien avant que tu publies.</Text>
      </Stack>

      <Card pad={5}>
        <Stack gap={2}>
          <Text strong>Objectif de {first}</Text>
          {goalSet && profile ? (
            <>
              {profile.goalKind ? <Text>{GOAL_KIND_LABELS[profile.goalKind]} : {line ?? 'à préciser'}</Text> : line ? <Text>{line}</Text> : null}
              {profile.mainGoal ? <Text size="sm" prose>{profile.goalKind ? `Précisions : ${profile.mainGoal}` : profile.mainGoal}</Text> : null}
            </>
          ) : (
            <Text size="sm" muted>{first} n’a pas encore donné d’objectif. Il peut le faire dans son profil, ou toi pendant un entretien.</Text>
          )}
          <Cluster><LinkButton href={`${base}/athletes/${aid}/bilan`} size="sm" variant="ghost" icon="edit">{goalSet ? 'Modifier en entretien' : 'Remplir en entretien'}</LinkButton></Cluster>
        </Stack>
      </Card>

      <section aria-label="Façons de créer le programme">
        <ul className={s.choices}>
          {choices.map((c) => (
            <li key={c.key}>
              <Link href={c.href} className={s.choice}>
                <span className={s.icon}><Icon name={c.icon} size={22} /></span>
                <span className={s.text}><span className={s.title}>{c.title}</span><span className={s.note}>{c.note}</span></span>
                <span className={s.go}><Icon name="chevronRight" size={18} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {aiOn && goalSet ? <GoalAnalysisCard wid={wid} aid={aid} first={first} initial={analysis} /> : null}
    </Stack>
  );
}
