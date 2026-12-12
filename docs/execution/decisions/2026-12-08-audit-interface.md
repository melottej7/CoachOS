# Audit d’interface des concurrents : trois retouches · 2026-12-08

- **Problème ou demande.** Le fondateur a demandé de regarder vraiment les applis concurrentes et de finir les améliorations d’interface du rapport du 8 décembre.
- **Audit.** Fiches App Store et Google Play regardées le 8 décembre (TrainingPeaks, Final Surge, Nolio, TrueCoach élève et coach, Everfit élève et coach, Trainerize, Intervals.icu), comparées à CoachOS à 390 px. Rapport à part, avec captures et sources ; aucune appli manipulée avec un compte.
- **Décision 1, calendrier du coach.** « Refaire la semaine passée » et « Copier sur la suivante » juste sous les flèches de semaine, avant la grille : un brouillon par séance non annulée, aux mêmes jours, rien de publié (route `POST …/athletes/{aid}/week-copy`). Chaque bouton n’apparaît que s’il a des séances à copier.
- **Décision 2, Aujourd’hui de l’élève.** La séance du jour tient dans une seule carte (durée, consignes, détail, retour) ; un seul bouton plein, « Voir la séance » ou « Suivre la séance », collé en bas du téléphone au-dessus des onglets (comme Everfit, Trainerize, Nolio). Sur ordinateur, il reprend sa place sous la carte.
- **Décision 3, après le retour.** Sous « Retour envoyé », une ligne à l’élève seul : « 2 séances faites sur 3 cette semaine », « Semaine complète · 3 semaines complètes d’affilée ». Mêmes règles que D-043 ; une semaine sans séance ne casse pas la série ; jamais de classement entre élèves.
- **Vérifié.** Tests (série, copie, droits, contrat), typecheck, parcours `actions-semaine` et `aa-fluidite` à 1440 et 390 px. **Non vérifié** : en ligne sur un vrai iPhone.
- **Suite.** Pastille « Vue par l’élève » sur la séance : demande une migration, PR à part.

## Pour ETAT.md après la fusion

- Fait et en ligne : audit d’interface des concurrents ; « Refaire la semaine passée » et « Copier sur la suivante » en haut du calendrier, Aujourd’hui en une carte avec son bouton collé en bas, ligne de régularité après le retour (décision 2026-12-08-audit-interface).
- En cours et à suivre : pastille « Vue par l’élève » (migration).
- Pour le fondateur (E) : essayer sur ton iPhone Aujourd’hui côté élève, et Calendrier › « Copier sur la suivante » côté coach.
