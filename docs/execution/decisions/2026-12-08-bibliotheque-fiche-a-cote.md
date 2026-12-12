# Bibliothèque : la fiche à côté de la liste sur ordinateur · 2026-12-08

- **Constat.** Audit par l’usage (Nolio à l’ordinateur) : la liste reste à gauche, la fiche s’ouvre à droite. Chez CoachOS, l’aperçu d’une séance couvrait la liste : pour comparer deux séances, il fallait fermer puis rouvrir.
- **Décision.** À partir de 1100 px de large, l’aperçu (`TemplatePreview`) s’ouvre en panneau fixe à droite, sans voile ; la liste se resserre à gauche, la carte ouverte est entourée, un clic sur une autre carte change la fiche, Échap ou la croix ferment. En dessous de 1100 px, rien ne change (fenêtre, feuille du bas au téléphone). Vaut pour les séances types et les séances CoachOS.
- **Raison.** Parcourir et comparer sans perdre sa place ; un seul composant, aucune donnée nouvelle.
- **Vérifié.** Au navigateur à 1440 px (ouverture, changement de fiche, Échap, pas de débordement) et à 390 px (feuille inchangée) ; typecheck. Un changement de fiche envoie l’enregistrement en attente. **Non vérifié.** Parcours `bibliotheque-apercu` et suite complète : contrôles de la PR.
- **Réexamen.** Même panneau pour les exercices et les éducatifs si le fondateur le veut.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Bibliothèque** à l’ordinateur : la fiche d’une séance s’ouvre à droite, la liste reste à gauche (décision 2026-12-08-bibliotheque-fiche-a-cote).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
