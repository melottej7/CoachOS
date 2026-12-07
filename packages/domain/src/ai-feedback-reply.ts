import { z } from 'zod';
import { redactNames } from './ai-coach';
import { CHANGE_LABELS, DIFFICULTY_LABELS, FEELING_LABELS, READINESS_COACH, RESULT_STATE_LABELS, type Change, type Difficulty, type Readiness, type ResultState } from './feedback';
import { SPORT_LABELS, type Sport } from './sports';
import { describeBlock, type Block } from './structure';
import type { StrengthEntry } from './strength-log';
import { aiList, aiText } from './ai-text';

/**
 * IA-6 (D-206) · Réponse proposée à un retour d’élève. L’IA lit la séance prévue et le retour saisi par l’élève,
 * jamais ses activités de montre ni rien d’importé d’un service (règle : pas de données Strava ou dérivées), et
 * jamais son nom. Elle propose une réponse courte dans le ton du coach, et, à part, une piste d’ajustement pour lui
 * seul. Rien ne part sans le coach : il relit, corrige, puis envoie lui-même.
 */
export const AI_REPLY_PROMPT_VERSION = 'reply-v1';
export const AI_REPLY_MAX = 600;

export const replyRequestSchema = z.object({}).strict();

export const replyOutputSchema = z.object({
  status: z.enum(['ready', 'abstain']),
  /** Le message à l’élève, tutoiement, deux à quatre phrases. */
  reponse: aiText(AI_REPLY_MAX),
  /** Pour le coach seul : une piste pour la suite (jamais envoyée). */
  ajustement: aiText(240),
  /** Pour le coach seul : un signal à vérifier (douleur, fatigue persistante) ; vide sinon. */
  vigilance: aiText(240),
  remarque: aiText(300),
}).strict();
export type ReplyOutput = z.output<typeof replyOutputSchema>;

export const AI_REPLY_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'reponse', 'ajustement', 'vigilance', 'remarque'],
  properties: {
    status: { type: 'string', enum: ['ready', 'abstain'] },
    reponse: { type: 'string' },
    ajustement: { type: 'string' },
    vigilance: { type: 'string' },
    remarque: { type: 'string' },
  },
} as const;

export const AI_REPLY_SYSTEM_PROMPT = [
  'Rôle : assistant interne d’un coach d’endurance et de musculation. Tu prépares le brouillon de sa réponse au retour d’un élève ; le coach relit, corrige et envoie lui-même.',
  'Lis la séance prévue et le retour. « reponse » : deux à quatre phrases courtes, au tutoiement, dans le ton de la méthode du coach si elle est donnée. Accuse réception de ce que l’élève a dit (ressenti, effort, difficulté, commentaire), dis un mot juste sur ce qui s’est passé, et donne une consigne simple pour la suite si elle découle du retour.',
  'Jamais de nom (l’élève est « l’élève »), jamais de salutation de formule (« Bonjour », signature), jamais de mention de l’IA. N’invente aucun chiffre ni aucune séance : seulement ce que contiennent les faits.',
  'Douleur, blessure, malaise ou fatigue qui dure : pas de diagnostic ni de conseil médical. Dans « reponse », propose d’en parler ou de consulter si ça persiste ; dans « vigilance », résume le signal pour le coach (une phrase). Sinon « vigilance » est vide.',
  '« ajustement » : pour le coach seul, une piste concrète pour la prochaine séance (une phrase), ou vide si rien ne l’appelle.',
  'Si le retour est vide (ni ressenti, ni effort, ni commentaire), réponds status « abstain », réponse vide, et dis dans remarque qu’il n’y a rien à quoi répondre.',
].join('\n');

/** Les faits envoyés : sans nom, sans activités de montre. */
export interface ReplyFacts {
  sport: string;
  seance: { titre: string; deroule: string[]; consignes: string | null };
  retour: {
    etat: string; ressenti: string | null; effort: string | null; forme: string | null;
    difficultes: string[]; changements: string[]; dureeMin: number | null; distanceKm: number | null;
    musculation: string[]; commentaire: string | null;
  };
}

export function replyFacts(input: {
  names: string[];
  workout: { sport: Sport; title: string; instructions: string | null; intervals: Block[] };
  feedback: {
    state: ResultState; overallFeeling: number | null; rpe: number | null; readiness: Readiness | null;
    difficulties: Difficulty[]; changes: Change[]; durationSeconds: number | null; distanceM: number | null;
    strengthLog: StrengthEntry[]; comment: string | null;
    /** D-260 : durée et distance tirées de Strava (`measuredFromStrava`) : jamais envoyées. */
    fromStrava?: boolean;
  };
}): ReplyFacts {
  const r = (t: string | null) => (t ? redactNames(t, input.names).slice(0, 1000) : null);
  const f = input.feedback;
  const w = input.workout;
  return {
    sport: SPORT_LABELS[w.sport],
    seance: {
      titre: redactNames(w.title, input.names),
      deroule: w.intervals.slice(0, 12).map((b) => describeBlock(b, w.sport)),
      consignes: r(w.instructions)?.slice(0, 400) ?? null,
    },
    retour: {
      etat: RESULT_STATE_LABELS[f.state],
      ressenti: f.overallFeeling ? FEELING_LABELS[f.overallFeeling as 1 | 2 | 3 | 4 | 5] : null,
      effort: f.rpe !== null ? `${f.rpe}/10` : null,
      forme: f.readiness ? READINESS_COACH[f.readiness] : null,
      difficultes: f.difficulties.map((d) => DIFFICULTY_LABELS[d]),
      changements: f.changes.map((c) => CHANGE_LABELS[c]),
      dureeMin: f.durationSeconds && !f.fromStrava ? Math.round(f.durationSeconds / 60) : null,
      distanceKm: f.distanceM && !f.fromStrava ? Math.round(f.distanceM / 100) / 10 : null,
      musculation: f.strengthLog.slice(0, 12).map((e) => `${redactNames(e.name, input.names)} : ${e.sets.map((x) => [x.reps ? `${x.reps}` : null, x.seconds ? `${x.seconds} s` : null, x.kg ? `${x.kg} kg` : null].filter(Boolean).join(' × ')).filter(Boolean).join(', ')}`),
      commentaire: r(f.comment),
    },
  };
}

/** Le retour dit-il quelque chose à quoi répondre ? */
export const replyHasSubstance = (f: ReplyFacts) =>
  Boolean(f.retour.ressenti || f.retour.effort || f.retour.forme || f.retour.commentaire || f.retour.difficultes.length || f.retour.changements.length || f.retour.etat !== RESULT_STATE_LABELS.completed);

export const replyUserMessage = (f: ReplyFacts) =>
  `<faits>${JSON.stringify(f)}</faits>\n<demande>Prépare ma réponse à ce retour.</demande>`;

const PAIN = /douleur|mal (au|à la|aux)|bless|tendin|genou|cheville|mollet|dos|malaise|vertige/i;

/** Sans clé : une réponse simple et déterministe, construite des mêmes faits. */
export function simulateReply(f: ReplyFacts): ReplyOutput {
  if (!replyHasSubstance(f)) return { status: 'abstain', reponse: '', ajustement: '', vigilance: '', remarque: 'Le retour ne dit encore rien à quoi répondre.' };
  const r = f.retour;
  const pain = Boolean(r.commentaire && PAIN.test(r.commentaire));
  const rpe = r.effort ? Number(r.effort.split('/')[0]) : null;
  const parts: string[] = [];
  if (r.etat === RESULT_STATE_LABELS.missed || r.etat === RESULT_STATE_LABELS.postponed) {
    parts.push('Merci de m’avoir prévenu, pas de souci pour cette fois.');
    parts.push(r.difficultes.length ? `Je note : ${r.difficultes.join(', ').toLowerCase()}.` : 'On la recale quand ça t’arrange.');
  } else {
    parts.push(`Merci pour ton retour sur « ${f.seance.titre} ».`);
    if (rpe !== null && rpe >= 8) parts.push('C’était exigeant : bien joué de l’avoir tenue.');
    else if (rpe !== null && rpe <= 4) parts.push('Effort bien contenu, c’est exactement ce qu’on cherchait.');
    else parts.push('Bonne séance, tu restes sur la bonne trajectoire.');
    if (r.difficultes.length) parts.push(`J’ai bien noté : ${r.difficultes.join(', ').toLowerCase()}.`);
  }
  if (pain) parts.push('Pour la douleur, on en parle avant la prochaine séance ; si ça persiste, consulte.');
  return {
    status: 'ready',
    reponse: parts.join(' ').slice(0, AI_REPLY_MAX),
    ajustement: rpe !== null && rpe >= 8 ? 'Prochaine séance un cran plus facile, ou récupération plus longue.' : '',
    vigilance: pain ? 'L’élève signale une douleur : à vérifier avant la prochaine séance.' : '',
    remarque: 'Simulation : réponse construite sans IA réelle.',
  };
}

/** Ce qui part au coach : réponse bornée, sans nom resté par erreur. */
export function cleanReply(out: ReplyOutput, names: string[]): ReplyOutput {
  const tidy = (t: string) => redactNames(t, names).replace(/\s+/g, ' ').trim();
  return { ...out, reponse: tidy(out.reponse).slice(0, AI_REPLY_MAX), ajustement: tidy(out.ajustement), vigilance: tidy(out.vigilance) };
}
