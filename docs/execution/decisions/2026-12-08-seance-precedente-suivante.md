# Séance précédente, séance suivante · 2026-12-08

- **Constat.** Audit par l’usage (Nolio) : depuis une séance, deux flèches mènent à la précédente et à la suivante. Chez CoachOS, il fallait revenir au Programme (élève) ou au calendrier (coach) entre deux séances.
- **Décision.** En haut de la page d’une séance, à droite du retour : « Précédente » et « Suivante », pour l’élève comme pour le coach. Les voisines sont cherchées sur trois semaines de part et d’autre, avec les lectures existantes (`athleteSchedule`, `coachWeek`).
- **Raison.** Relire une semaine ou préparer la suivante sans aller-retour ; aucune requête ni droit nouveaux : l’élève ne passe que par ses séances publiées, le coach voit aussi ses brouillons.
- **Vérifié.** Au navigateur, les deux rôles à 390 et 1440 px : libellés, passage à la séance voisine, brouillon ignoré côté élève, pas de débordement ; typecheck. **Non vérifié.** Parcours de bout en bout (contrôles de la PR).
- **Réexamen.** Glisser au doigt d’une séance à l’autre si le fondateur le demande.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Séance précédente et suivante** depuis une séance, élève et coach (décision 2026-12-08-seance-precedente-suivante).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
