import { z } from 'zod';
import type { ResultState } from './feedback';

// Messagerie coach élève (CE-H-07, CE-E-02, D-033). Tout envoi reste explicite : jamais de message automatique.

const messageBody = z
  .string({ message: 'Message : texte attendu' })
  .transform((v) => v.trim())
  .pipe(z.string().min(1, { message: 'Écris un message avant d’envoyer' }).max(2000, { message: 'Message : 2000 caractères au plus' }));

export const sendMessageSchema = z
  .object({
    body: messageBody,
    /** Séance dont parle le message (D-036). */
    workoutId: z.uuid().nullish().transform((v) => v ?? null),
    /** D-249 : message auquel on répond (même fil). */
    replyToId: z.uuid().nullish().transform((v) => v ?? null),
    /** D-249 : retour de séance auquel on répond (fil privé seulement). */
    replyToFeedbackId: z.uuid().nullish().transform((v) => v ?? null),
  })
  .strict()
  .refine((v) => !(v.replyToId && v.replyToFeedbackId), { message: 'Une seule réponse à la fois', path: ['replyToId'] });

export const receiptSchema = z.object({ messageId: z.uuid() }).strict();

/** D-249 : réactions proposées sous un message, comme dans une messagerie instantanée. Une par personne et par message. */
export const MESSAGE_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🔥'] as const;
export type MessageReaction = (typeof MESSAGE_REACTIONS)[number];

/** Modifier un message texte déjà envoyé : mêmes limites qu’à l’envoi. */
export const editMessageSchema = z.object({ body: messageBody }).strict();

/** Réagir (emoji) ou retirer sa réaction (null). */
export const reactionSchema = z
  .object({ emoji: z.enum(MESSAGE_REACTIONS, { message: 'Réaction inconnue' }).nullable() })
  .strict();

/** Identifiant de réponse dans la barre d’URL d’un vocal (?replyToId=). */
export const replyParamSchema = z.uuid().nullish().transform((v) => v ?? null);

/** Réponses rapides sous un retour (CE-H-08) : proposées au coach, envoyées seulement sur son geste. */
export const QUICK_REPLIES = [
  'Bravo ! 👏',
  'Bien joué, continue comme ça.',
  'Merci pour ton retour, j’ajuste la suite en conséquence.',
  'Bien noté. Écoute tes sensations et lève le pied si besoin.',
] as const;

/**
 * D-212 (journée réelle) : « Bravo ! 👏 » partait en un clic sous une séance pas faite. Les réponses suivent l’état du retour :
 * séance faite en partie, ou pas faite (reportée comprise). Toujours envoyées sur le seul geste du coach.
 */
export const QUICK_REPLIES_PARTIAL = [
  'Bien joué d’avoir fait ce que tu pouvais 👍',
  'Pas de souci, j’adapte la suite.',
  'Qu’est-ce qui t’a freiné·e ? Dis-m’en un mot.',
  'Bien noté. Écoute tes sensations et lève le pied si besoin.',
] as const;
export const QUICK_REPLIES_MISSED = [
  'Pas de souci, j’adapte la suite.',
  'Merci de m’avoir prévenu·e. On reprend tranquillement à la prochaine.',
  'Qu’est-ce qui t’en a empêché·e ? Dis-m’en un mot.',
] as const;
/** La question « Qu’est-ce qui… » disparaît quand l’élève a déjà dit pourquoi (raison touchée ou commentaire). */
export function quickRepliesFor(state: ResultState | null | undefined, reasonGiven = false): readonly string[] {
  const list = state === 'partial' ? QUICK_REPLIES_PARTIAL : state === 'missed' || state === 'postponed' ? QUICK_REPLIES_MISSED : QUICK_REPLIES;
  return reasonGiven && list !== QUICK_REPLIES ? list.filter((q) => !q.startsWith('Qu’est-ce qui')) : list;
}

/**
 * D-215 (choix du fondateur) : l’élève lit le prénom de son coach à côté de l’espace, « Marine · Atelier Endurance ».
 * Sans nom connu, ou si l’espace porte déjà ce prénom, le nom de l’espace seul.
 */
export function coachThreadName(coachName: string | null | undefined, workspaceName: string): string {
  const first = coachName?.trim().split(/\s+/)[0];
  if (!first || workspaceName.toLocaleLowerCase('fr').includes(first.toLocaleLowerCase('fr'))) return workspaceName;
  return `${first} · ${workspaceName}`;
}

/** Extrait d’un message pour une liste. */
export function excerpt(body: string, max = 90): string {
  const one = body.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

// ---------- Vocaux (CE-H-09) ----------

export const VOICE_MAX_BYTES = 3 * 1024 * 1024;
export const VOICE_MAX_SECONDS = 180;
export type VoiceType = 'audio/webm' | 'audio/ogg' | 'audio/mp4';

/** Format reconnu d’après les premiers octets (WebM/Matroska, Ogg, MP4/M4A), jamais d’après le type déclaré. */
export function detectAudioType(b: Uint8Array): VoiceType | null {
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return 'audio/ogg';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'audio/mp4';
  return null;
}

/** « 1:05 ». */
export function formatVoiceDuration(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
