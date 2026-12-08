# La semaine de l’effectif en pastilles · 2026-12-08

- **Problème ou demande.** Analyse des 10 concurrents directs demandée par le fondateur (Nolio, TrainingPeaks, Final Surge, Intervals.icu, TrainerPlan, Good Coach App, Hexfit, TrueCoach, Trainerize, Everfit). Premier retard à effort court : aucune vue de tout l’effectif sur la semaine (TrainingPeaks, Good Coach App et Nolio l’ont).
- **Décision.** Sur la page Élèves, chaque élève actif a sept pastilles du lundi au dimanche (faite, en partie, non faite, sans nouvelle, à venir) et le compte écrit à côté ; visible aussi sur téléphone. Règles dans `packages/domain/src/week-dots.ts`, mêmes séances que la régularité (publiées, non annulées). Aucune migration.
- **Raison.** Le coach voit en trois secondes qui décroche sans ouvrir de dossier ; chaque état a une forme et un texte, jamais la couleur seule.
- **Vérifié / non vérifié.** Vérifié : tests du domaine et du serveur (cohérence avec l’historique, brouillons ignorés, autre espace fermé), typecheck, parcours `semaine-effectif` à 1440 et 390 px, élève refusé (404). Non vérifié : avec les élèves réels en ligne.
- **Réexamen.** Plan issu de l’analyse, dans l’ordre : forme et fatigue (charge 7 jours contre 28) ; filtre « À traiter » dans Messages ; même code de pastilles dans la semaine de l’élève ; questionnaire de forme (migration) ; montres dès l’accord de Garmin.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Semaine de l’effectif** : sept pastilles par élève sur la page Élèves (décision 2026-12-08-semaine-effectif).
- En cours et à suivre : suite du plan concurrentiel : forme et fatigue, filtre « À traiter » dans Messages, pastilles dans la semaine de l’élève.
- Pour le fondateur : demander l’accès au programme développeur Garmin (rejoint le point B10) ; lire le rapport « CoachOS face à ses 10 concurrents directs » et trancher « gratuit jusqu’à 3 élèves » contre « essai de 30 jours ».
