# Séance libre de l’élève : saisie en quatre touchers, « Hors programme » chez le coach · 2026-12-10

- **Problème ou demande.** Le fondateur : l’élève doit pouvoir dire très facilement qu’il a fait une séance de lui-même, prévue ou non, pour qu’elle compte dans sa progression et que le coach ajuste le programme. « Ajouter une séance faite » (D-255) existait, mais tout en bas du Programme, sans ressenti, avec tous les champs ouverts.
- **Décision.** Élève : « + » rond toujours visible sur Programme au téléphone, « Ajouter » sur chaque jour de repos passé (jour prérempli) ; formulaire en touchers : sport (ses 3 sports les plus fréquents + « Autre »), Aujourd’hui / Hier / Autre jour, durée (20 min à 1 h 30 ou saisie), ressenti en 5 choix (effort 2 à 10, facultatif) ; distance, nom et mot repliés dans « Ajouter des détails » ; bandeau « Séance ajoutée » au retour. Serveur : `rpe` facultatif ajouté à `POST athlete-sessions` (contrat OpenAPI à jour), aucune migration. Coach : badge « Hors programme » au calendrier et sur le retour, « Séance hors programme, ajoutée par l’élève » dans la conversation, bandeau « Séance non prévue » avec « Ajuster sa semaine », sans carte « Prévu » ni « Face au prévu ». Retour : vitesse en km/h à vélo au lieu d’une allure au km.
- **Vérifié.** Typecheck, lint, tests `athlete-session` (ressenti, drapeau vu du coach seul, droits), `contract` ; parcours `seance-eleve` (2) ; élève vu à 390 et 1440 px, coach à 390 et 1440 px. **Non vérifié :** suite complète (sur GitHub), en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Séance libre de l’élève** : « + » sur Programme et « Ajouter » sur les jours de repos, saisie en quatre touchers avec ressenti ; « Hors programme » chez le coach (calendrier, conversation, retour) (décision 2026-12-10-seance-libre-rapide).
- Pour le fondateur, E : essayer « + » sur Programme avec le compte élève de test, puis le retour côté coach.
