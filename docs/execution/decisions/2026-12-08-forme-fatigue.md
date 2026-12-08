# Forme et fatigue, sans montre · 2026-12-08

- **Problème ou demande.** Deuxième chantier du plan concurrentiel (décision 2026-12-08-semaine-effectif) : TrainingPeaks, Intervals.icu, Nolio et TrainerPlan montrent si la charge monte trop vite ; nous n’affichions que la charge par semaine.
- **Décision.** Un repère « Forme et fatigue » dans les statistiques de l’élève (dossier côté coach, « Ta progression » côté élève) : charge des 7 derniers jours comparée à la moyenne par semaine des 28 derniers ; « forte hausse » dès +50 %, « hausse » dès +30 %, « baisse » sous −20 %, sinon « stable ». Une phrase avec les chiffres et quoi en penser, dite différemment au coach et à l’élève. `loadTrend` dans `packages/domain/src/stats.ts`. Aucune migration.
- **Raison.** Calculé sur la charge déclarée (minutes × effort), donc valable pour un élève sans montre : notre voie manuelle devient un avantage. Muet sans au moins trois séances à effort noté dans les trois semaines d’avant, pour éviter les fausses alertes d’un débutant.
- **Vérifié / non vérifié.** Vérifié : tests du domaine (seuils, données insuffisantes) et du serveur (`load-trend.test.ts` : même repère pour le coach et l’élève, fermé aux autres), typecheck, parcours `forme-fatigue` à 1440 et 390 px pour les deux rôles (définition visible, pas d’alerte sur le jeu fictif), bandeau vu à 390 px avec des chiffres d’essai. Non vérifié : sur les retours réels en ligne.
- **Réexamen.** Les seuils sont ceux de l’usage courant du rapport charge aiguë sur chronique ; à ajuster si les coachs testeurs trouvent trop ou trop peu d’alertes. Suite possible : le même signal sur la page Élèves.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Forme et fatigue** : charge des 7 derniers jours contre la moyenne des 28, dans les statistiques de l’élève, sans montre (décision 2026-12-08-forme-fatigue).
- En cours et à suivre : suite du plan concurrentiel : filtre « À traiter » dans Messages, pastilles dans la semaine de l’élève, questionnaire de forme (migration).
- Pour le fondateur : rien.
