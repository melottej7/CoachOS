# Programme et Progression de l’élève sur deux colonnes à l’ordinateur · 2026-12-08

- **Constat.** Suite de 2026-12-08-eleve-deux-colonnes : Aujourd’hui prenait la largeur, mais Programme et Progression restaient à 640 px, et la barre d’onglets changeait de largeur d’une page à l’autre.
- **Décision.** À partir de 1024 px, même gabarit (`.duo`, 1040 px) : Programme = la semaine à gauche, « Jours sans grosse séance » à droite ; Progression = volume et entraînements à gauche, objectif, « Mes zones », score, charges et résultats à droite. Au téléphone, l’ordre de Programme ne change pas ; sur Progression, « Tes entraînements » remonte juste sous le volume.
- **Raison.** Moins de défilement à l’ordinateur (Progression : 1879 à 1559 px de haut, Programme : 1346 à 1084) et des onglets qui ne bougent plus entre les trois pages principales.
- **Vérifié.** Au navigateur à 1440 et 390 px, sans débordement ; typecheck. **Non vérifié.** Parcours de bout en bout (contrôles de la PR). Échanges et la page d’une séance restent à 640 px.
- **Réexamen.** La page d’une séance sur deux colonnes (déroulé à gauche, retour à droite) si le fondateur le veut.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Programme et Progression de l’élève** sur deux colonnes à l’ordinateur (décision 2026-12-08-eleve-pages-larges).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
