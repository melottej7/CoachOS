/**
 * D-223 · Voix enregistrée de « Suivre la séance ».
 * Les phrases fixes du suivi (signaux, encouragements, débuts d’annonce) sont enregistrées par une vraie personne :
 * le fondateur par défaut, plus tard le coach pour ses élèves. Ce qui change à chaque séance (nom d’exercice,
 * durée, charge) reste dit par la synthèse vocale du téléphone, phrase par phrase, dans l’ordre.
 * Tant qu’une phrase n’a pas d’enregistrement, la synthèse la dit : rien ne se tait.
 */

export interface VoiceClip {
  /** Nom du fichier, sans extension (ex. « prepare-toi » → prepare-toi.m4a). */
  id: string;
  /** Texte exact à lire, ponctuation comprise. */
  text: string;
  /** Pour la personne qui enregistre : quand l’élève l’entend, et sur quel ton. */
  when: string;
}

const SETS: VoiceClip[] = [];
// La dernière série s’annonce « Dernière série » (D-172) : « Série 3 sur 3 » n’est jamais dite.
for (let n = 2; n <= 5; n++) {
  for (let k = 1; k < n; k++) SETS.push({ id: `serie-${k}-sur-${n}`, text: `Série ${k} sur ${n}.`, when: 'Début d’une série, suivi du nom de l’exercice.' });
}

/** Dans l’ordre de lecture proposé à la personne qui enregistre. */
export const VOICE_CLIPS: VoiceClip[] = [
  { id: 'premier-exercice', text: 'Premier exercice.', when: 'Écran avant le premier exercice, suivi de son nom. Ton : accueillant.' },
  { id: 'exercice-suivant', text: 'Exercice suivant.', when: 'Écran entre deux exercices, suivi du nom.' },
  { id: 'dernier-exercice', text: 'Dernier exercice.', when: 'Avant le dernier exercice. Ton : « on y est presque ».' },
  { id: 'echauffement', text: 'Échauffement.', when: 'Avant un échauffement (vélo, rameur…).' },
  { id: 'retour-au-calme', text: 'Retour au calme.', when: 'Avant le retour au calme. Ton : posé.' },
  { id: 'lance-toi', text: 'Lance-toi quand tu veux.', when: 'Fin de l’écran entre deux exercices. Ton : détendu.' },
  { id: 'exercice-termine', text: 'Exercice terminé, bravo !', when: 'Quand un exercice est fini. Ton : content.' },
  ...SETS,
  { id: 'derniere-serie', text: 'Dernière série.', when: 'Début de la dernière série. Ton : motivant.' },
  { id: 'dernier-tour', text: 'Dernier tour.', when: 'Début du dernier tour d’un circuit. Ton : motivant.' },
  { id: 'recuperation', text: 'Récupération.', when: 'Début d’un repos, suivi de sa durée.' },
  { id: 'ensuite', text: 'Ensuite.', when: 'Pendant le repos, juste avant le nom de l’exercice suivant.' },
  { id: 'derniere-etape', text: 'Dernière étape.', when: 'Pendant le dernier repos de la séance.' },
  { id: 'repos-repars', text: 'Repos. Repars quand tu es prêt.', when: 'Repos libre entre deux exercices. Ton : calme.' },
  { id: 'prepare-toi', text: 'Prépare-toi.', when: '5 secondes avant la fin d’un repos. Ton : net.' },
  { id: 'encore-1-minute', text: 'Encore 1 minute.', when: 'À 1 minute de la fin d’un effort.' },
  { id: 'encore-10-secondes', text: 'Encore 10 secondes.', when: 'À 10 secondes de la fin. Ton : tonique.' },
  { id: 'mi-chemin', text: 'À mi-chemin, continue !', when: 'Au milieu d’un long effort. Ton : encourageant.' },
  { id: 'seance-terminee', text: 'Séance terminée. Bravo !', when: 'Fin de la séance. Ton : fier, chaleureux.' },
];

export const VOICE_CLIP_IDS = new Set(VOICE_CLIPS.map((c) => c.id));

/** Comparaison souple : casse, espaces, ponctuation finale et deux-points ignorés. */
export function clipKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').replace(/[\s.!?:,;…]+$/u, '').trim();
}
const BY_KEY = new Map(VOICE_CLIPS.map((c) => [clipKey(c.text), c.id]));

export type VoicePart = { clip: string } | { say: string };

/**
 * Découpe une annonce en morceaux : un enregistrement quand il existe (`available`), la synthèse sinon.
 * On cherche d’abord la phrase entière, puis chaque phrase, puis chaque morceau séparé par « : » ou « , ».
 * Les morceaux de synthèse qui se suivent sont réunis (une seule phrase, plus naturelle).
 */
export function voicePlan(text: string, available: ReadonlySet<string>): VoicePart[] {
  const parts: VoicePart[] = [];
  const pushSay = (t: string) => {
    const s = t.trim();
    if (!s) return;
    const last = parts[parts.length - 1];
    if (last && 'say' in last) last.say = `${last.say} ${s}`;
    else parts.push({ say: s });
  };
  const hit = (t: string) => {
    const id = BY_KEY.get(clipKey(t));
    return id && available.has(id) ? id : null;
  };
  const whole = hit(text);
  if (whole) return [{ clip: whole }];
  const sentences = text.match(/[^.!?]+[.!?]*/gu) ?? [text];
  for (const sentence of sentences) {
    const id = hit(sentence);
    if (id) { parts.push({ clip: id }); continue; }
    // « Premier exercice : Squat. », « Récupération, 40 secondes. »
    const m = /^(.*?)\s*([:,])\s+(.*)$/su.exec(sentence.trim());
    const head = m ? hit(m[1]!) : null;
    if (m && head) { parts.push({ clip: head }); pushSay(m[3]!); continue; }
    pushSay(sentence);
  }
  return parts;
}
