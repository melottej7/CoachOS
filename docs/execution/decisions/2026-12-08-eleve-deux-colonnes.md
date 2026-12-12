# Aujourd’hui de l’élève sur deux colonnes à l’ordinateur · 2026-12-08

- **Constat.** Audit par l’usage, vue ordinateur (demande du fondateur de regarder les deux largeurs) : côté élève, CoachOS tenait dans une colonne de 592 px sur un écran de 1440, tout empilé comme au téléphone.
- **Décision.** À partir de 1024 px, la page Aujourd’hui s’élargit à 1040 px et se range en deux colonnes : la séance du jour (et le retour d’hier) à gauche, le bilan, le point de la semaine, l’installation et la suite de la semaine à droite. En dessous, rien ne change : même ordre, mêmes espacements.
- **Raison.** L’essentiel reste à gauche, la suite se lit sans défiler ; uniquement de la mise en page (`today.module.css`, `.duo`).
- **Vérifié.** Au navigateur à 1440 et 390 px, deux élèves de la démo, sans débordement ; typecheck. **Non vérifié.** Parcours de bout en bout (contrôles de la PR). Limite connue : les autres pages de l’élève restent à 640 px, la barre d’onglets change donc de largeur en quittant Aujourd’hui.
- **Réexamen.** Élargir Programme et Progression de la même façon si le fondateur valide celle-ci.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Aujourd’hui de l’élève** sur deux colonnes à l’ordinateur (décision 2026-12-08-eleve-deux-colonnes).
- En cours et à suivre : élargir Programme et Progression de l’élève à l’ordinateur, si validé.
- Pour le fondateur : rien.
