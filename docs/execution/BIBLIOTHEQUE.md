# Bibliothèque : audit et plan de refonte (D-197)

Demande du fondateur (28 novembre 2026) : « repenser toute la bibliothèque des exercices : facile, instinctif et fluide dans le choix et la création des séances ». État : **plan accepté par le fondateur le 28 novembre ; les quatre tranches sont faites : 0 (D-197), A (D-199), C (D-201), B (D-203, migration appliquée en ligne le 29 novembre) et D (D-204). En ligne par la Pull Request n° 28 (29 novembre).**

## Audit (joué au navigateur, données fictives, 1440 et 390 px)

| Scène | Aujourd’hui | Accroc |
| --- | --- | --- |
| Salle : séance « Jambes », 3 exercices à moi et 2 machines | environ 18 gestes | deux portes (« Exercice » puis liste native ; « Machines » puis panneau) ; 4 gestes par exercice à moi |
| Choisir un exercice | liste native du navigateur | champ de 169 px, pas de groupe ni de vidéo visibles, sensible aux accents, 3 lignes sur iPhone |
| Exercice absent (« marche du fermier ») | quitter la séance, Bibliothèque › Exercices › Nouvel exercice, revenir, réécrire : une dizaine de gestes | **corrigé (D-197)** : deux touchers, sans quitter |
| Trail : reprendre « Côtes 8 × 1 min » depuis la semaine de l’élève | impossible depuis l’éditeur ; détour par Bibliothèque, « Utiliser pour un élève », élève, date, « Continuer » : 6 gestes | l’éditeur ne propose que des « modèles rapides » fixes, pas les séances du coach |
| Retrouver ce qu’on utilise toujours | rien | ni récents ni favoris, ni pour les exercices ni pour les séances |
| Bibliothèque › Exercices | liste alphabétique, puis les 68 machines dessous | deux listes, deux recherches ; filtre par menu ; recherche sensible aux accents (**corrigé, D-197**) |
| Bibliothèque › Séances types | cartes, filtres repliés | sport et catégorie cachés derrière « Filtrer » ; « Modèle rapide… » et « Mon bloc… » sont deux menus natifs de plus dans l’éditeur |

## Plan proposé

- **A · Un seul sélecteur d’exercices dans l’éditeur** (sans migration) · **fait, D-199**. « Exercice » ouvre un panneau : recherche instantanée dans mes exercices et les machines à la fois ; « Récents » en tête ; pastilles par groupe (Jambes, Poussée, Tirage, Gainage, Cardio, Machines) ; on touche les exercices dans l’ordre puis « Ajouter 5 exercices » ; « Créer … » quand rien ne correspond ; aperçu (vidéo, consignes) sans fermer. Le nom dans la carte rouvre le panneau pour remplacer. Séance de 5 exercices : 18 gestes → 7.
- **B · Favoris** (migration additive : une colonne sur les exercices et les séances types) · **fait, D-203**. Étoile partout ; favoris en tête du sélecteur et de la bibliothèque.
- **C · Partir d’une séance type sans quitter la semaine** (sans migration) · **fait, D-201**. Dans une séance vide : « Partir d’une de mes séances » (recherche, sport de l’élève d’abord, récentes) ; un toucher la remplit. 6 gestes et un détour → 2 gestes. « Modèle rapide » et « Mon bloc » réunis dans un seul panneau « Ajouter un bloc ».
- **D · Bibliothèque rangée** (sans migration) · **fait, D-204** (les machines restent un catalogue à la suite, voir la décision). Exercices et machines dans une seule liste, pastilles de groupes, favoris en tête, vidéo visible d’un coup d’œil ; séances types avec sports et catégories en pastilles visibles.

Ordre conseillé : A, C, B, D. Chaque tranche : tests, parcours, deux rôles à 1440 et 390 px, une décision, un commit sur la branche `bibliotheque`.

## Refonte 2 : complète pour tous les sports (D-281, demandée le 7 décembre 2026)

Demande du fondateur : « plus intuitive et complète ; elle l’est pour la course à pied mais pas pour le reste. En musculation, quand on donne un exercice, il faut tout pour que l’élève sache le faire. »

Constat (7 décembre) : course à pied, 324 séances Foulée et 7 modèles rapides ; vélo 2 modèles, natation 1, trail 2, triathlon 1. Musculation : 68 exercices sur machine avec une vraie fiche, 84 autres avec un seul paragraphe, aucune base aux charges libres.

- **Tranche 1 · Musculation, fiche complète** · **faite, D-281**. Le mouvement étape par étape, la position, où sentir l’effort, les erreurs fréquentes et leur correction, plus facile et plus difficile, un repère de dosage pour le coach. 28 exercices aux charges libres et de prévention ajoutés.
- **Tranche 2 · Séances toutes prêtes vélo, natation, trail, triathlon et duathlon** · **faite** ([décision](decisions/2026-12-07-seances-coachos-endurance.md)). 48 séances par sport, objectif et niveau, comme les séances CoachOS de musculation (D-214) : dans le code, en lecture seule, copiables dans ses séances types.
- **Tranche 3 · Éducatifs techniques par sport** · **faite** ([décision](decisions/2026-12-07-educatifs-techniques.md)). 30 éducatifs (gammes de course, trail, nage, vélo, transitions) avec la même fiche que la musculation, retrouvés sous la séance quand la note les nomme.
- **Ensuite, sur demande** : dessins des 28 nouveaux exercices (après relecture des 34 premiers, point C5) ; fiche structurée pour les exercices créés par le coach (migration additive).
