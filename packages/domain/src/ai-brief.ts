import { z } from 'zod';
import { aiList, aiText } from './ai-text';
import { LEVEL_LABELS, type Level } from './athlete-profile';
import { SPORT_LABELS, type Sport } from './sports';

/**
 * Décision 2026-12-08-brief-du-matin · Le brief du matin : en tête de l’Accueil, l’IA dit en deux minutes qui va mal,
 * qui décroche, qui progresse et quoi décider. Elle ne lit que des faits d’entraînement chiffrés de la semaine, chaque
 * élève désigné par une référence (E1, E2…) : ni nom, ni texte de retour ou de message, ni point de la semaine, ni
 * réponse « à 100 % ? », ni rien de Strava. Le coach décide : chaque ligne mène au dossier de l’élève.
 */
export const AI_BRIEF_PROMPT_VERSION = 'brief-v1';
/** Au-delà, les élèves sans signal sont comptés sans être détaillés : le brief garde un coût stable. */
export const BRIEF_MAX_ATHLETES = 120;

export interface BriefAthleteFacts {
  ref: string;
  sport: Sport | null;
  level: Level | null;
  /** Semaine en cours : séances publiées. */
  done: number; partial: number; missed: number; silent: number; upcoming: number;
  /** Retours de séance pas encore traités par le coach. */
  openReviews: number;
  /** Régularité des quatre dernières semaines (faites / prévues), effort moyen déclaré (0-10). */
  regularityPct: number | null;
  avgEffort: number | null;
  /** Aucune séance publiée dans les 7 prochains jours. */
  noUpcoming: boolean;
  /** Jours jusqu’au prochain objectif daté, s’il est dans les 8 semaines. */
  goalInDays: number | null;
}

export interface BriefFacts { weekday: string; athletes: BriefAthleteFacts[]; others: number;
  /** Décision 2026-12-08-packs-metier : ce que le coach encadre, et donc ce qu’il faut regarder d’abord. */
  focus?: string }

export const BRIEF_KINDS = ['urgent', 'decide', 'info'] as const;
export type BriefKind = (typeof BRIEF_KINDS)[number];
export const BRIEF_KIND_LABELS: Record<BriefKind, string> = { urgent: 'Urgent', decide: 'À décider', info: 'Pour info' };

export const briefOutputSchema = z.object({
  resume: aiText(240),
  lignes: aiList(z.object({
    kind: z.enum(BRIEF_KINDS),
    ref: z.string().nullable(),
    texte: aiText(200),
  }).strict(), 6),
}).strict();
export type BriefOutput = z.output<typeof briefOutputSchema>;

export const AI_BRIEF_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['resume', 'lignes'],
  properties: {
    resume: { type: 'string' },
    lignes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'ref', 'texte'],
        properties: { kind: { type: 'string', enum: [...BRIEF_KINDS] }, ref: { anyOf: [{ type: 'string' }, { type: 'null' }] }, texte: { type: 'string' } },
      },
    },
  },
} as const;

export const AI_BRIEF_SYSTEM_PROMPT = [
  'Rôle : assistant interne d’un coach sportif qui suit de 20 à 100 élèves. Tu prépares son brief du matin : ce qui mérite son attention aujourd’hui, en deux minutes de lecture.',
  'Le contexte liste les élèves par référence (E1, E2…) avec des faits chiffrés de la semaine : séances faites, faites en partie, non faites, sans nouvelle (passées sans retour), à venir ; retours à traiter ; régularité sur 4 semaines ; effort moyen déclaré (0 à 10) ; absence de séance publiée sur 7 jours ; jours avant l’objectif.',
  'Rends « resume » : une phrase sur l’effectif (combien d’élèves suivis, combien demandent une action aujourd’hui). Puis « lignes » : six au plus, de la plus urgente à la moins urgente, chacune pour un élève (ref) ou pour tout l’effectif (ref null).',
  'kind « urgent » : plusieurs séances sans nouvelle ou non faites, objectif proche sans séance, effort moyen très élevé. « decide » : une décision à prendre (alléger, relancer, publier la semaine, traiter des retours). « info » : un progrès ou une bonne régularité à saluer.',
  'Chaque texte : une phrase courte, le fait chiffré puis l’action proposée (« 2 séances sans nouvelle depuis lundi : relance-le. »). N’invente aucun fait. Jamais d’avis médical ni de diagnostic. Tutoiement envers le coach, jamais de nom.',
].join('\n');

const line = (a: BriefAthleteFacts) => {
  const bits = [
    `${a.ref}`,
    a.sport ? SPORT_LABELS[a.sport] : 'sport inconnu',
    a.level ? LEVEL_LABELS[a.level].label : null,
    `faites ${a.done}`, a.partial ? `en partie ${a.partial}` : null, a.missed ? `non faites ${a.missed}` : null,
    a.silent ? `sans nouvelle ${a.silent}` : null, `à venir ${a.upcoming}`,
    a.openReviews ? `retours à traiter ${a.openReviews}` : null,
    a.regularityPct !== null ? `régularité ${a.regularityPct} %` : null,
    a.avgEffort !== null ? `effort moyen ${a.avgEffort}` : null,
    a.noUpcoming ? 'aucune séance publiée sur 7 jours' : null,
    a.goalInDays !== null ? `objectif dans ${a.goalInDays} j` : null,
  ];
  return bits.filter(Boolean).join(' · ');
};

export function briefUserMessage(f: BriefFacts): string {
  return [
    ...(f.focus ? [`Spécialité du coach : ${f.focus}.`] : []),
    `Aujourd’hui : ${f.weekday}. ${f.athletes.length} élève${f.athletes.length > 1 ? 's' : ''} détaillé${f.athletes.length > 1 ? 's' : ''}${f.others ? `, ${f.others} autres sans signal` : ''}.`,
    '<effectif>', ...f.athletes.map(line), '</effectif>',
  ].join('\n');
}

/** Score de priorité, partagé par la sélection des élèves envoyés et la simulation sans clé. */
export function briefScore(a: BriefAthleteFacts): number {
  return a.silent * 3 + a.missed * 3 + a.partial + a.openReviews * 2 + (a.noUpcoming ? 2 : 0)
    + (a.goalInDays !== null && a.goalInDays <= 14 && a.noUpcoming ? 4 : 0) + (a.avgEffort !== null && a.avgEffort >= 8 ? 2 : 0);
}

const pl = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Sans clé : un brief déterministe tiré des mêmes faits, mêmes règles de priorité. */
export function simulateBrief(f: BriefFacts): BriefOutput {
  const sorted = [...f.athletes].sort((a, b) => briefScore(b) - briefScore(a));
  const look = sorted.filter((a) => briefScore(a) > 0);
  const total = f.athletes.length + f.others;
  const lignes: BriefOutput['lignes'] = [];
  for (const a of look.slice(0, 5)) {
    if (a.silent + a.missed >= 2) lignes.push({ kind: 'urgent', ref: a.ref, texte: `${pl(a.silent + a.missed, 'séance', 'séances')} sans nouvelle ou non faite${a.silent + a.missed > 1 ? 's' : ''} cette semaine : prends de ses nouvelles.` });
    else if (a.openReviews) lignes.push({ kind: 'decide', ref: a.ref, texte: `${pl(a.openReviews, 'retour', 'retours')} à traiter : réponds-lui.` });
    else if (a.noUpcoming) lignes.push({ kind: 'decide', ref: a.ref, texte: `Aucune séance publiée sur 7 jours${a.goalInDays !== null ? `, objectif dans ${a.goalInDays} j` : ''} : publie sa semaine.` });
    else if (a.silent + a.missed + a.partial) lignes.push({ kind: 'decide', ref: a.ref, texte: `Une séance à regarder cette semaine : vérifie si la suite tient.` });
    else lignes.push({ kind: 'decide', ref: a.ref, texte: `Effort moyen de ${a.avgEffort} : envisage une semaine plus légère.` });
  }
  const steady = sorted.find((a) => briefScore(a) === 0 && a.regularityPct !== null && a.regularityPct >= 90);
  if (steady && lignes.length < 6) lignes.push({ kind: 'info', ref: steady.ref, texte: `Régularité de ${steady.regularityPct} % sur 4 semaines : un mot pour l’encourager.` });
  const resume = look.length
    ? `${pl(total, 'élève suivi', 'élèves suivis')} : ${look.length} ${look.length > 1 ? 'demandent' : 'demande'} une action aujourd’hui.`
    : `${pl(total, 'élève suivi', 'élèves suivis')} : rien à décider aujourd’hui.`;
  return { resume, lignes };
}

/** Lignes rendues par l’IA, ramenées aux élèves connus (une référence inventée est retirée, pas affichée). */
export function resolveBrief<T>(out: BriefOutput, byRef: Map<string, T>): { resume: string; lignes: { kind: BriefKind; who: T | null; texte: string }[] } {
  return {
    resume: out.resume,
    lignes: out.lignes.filter((l) => l.ref === null || byRef.has(l.ref)).map((l) => ({ kind: l.kind, who: l.ref ? byRef.get(l.ref)! : null, texte: l.texte })),
  };
}
