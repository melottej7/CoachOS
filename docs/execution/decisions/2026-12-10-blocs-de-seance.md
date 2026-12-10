# Blocs d’une séance, tirés des tours, sans IA · 2026-12-10

- **Problème ou demande.** Le fondateur : « J’ai fait 3 blocs de vitesse, va-t-elle le voir ? » Seul le résumé (durée, distance) d’une activité était gardé ; rien de Strava ne peut partir à l’IA.
- **Décision.** Les tours (« laps ») de l’activité sont gardés avec elle : lus dans le fichier FIT ou TCX de la montre, ou chez Strava quand l’élève choisit l’activité (`GET strava/activities/{id}/laps`, lu en direct, par l’élève seul). L’appli en tire les blocs rapides par un calcul simple (`lapBlocks` : au moins 3 tours mesurés, écart de 12 % au moins, rapide au-dessus du milieu entre le plus lent et le plus rapide). Retour côté coach : « Blocs » avec « 3 blocs rapides · 3:51 /km en moyenne », puis les tours repliés ; vitesse en km/h à vélo. Rien vers l’IA. Migration additive `20261210100000_activity_laps.sql` (colonne `laps` de `workout_activities`).
- **Vérifié.** Typecheck, lint, 1 030 tests (dont `laps`, `activity-file`, `strava` : contrat, droits, tours gardés) ; parcours `strava` (2) ; coach vu à 390 et 1440 px. **Non vérifié :** vrai compte Strava (tours réels), fichier d’une vraie montre ; découpage sans tours (montre en tours automatiques au kilomètre : à faire d’après la vitesse seconde par seconde, sur demande).

## Pour ETAT.md après la fusion

- Fait et en ligne : **Blocs d’une séance** : tours de la montre ou de Strava gardés avec l’activité, blocs rapides et leur allure sur le retour du coach, sans IA ; migration `20261210100000_activity_laps.sql` appliquée en ligne par le fondateur (décision 2026-12-10-blocs-de-seance).
- Suites possibles : blocs d’après la vitesse seconde par seconde quand la montre coupe au kilomètre ; blocs visibles aussi par l’élève.
