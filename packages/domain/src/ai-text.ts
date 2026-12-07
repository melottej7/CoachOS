import { z } from 'zod';

/**
 * D-268 · Le format imposé à l’IA (JSON) ne borne pas les longueurs. Une remarque de 312 caractères pour 300 permis
 * faisait rejeter toute une séance dictée (« La réponse de l’IA n’a pas le format attendu »). Un texte trop long est
 * coupé au dernier mot entier, avec « … », une liste trop longue gardée en tête : les bornes tiennent, rien n’est rejeté
 * pour si peu. Les vraies erreurs de format (type, jour 9, champ inconnu) restent refusées.
 */
export const clipText = (s: string, n: number): string => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const word = cut.replace(/\s+\S*$/, '');
  return `${(word.length >= n / 2 ? word : cut).replace(/[\s,;:]+$/, '')}…`;
};

/** Texte libre rendu par l’IA : espaces de bord retirés, `n` caractères au plus. */
export const aiText = (n: number) => z.string().transform((s) => clipText(s.trim(), n));

/** Liste rendue par l’IA : les `n` premiers éléments. */
export const aiList = <T extends z.ZodTypeAny>(item: T, n: number) => z.array(item).transform((xs) => xs.slice(0, n));
