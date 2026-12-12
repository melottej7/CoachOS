'use client';

import { useId, useState } from 'react';
import { describeBlock, describeTotals, parseNotation, structureTotals, toNotation, type Block, type References, type Sport, isStrength, isHybrid } from '@coachos/domain';
import { Button, Cluster, DataTable, Disclosure, Icon, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import s from './builder.module.css';

// CE-B-09 (D-041) : écrire la séance comme sur papier ; aperçu et erreurs au fil de la saisie.
// D-094 : le principe est expliqué (texte → blocs), l’aperçu montre chaque bloc compris et l’aide donne des exemples.

/** D-096 : exemples de musculation. */
const STRENGTH_EXAMPLES: [write: string, means: string][] = [
  ['10 squats', '10 répétitions de squat (l’exercice de ta bibliothèque, avec sa vidéo)'],
  ['10 squat goblet 16kg', 'avec une charge de 16 kg'],
  ["4×(10 pompes + repos 1'30)", '4 séries de 10 pompes, 1 min 30 de repos entre les séries'],
  ["4×10 presse à cuisses 60kg R2'", '4 séries de 10 à 60 kg, 2 min de récupération entre les séries'],
  ['30" planche', '30 secondes de planche'],
  ["3×(12 fentes arrière + 30\" planche + repos 1')", 'un circuit de 3 tours'],
  ['« Garde le dos droit »', 'une consigne pour l’exercice juste avant'],
  ['10 squats effort 7/10', 'une série à un effort de 7 sur 10'],
  ["8' effort 3/10", '8 minutes d’échauffement, effort 3 sur 10'],
];

/** Remise en forme, Hyrox, CrossFit : les formats chronométrés en plus de la musculation. */
const WOD_EXAMPLES: [write: string, means: string][] = [
  ["AMRAP 12'(10 wall ball 9kg + 15 burpees)", 'le plus de tours possible en 12 minutes'],
  ["EMOM 10'(5 tractions + 10 pompes)", 'un tour au début de chaque minute, 10 minutes'],
  ["E2MOM 20'(500m rameur + 10 burpees)", 'un tour toutes les 2 minutes, 10 tours'],
  ["For time cap 15' 3×(21 thrusters 40kg + 21 tractions)", '3 tours au plus vite, limite 15 minutes'],
  ['For time (1km SkiErg + 50m traîneau poussé 152kg + 1km course)', 'un enchaînement chronométré, sans limite'],
  ['Tabata(air squats)', '8 fois 20 secondes d’effort, 10 secondes de repos'],
  ['Tabata(burpees + mountain climbers)', 'les deux mouvements alternés, 8 fois en tout'],
];

const EXAMPLES: [write: string, means: string][] = [
  ["15' Z1", '15 minutes en zone 1'],
  ['2km @4\'30/km', '2 km à 4\'30 par kilomètre'],
  ['10×(400m Z6 + R200m)', '10 fois : 400 m en zone 6, puis 200 m de récupération'],
  ['3×(10\' Z4 + R2\')', '3 fois : 10 minutes en zone 4, puis 2 minutes de récupération'],
  ["6×(1' Z4 + R1' marche)", 'la récupération en marchant ; « trot » marche aussi'],
  ['« Reste détendu »', 'une consigne pour l’étape juste avant'],
  ['+', 'passe à l’étape suivante'],
  ["vélo 1h Z2 + course 20' Z3", 'un enchaînement de deux sports'],
];

/** D-233 : pour un débutant, les zones s’écrivent en mots ; les chiffres restent lus. */
const WORD_EXAMPLES: [write: string, means: string][] = [
  ["10' très facile", 'zone 1 : récupération'],
  ["30' facile", 'zone 2 : il parle en phrases complètes'],
  ["20' modéré", 'zone 3 : il parle par bouts de phrase'],
  ["6×(1' soutenu + R1' marche)", 'zone 4, puis 1 minute de récupération en marchant'],
  ["3×(2' dur + R2' trot)", 'zone 5, puis 2 minutes de récupération en trottinant'],
  ["6×(30\" très dur + R1')", 'zone 6'],
  ["5×(15\" vite + R1')", 'zone 7 : vite mais relâché'],
  ['« Reste détendu »', 'une consigne pour l’étape juste avant'],
  ['+', 'passe à l’étape suivante'],
];

/** D-164 : le cardio en paliers ne s’écrit pas en notation rapide ; « Remplacer » l’effacerait. */
const hasCardio = (bs: Block[]): boolean => bs.some((b) => (b.type === 'step' ? Boolean(b.cardio) : hasCardio(b.steps)));

/** Consignes « … » écrites dans un bloc (et ses répétitions), pour montrer qu’elles sont gardées. */
const notesOf = (b: Block): string[] => (b.type === 'step' ? (b.note ? [b.note] : []) : b.steps.flatMap(notesOf));

export function QuickNotation({ sport, blocks, refs, words, onApply }: {
  sport: Sport; blocks: Block[]; refs?: References; words?: boolean; onApply: (blocks: Block[], mode: 'replace' | 'append') => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const parsed = parseNotation(text, sport);
  const ready = !!text.trim() && !parsed.errors.length && parsed.blocks.length > 0;
  const rows = Math.min(6, Math.max(3, Math.ceil(text.length / 55)));
  const cardio = hasCardio(blocks);
  return (
    <details className={s.qn} open={open} onToggle={(e) => {
      const o = (e.currentTarget as HTMLDetailsElement).open;
      setOpen(o);
      if (o && !text.trim() && !cardio) setText(toNotation(blocks, sport, { words }));
    }}>
      <summary className={s.qnSummary}><Icon name="edit" size={16} />Écrire la séance en texte</summary>
      <Stack gap={3} className={s.qnBody}>
        <Text size="sm" muted>
          Plus rapide que les boutons : écris toute la séance d’un coup, comme dans tes programmes. CoachOS la découpe en blocs et te montre ce qu’il a compris avant que tu l’appliques.
          {cardio ? ' Cette séance a du cardio en paliers, que le texte ne sait pas écrire : tu peux seulement ajouter des blocs à la fin.' : blocks.length ? ' Le texte reprend la séance actuelle : modifie-le ou efface-le.' : ''}
        </Text>
        <label htmlFor={`${id}-t`} className={s.label}>Ta séance en texte</label>
        <textarea id={`${id}-t`} className={cx(s.control, s.qnText)} rows={rows} spellCheck={false} autoCapitalize="off" autoComplete="off"
          placeholder={isHybrid(sport) ? "8' effort 3/10 + AMRAP 12'(10 wall ball 9kg + 15 burpees)" : isStrength(sport) ? "8' effort 3/10 + 4×(10 squats 20kg + repos 1'30) + 3×(30\" planche + repos 30\")" : words ? "10' très facile + 6×(1' soutenu + R1' marche) + 8' très facile" : "15' Z1 + 8×(400m Z6 + R200m) + 10' Z1"} value={text} onChange={(e) => setText(e.target.value)}
          aria-describedby={`${id}-out`} aria-invalid={parsed.errors.length ? true : undefined} />
        <Disclosure summary="Comment l’écrire ?">
          <Stack gap={2}>
            <DataTable caption="Exemples d’écriture" head={['Tu écris', 'Ça donne']}
              rows={(isHybrid(sport) ? [...WOD_EXAMPLES, ...STRENGTH_EXAMPLES.slice(0, 4)] : isStrength(sport) ? STRENGTH_EXAMPLES : words ? WORD_EXAMPLES : EXAMPLES).map(([w, m]) => ({ key: w, cells: [<code key="w">{w}</code>, m] }))} />
            {isStrength(sport) ? <Text size="sm" muted>Le nom écrit après le nombre de répétitions désigne l’exercice ; s’il existe dans ta bibliothèque, l’élève voit sa vidéo.</Text> : null}
            <Text size="sm" muted>Aussi : <code>45&quot;</code> secondes, <code>1h30</code>, {isStrength(sport) ? null : <><code>{words ? 'Z2' : 'facile'}</code>, </>}<code>95%FTP</code>, <code>150bpm</code>. <code>x</code> ou <code>*</code> valent <code>×</code>.</Text>
          </Stack>
        </Disclosure>
        <div id={`${id}-out`} aria-live="polite">
          {parsed.errors.length ? (
            <ul className={s.qnErrors}>{parsed.errors.slice(0, 4).map((e, k) => <li key={k}>{e.message}</li>)}</ul>
          ) : ready ? (
            <Stack gap={1} className={s.qnOk}>
              <Text size="sm" tone="success"><Icon name="check" size={14} /> CoachOS a compris {parsed.blocks.length} bloc{parsed.blocks.length > 1 ? 's' : ''} · {describeTotals(structureTotals(parsed.blocks, { sport, refs }))}</Text>
              <ol className={s.preview}>{parsed.blocks.map((b, k) => <li key={k}>{describeBlock(b, sport)}{notesOf(b).map((n) => <span key={n} className={s.muted}> « {n} »</span>)}</li>)}</ol>
            </Stack>
          ) : null}
        </div>
        <Cluster gap={2}>
          {cardio ? null : (
            <Button variant="primary" disabled={!ready} onClick={() => { onApply(parsed.blocks, 'replace'); setText(''); setOpen(false); }}>
              {blocks.length ? 'Remplacer la séance par ces blocs' : 'Créer ces blocs'}
            </Button>
          )}
          {blocks.length ? <Button variant={cardio ? 'primary' : undefined} disabled={!ready} onClick={() => { onApply(parsed.blocks, 'append'); setText(''); setOpen(false); }}>Ajouter ces blocs à la fin</Button> : null}
        </Cluster>
      </Stack>
    </details>
  );
}
