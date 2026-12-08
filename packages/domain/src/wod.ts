import { z } from 'zod';
import { formatDuration2 } from './performances';
import { WOD_FORMAT_LABELS, wodTitle, type Block, type RepeatBlock, type WodFormat } from './structure';

/**
 * Score d’une séance chronométrée (AMRAP, For time), dit par l’élève dans son retour.
 * AMRAP : tours complets et répétitions du tour entamé. For time : le temps final, ou, si la limite tombe avant la fin,
 * les répétitions faites. « Adapté » : charges ou mouvements allégés (« scaled »), sinon fait comme prévu (« Rx »).
 */
export const wodScoreSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rounds'),
    rounds: z.number().int({ message: 'Nombre entier' }).min(0, { message: '0 au moins' }).max(500, { message: '500 au plus' }),
    reps: z.number().int({ message: 'Nombre entier' }).min(0, { message: '0 au moins' }).max(1000, { message: '1000 au plus' }),
    scaled: z.boolean().default(false),
  }).strict(),
  z.object({
    kind: z.literal('time'),
    seconds: z.number().int({ message: 'Nombre entier' }).min(1, { message: 'Temps positif' }).max(7200, { message: '2 h au plus' }),
    scaled: z.boolean().default(false),
  }).strict(),
  z.object({
    kind: z.literal('capped'),
    reps: z.number().int({ message: 'Nombre entier' }).min(0, { message: '0 au moins' }).max(5000, { message: '5000 au plus' }),
    scaled: z.boolean().default(false),
  }).strict(),
]);
export type WodScore = z.output<typeof wodScoreSchema>;

/** Le bloc noté d’une séance : le premier AMRAP ou For time (un EMOM se fait ou ne se fait pas, il n’a pas de score). */
export function scoredWod(blocks: Block[]): (RepeatBlock & { format: WodFormat }) | null {
  for (const b of blocks) {
    if (b.type === 'repeat' && b.format && b.format.kind !== 'emom') return b as RepeatBlock & { format: WodFormat };
  }
  return null;
}

/** « 5 tours + 12 répétitions », « 12:34 », « limite atteinte, 143 répétitions » ; « adapté » si allégé. */
export function describeWodScore(s: WodScore): string {
  const what = s.kind === 'rounds'
    ? `${s.rounds} tour${s.rounds > 1 ? 's' : ''}${s.reps ? ` + ${s.reps} répétition${s.reps > 1 ? 's' : ''}` : ''}`
    : s.kind === 'time' ? formatDuration2(s.seconds)
      : `limite atteinte, ${s.reps} répétition${s.reps > 1 ? 's' : ''}`;
  return s.scaled ? `${what} · adapté` : what;
}

/** Question du retour pour un bloc noté : « Ton score à l’AMRAP 12 min ». */
export function wodScoreQuestion(b: Pick<RepeatBlock, 'times' | 'format'>): string {
  return b.format ? `Ton score : ${wodTitle(b)}` : 'Ton score';
}

/** Libellé court du format (« AMRAP », « EMOM », « For time »). */
export const wodLabel = (f: WodFormat) => WOD_FORMAT_LABELS[f.kind];
