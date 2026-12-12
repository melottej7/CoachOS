# Séance en barres côté élève · 2026-12-08

- **Constat.** Audit des parcours : Campus Coach dessine la séance en barres, on voit d’un coup d’œil où sont les efforts. Chez nous le déroulé était une bande plate de couleurs.
- **Décision.** `ZoneStrip` et `SessionStrip` reçoivent `profile` : la hauteur de chaque segment suit sa zone (durées gardées dessous). Activé sur « Aujourd’hui » et la page de séance de l’élève ; une séance d’une seule zone garde la bande plate. Les pages du coach et la bibliothèque ne changent pas.
- **Raison.** Même donnée, lecture plus rapide, aucun texte ajouté. Les zones restent nommées dans les lignes du déroulé (jamais la couleur seule).
- **Vérifié.** Rendu à 390 px sur la page `/systeme` (exemple ajouté), typecheck. **Non vérifié.** Sur une vraie séance structurée d’élève : la démonstration n’en contient pas ; parcours de bout en bout lus sur les contrôles de la PR.
- **Réexamen.** Étendre au coach si le fondateur le préfère à la bande.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Séance en barres** côté élève : la hauteur du déroulé suit la zone (décision 2026-12-08-seance-en-barres).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
