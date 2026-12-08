# Les pastilles dans la semaine de l’élève et dans son dossier · 2026-12-08

- **Problème ou demande.** Étape 4 du plan concurrentiel (décision 2026-12-08-semaine-effectif) : le code des sept pastilles n’existait que sur la page Élèves. TrainingPeaks colore chaque séance passée ; l’élève et le coach doivent lire la même chose partout.
- **Décision.** La même ligne de sept pastilles, avec son compte écrit, en tête de « Programme › Semaine » côté élève et de « Semaine de … » dans le dossier côté coach, pour la semaine affichée (pas seulement la semaine en cours). À l’élève, « sans nouvelle » se dit « retour à envoyer ». Règles inchangées (`packages/domain/src/week-dots.ts`, options `monday` et `viewer`) ; composant déplacé dans `apps/web/views/week-dots.tsx`. Aucune donnée nouvelle, aucune route, aucune migration.
- **Raison.** Un seul code à apprendre ; l’élève voit d’un coup d’œil le retour qu’il doit encore envoyer.
- **Vérifié / non vérifié.** Vérifié : tests du domaine (autre semaine, mots de l’élève), typecheck, parcours `pastilles-semaine-eleve` et `semaine-effectif` à 1440 et 390 px pour les deux rôles. Droits inchangés (mêmes lectures qu’avant). Non vérifié : avec les élèves réels en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Semaine de l’effectif** : les mêmes pastilles dans la semaine de l’élève et dans son dossier (décision 2026-12-08-pastilles-semaine-eleve).
- En cours et à suivre : suite du plan concurrentiel : questionnaire de forme (migration), puis montres dès l’accord de Garmin.
- Pour le fondateur : rien.
