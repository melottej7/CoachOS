# Accueil : une seule file « À décider » et l’effectif en une ligne · 2026-12-08

- **Problème ou demande.** Tranche 2 du plan « côté coach pour 20 à 100 élèves » (validé par le fondateur le 8 décembre) : ce qui demande le coach était réparti entre deux cartes de l’Accueil (Relances, À faire) sans vue d’ensemble de l’effectif.
- **Décision.** La carte « À faire » devient « À décider » et contient la file entière : relances d’abord (masquées s’il n’y a personne), puis retours, messages, élèves sans séance, point en baisse et tâches, rangés comme avant par échéance. Sous le brief, une ligne « Cette semaine : 41 élèves sans souci · 6 à regarder » ; « à regarder » ouvre Élèves filtrés sur « Semaine à regarder » (séance sans nouvelle, non faite ou faite en partie). Les pages Retours, Messages et À préparer restent accessibles.
- **Raison.** Un seul endroit à lire le matin ; gestion par exception.
- **Vérifié.** Typecheck ; test `weekNeedsLook` ; parcours `accueil-compact` (1440, 390 px), `coach-inconnu`, `aa-fluidite`, `appel-fait`. **Non vérifié** : en ligne ; filtre « Semaine à regarder » vu seulement par le code (pas de cas dans le jeu fictif).

## Pour ETAT.md après la fusion

- Fait et en ligne : Accueil avec une seule file « À décider » (relances comprises) et l’effectif de la semaine en une ligne (décision 2026-12-08-accueil-file-unique).
- En cours et à suivre : tranche 3, Effectif en tableau et actions en lot.
