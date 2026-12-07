# Séances CoachOS d’endurance (bibliothèque, tranche 2) · 2026-12-07

- **Demande du fondateur** (7 décembre) : une bibliothèque aussi complète pour les autres sports que pour la course à pied. Tranche 2 du plan de [BIBLIOTHEQUE.md](../BIBLIOTHEQUE.md).
- **48 séances toutes prêtes** dans le code (`coachos-endurance.ts`), en lecture seule comme celles de musculation (D-214) : vélo 14, natation 13, trail 11, triathlon 7, duathlon 3 ; les trois niveaux dans chaque sport ; 20 objectifs (endurance, tempo et sweet spot, seuil, PMA, force et vélocité, technique, vitesse, eau libre, côtes, descente, enchaînements, transitions, simulation, tests FTP et CSS alignés sur « Mes zones »). Chaque séance a ses consignes pour l’élève.
- **Écriture** : vélo et natation en zones (jamais en % de FTP ni en allure écrite) pour que chaque élève lise ses watts ou son allure d’après son repère ; trail à l’effort sur 10 en côte et en descente (une allure VMA n’y veut rien dire). Repères courants (Coggan, CSS, Seiler) non relus en source primaire : **à valider par le fondateur**.
- **Interface** : Bibliothèque › Séances CoachOS et panneau « Partir d’une séance type » rangés par sport puis objectif ; le sport de la séance en cours est choisi d’office ; seuls les sports des modules allumés sont proposés. Copie : sport et catégorie gardés.
- Sans migration.
- **Vérifié** : 913 tests, typecheck, lint, construction ; parcours `seances-endurance` (nouveau) et `seances-coachos` ; coach à 1440 et 390 px, élève à 390 et 1440 px ; copie refusée à l’élève et à un autre espace. **Non vérifié** : l’écran en ligne.
- **Constaté, non corrigé** : une cible écrite en % de FTP ne s’affiche pas sur l’écran de séance (modèle rapide « Vélo 3 × 10 min seuil »).

## Pour ETAT.md après la fusion

- Fait et en ligne : « Bibliothèque » : séances CoachOS d’endurance, vélo, natation, trail, triathlon et duathlon (décision 2026-12-07-seances-coachos-endurance).
- En cours et à suivre : bibliothèque, tranche 3 (éducatifs techniques).
- Pour le fondateur : relire les repères d’entraînement des séances CoachOS d’endurance (zones, durées).
