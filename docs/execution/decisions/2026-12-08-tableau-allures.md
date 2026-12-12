# Tableau d’allures dans le dossier élève · 2026-12-08

- **Constat.** Audit par l’usage : Nolio propose un tableau d’allures par VMA (temps de passage par distance et par pourcentage), un outil que les coachs de course utilisent au quotidien. CoachOS calculait les allures séance par séance, sans vue d’ensemble.
- **Décision.** `paceTable` (domaine, testé) : douze pourcentages de 60 à 120 %, allure au kilomètre et temps de passage de 100 m à 1 km. Dans le dossier élève, onglet Progression, « Repères d’entraînement » : une ligne repliée « Tableau d’allures de … · VMA … km/h », dès qu’une VMA est validée.
- **Raison.** Lecture seule, calculée depuis la VMA validée par le coach ; rien n’est enregistré, aucune donnée nouvelle.
- **Vérifié.** Test du domaine (VMA 19 km/h : mêmes valeurs que le tableau de Nolio) ; au navigateur à 1440 et 390 px, sans débordement ; typecheck. **Non vérifié.** Côté élève : le tableau n’y est pas montré ; parcours de bout en bout lus sur les contrôles de la PR.
- **Réexamen.** Le montrer à l’élève, ou ajouter 1500 m et 2000 m, si un coach le demande.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Tableau d’allures** par VMA dans le dossier élève (décision 2026-12-08-tableau-allures).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
