# Semaine du coach : le réalisé sous le prévu · 2026-12-08

- **Constat.** Audit par l’usage : sur ordinateur, Nolio montre le prévu et le réalisé côte à côte. Dans la semaine du coach, CoachOS disait « Faite · à traiter » sans dire ce qui avait été fait : il fallait ouvrir le retour.
- **Décision.** `coachWeek` porte la durée et la distance réalisées (`feedback.doneSeconds`, `doneMeters`, lues dans `workout_results`). La carte de séance affiche « Réalisé : 40 min · 8 km » sous la ligne du prévu, au téléphone comme à l’ordinateur.
- **Raison.** L’écart entre plan et réalité se lit sans quitter la semaine ; mêmes droits qu’avant (lecture du coach sur ses élèves), aucune migration.
- **Vérifié.** Test serveur `loop.test.ts` (droits et valeur) ; au navigateur à 1440 et 390 px, sans débordement ; typecheck. **Non vérifié.** Parcours de bout en bout (contrôles de la PR). Ce n’est pas une seconde grille « réalisé » comme chez Nolio : une ligne par carte.
- **Réexamen.** Colorer l’écart (plus court, plus long) si le fondateur le veut.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Semaine du coach** : le réalisé (durée, distance) sous le prévu sur chaque carte (décision 2026-12-08-prevu-realise).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
