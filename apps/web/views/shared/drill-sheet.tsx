import { drillName, drillsInBlocks, TEMPLATE_LEVEL_LABELS, type Block, type Drill } from '@coachos/domain';
import { Card, Disclosure, Eyebrow, Stack, Text } from '@/design';
import s from '@/views/athlete/exercise-howto.module.css';

/**
 * Bibliothèque, tranche 3 · Fiche d’un éducatif technique, comme celle d’un exercice (D-281) : à quoi il sert, le geste
 * étape par étape, ce qu’il faut sentir, erreurs fréquentes et correction, plus facile ou plus difficile ; le repère de
 * dosage pour le coach seulement.
 */
export function DrillSheet({ drill, coach = false }: { drill: Drill; coach?: boolean }) {
  const easier = drillName(drill.easier);
  const harder = drillName(drill.harder);
  return (
    <div className={s.sheet}>
      <Text size="sm" muted>{drill.purpose} · {TEMPLATE_LEVEL_LABELS[drill.level]}</Text>
      <section className={s.part}>
        <p className={s.partTitle}>Le geste</p>
        <ol className={s.cues}>{drill.steps.map((c) => <li key={c}>{c}</li>)}</ol>
      </section>
      <section className={s.part}>
        <p className={s.partTitle}>Tu dois le sentir</p>
        <Text size="sm">{drill.feel}</Text>
      </section>
      <section className={s.part}>
        <p className={s.partTitle}>Erreurs fréquentes</p>
        <ul className={s.mistakes}>
          {drill.mistakes.map(([err, fix]) => <li key={err}><span className={s.err}>{err}</span><span className={s.fix}>{fix}</span></li>)}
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
      {coach ? <Text size="sm" muted>Repère CoachOS : {drill.dose}</Text> : null}
    </div>
  );
}

/** Les éducatifs nommés dans les notes de la séance, chacun avec sa fiche ; rien s’il n’y en a pas. */
export function SessionDrills({ blocks, coach = false }: { blocks: readonly Block[]; coach?: boolean }) {
  const drills = drillsInBlocks(blocks);
  if (!drills.length) return null;
  return (
    <Card as="section" pad={4} aria-labelledby="seance-educatifs">
      <Stack gap={2}>
        <Eyebrow id="seance-educatifs">{drills.length > 1 ? `Les ${drills.length} éducatifs de la séance` : 'L’éducatif de la séance'}</Eyebrow>
        {drills.map((x) => (
          <Disclosure key={x.key} summary={`Comment faire · ${x.name}`}>
            <DrillSheet drill={x} coach={coach} />
          </Disclosure>
        ))}
      </Stack>
    </Card>
  );
}
