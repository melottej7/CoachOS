import {
  alternativeName, athleteMotion, BASE_VIDEO_SOURCE_LABELS, catalogExercise, chainLabel, EXERCISE_LEVEL_LABELS, exerciseMotion, guideFor, gymMachine, MACHINE_LEVEL_LABELS,
  machineHowTo, motionStatus, shownTips, shownVideo, variantName, videoEmbed, type Exercise,
} from '@coachos/domain';
import type { ReactNode } from 'react';
import { AnchorButton, Disclosure, MediaVideo, Stack, Text } from '@/design';
import { MachineMotion } from '@/views/shared/machine-motion';
import s from './exercise-howto.module.css';

/**
 * D-096, D-099 (refonte D-129), D-179 · « Voir comment faire » d’un exercice : la vidéo du coach d’abord, sinon celle de
 * CoachOS s’il l’accepte, sinon l’animation dessinée de la machine une fois validée par le fondateur ; toujours avec
 * qui on regarde. Dessous : réglages, consignes, erreur fréquente et alternative, ou le texte du coach.
 */
/** Ce qu’il faut d’un exercice pour choisir sa vidéo (aussi l’aperçu du coach pendant la saisie, D-154). */
type VideoFields = Pick<Exercise, 'id' | 'name' | 'videoUrl' | 'clipId'> & { starterKey?: string | null; useBaseVideo?: boolean };

/** La vidéo à montrer pour un exercice, ou null. `coach` : aperçu du coach, qui voit aussi une animation encore à relire. */
export function ExerciseMedia({ wid, exercise, coach = false }: { wid: string; exercise: VideoFields; coach?: boolean }) {
  const v = shownVideo({ videoUrl: exercise.videoUrl, clipId: exercise.clipId, starterKey: exercise.starterKey ?? null, useBaseVideo: exercise.useBaseVideo ?? true });
  const caption = v?.from === 'base' ? BASE_VIDEO_SOURCE_LABELS[v.source] : 'Vidéo de ton coach';
  if (v?.from === 'coach_clip') {
    return <MediaVideo kind="file" src={`/media/workspaces/${wid}/exercises/${exercise.id}/video?v=${exercise.clipId}`} title={`Vidéo : ${exercise.name}`} caption={caption} />;
  }
  if (!v) {
    const key = exercise.useBaseVideo === false ? null : exercise.starterKey;
    const spec = athleteMotion(key) ?? (coach && key ? exerciseMotion(key) : null);
    if (!spec) return null;
    const review = motionStatus(spec.key) === 'to_review';
    return <MachineMotion spec={spec} title={exercise.name} caption={review ? 'Animation CoachOS · à relire : tes élèves ne la voient pas encore' : 'Animation CoachOS · touche pour mettre en pause'} />;
  }
  const e = videoEmbed(v.url);
  if (e?.kind === 'link') return <AnchorButton href={e.src} target="_blank" rel="noopener noreferrer" icon="play" size="sm">Voir la vidéo</AnchorButton>;
  if (e) return <MediaVideo kind={e.kind === 'file' ? 'file' : 'embed'} src={e.src} title={`Vidéo : ${exercise.name}`} caption={caption} />;
  return null;
}

type TipsFields = Pick<Exercise, 'starterKey'> & { tips?: string | null };

/** D-209 · Conseils de position : ceux du coach, sinon ceux de CoachOS ; rien s’il les a effacés. */
export function PositionTips({ exercise }: { exercise: TipsFields }) {
  const tips = shownTips(exercise);
  if (!tips.length) return null;
  return (
    <div className={s.tips}>
      <p className={s.tipsTitle}>Position</p>
      <ul className={s.tipList}>{tips.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

/** Y a-t-il quelque chose à lire sous l’exercice : consignes ou conseils de position ? */
export const hasSteps = (e: (TipsFields & Pick<Exercise, 'instructions'>) | null | undefined): boolean =>
  Boolean(e && (e.instructions || shownTips(e).length || guideFor(e)));

/**
 * D-279 · Fiche complète d’un exercice du catalogue hors machines : muscles et niveau, le mouvement étape par étape
 * (ou les consignes du coach s’il les a réécrites), où sentir l’effort, erreurs fréquentes et leur correction,
 * version plus facile et plus difficile ; le repère de dosage pour le coach seulement.
 */
function GuideSheet({ exercise, position, coach }: { exercise: TipsFields & Pick<Exercise, 'instructions'>; position: ReactNode; coach: boolean }) {
  const found = guideFor(exercise)!;
  const { guide } = found;
  const cat = catalogExercise(exercise.starterKey);
  const easier = variantName(guide.easier);
  const harder = variantName(guide.harder);
  return (
    <div className={s.sheet}>
      {cat ? <Text size="sm" muted>{cat.muscles} · {EXERCISE_LEVEL_LABELS[cat.level]}</Text> : null}
      <section className={s.part}>
        <p className={s.partTitle}>Le mouvement</p>
        {found.steps
          ? <ol className={s.cues}>{guide.steps.map((c) => <li key={c}>{c}</li>)}</ol>
          : <Text prose size="sm">{exercise.instructions}</Text>}
      </section>
      {position}
      <section className={s.part}>
        <p className={s.partTitle}>Tu dois le sentir</p>
        <Text size="sm">{guide.feel}</Text>
      </section>
      <section className={s.part}>
        <p className={s.partTitle}>Erreurs fréquentes</p>
        <ul className={s.mistakes}>
          {guide.mistakes.map(([err, fix]) => (
            <li key={err}><span className={s.err}>{err}</span><span className={s.fix}>{fix}</span></li>
          ))}
        </ul>
      </section>
      {easier || harder ? (
        <section className={s.part}>
          <p className={s.partTitle}>Adapter</p>
          <ul className={s.variants}>
            {easier ? <li><span className={s.variantLabel}>Plus facile</span><span>{easier}</span></li> : null}
            {harder ? <li><span className={s.variantLabel}>Plus difficile</span><span>{harder}</span></li> : null}
          </ul>
        </section>
      ) : null}
      {coach ? <Text size="sm" muted>Repère CoachOS : {guide.dose}</Text> : null}
    </div>
  );
}

/**
 * Réglages, trois consignes, erreur fréquente et alternative d’un exercice sur machine ; fiche complète d’un exercice
 * du catalogue (D-279) ; sinon le texte du coach.
 * D-209 : les conseils de position en tête, sauf `tips={false}` quand ils sont déjà montrés à côté (mode « Suivre »).
 * `coach` : ajoute le repère de dosage, utile au coach qui compose la séance.
 */
export function MachineSteps({ exercise, tips = true, coach = false }: { exercise: TipsFields & Pick<Exercise, 'instructions'>; tips?: boolean; coach?: boolean }) {
  const how = machineHowTo(exercise);
  const position = tips ? <PositionTips exercise={exercise} /> : null;
  if (!how && guideFor(exercise)) return <GuideSheet exercise={exercise} position={position} coach={coach} />;
  if (!how) {
    const text = exercise.instructions ? <Text prose size="sm" muted>{exercise.instructions}</Text> : null;
    return position && text ? <Stack gap={2}>{position}{text}</Stack> : position ?? text;
  }
  const m = how.machine;
  const alt = alternativeName(m.alternative) ?? variantName(m.alternative);
  return (
    <Stack gap={2}>
      {position}
      <Text size="sm" muted>{m.muscles} · {MACHINE_LEVEL_LABELS[m.level]}{gymMachine(m.machine) ? ` · sur la machine : « ${chainLabel(gymMachine(m.machine)!)} »` : ''}</Text>
      {how.structured ? (
        <dl className={s.steps}>
          <dt>Réglages</dt><dd>{m.settings}</dd>
          <dt>Consignes</dt><dd><ol className={s.cues}>{m.cues.map((c) => <li key={c}>{c}</li>)}</ol></dd>
          <dt>Erreur fréquente</dt><dd>{m.mistake}</dd>
          {alt ? <><dt>Machine prise ?</dt><dd>{alt}</dd></> : null}
        </dl>
      ) : <Text prose size="sm" muted>{exercise.instructions}</Text>}
    </Stack>
  );
}

export function ExerciseHowTo({ wid, exercise }: { wid: string; exercise: Exercise }) {
  const media = ExerciseMedia({ wid, exercise });
  const machine = machineHowTo(exercise);
  if (!media && !hasSteps(exercise) && !machine) return null;
  return (
    <Disclosure summary={media ? `Voir comment faire · ${exercise.name}` : `Comment faire · ${exercise.name}`}>
      <Stack gap={2}>{media}<MachineSteps exercise={exercise} /></Stack>
    </Disclosure>
  );
}
