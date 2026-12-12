# « Mon calendrier » recentré : une ligne par jour pour l’effectif · 2026-12-08

- **Problème ou demande.** Le fondateur (capture du 8 décembre) : « Mon calendrier » listait toutes les séances de tous les élèves, illisible dès 20 élèves. Première tranche du plan « Repenser le côté coach pour 20 à 100 élèves », validé par lui le 8 décembre.
- **Décision.** Les séances de l’effectif se résument en une ligne par jour (« 38 séances · 31 faites · 4 à regarder », ou « 12 séances prévues »). Seules restent nommées les séances à regarder (sans nouvelle, non faites, faites en partie), cinq au plus ; le reste se déplie (« Voir les 38 séances »). Jusqu’à trois séances dans la journée, toutes restent nommées. Filtre « Tous / groupe » sous la semaine. Rendez-vous, créneaux, courses et échéances ne changent pas.
- **Raison.** Le coach cherche qui a besoin de lui, pas la liste ; gestion par exception.
- **Vérifié.** Typecheck ; tests du résumé (`week-dots`) et de `coachWeekOverview` (état du dernier retour, droits inchangés) ; parcours `calendrier-choix` à 1440 et 390 px. **Non vérifié** : en ligne, et le rendu avec 20 élèves réels (jeu fictif à 3 élèves ; replié vu en forçant le seuil).

## Pour ETAT.md après la fusion

- Fait et en ligne : « Mon calendrier » recentré, une ligne de résumé par jour, séances à regarder nommées, filtre par groupe (décision 2026-12-08-mon-calendrier-resume).
- En cours et à suivre : tranche 2 du plan « côté coach à l’échelle », file unique sur Aujourd’hui.
