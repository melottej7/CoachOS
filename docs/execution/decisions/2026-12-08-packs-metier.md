# Packs métier par spécialité · 2026-12-08

- **Problème ou demande.** Tranche 9 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) ; le fondateur veut une application pour tous les coachs selon la spécialité qu’ils ont choisie, pas seulement l’endurance.
- **Décision.** Un pack métier par spécialité (`packages/domain/src/packs.ts`), choisi d’après les sports encadrés du profil de l’espace (modules D-102) : Endurance, Musculation et préparation physique. Chaque pack dit ce que l’IA regarde d’abord (ligne « Spécialité du coach » dans le brief du matin), ce qui s’adapte dans l’app (dit au coach dans Paramètres › Mon espace) et ses bornes proposées pour « Ce que CoachOS fait de lui-même » (musculation : dès un effort de 9, 2 jours, 15 %). La méthode garde `autonomy` à null tant que le coach n’a rien réglé.
- **Écart au plan.** Pas de migration : les sports encadrés existent déjà. Une spécialité hors de ces sports (sports collectifs, remise en forme, yoga…) demandera de nouveaux sports en base (migration) et un pack de plus : à décider avec le fondateur selon les coachs testeurs.
- **Vérifié.** Typecheck ; tests domaine (packs, brief avec la spécialité) ; tests serveur du brief et des ajustements ; parcours `packs-metier` à 1440 et 390 px. **Non vérifié** : en ligne ; brief avec la vraie IA.

## Pour ETAT.md après la fusion

- Fait et en ligne : packs métier Endurance et Musculation, d’après les sports encadrés : brief de l’IA orienté par la spécialité, bornes d’autonomie proposées par pack, pack dit dans Paramètres (décision 2026-12-08-packs-metier).
- Pour le fondateur : quelles autres spécialités ouvrir (nouveaux sports en base) ?
- En cours et à suivre : tranche 10, assistant qui agit.
