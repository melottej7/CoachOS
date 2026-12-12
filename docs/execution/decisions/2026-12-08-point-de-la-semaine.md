# Point de la semaine, version « sans le corps » · 2026-12-08

- **Problème ou demande.** Étape 5 du plan concurrentiel : Nolio, Everfit et Trainerize ont un questionnaire de forme récurrent (sommeil, fatigue, douleurs, moral). Ces questions sont des données de santé, exclues par D-084.
- **Décision (fondateur, 8 décembre : « Version sans le corps »).** Quatre questions fermées de 1 à 5, 5 toujours le mieux : énergie pour s’entraîner, envie, programme tenable, temps disponible. Ni sommeil, ni douleur, ni humeur, ni texte libre ; D-084 reste en vigueur. Le coach l’active élève par élève (dossier › Progression) ; l’élève le trouve sur « Aujourd’hui » du vendredi au mardi et peut corriger ; le coach lit les six derniers points et reçoit le suivi « Point de la semaine en baisse » (un point de moyenne en moins sur les trois précédents, ou une réponse qui perd deux points), clos par un message à l’élève. Rien n’est envoyé à l’IA.
- **Données.** Migration additive `20261208100000_weekly_checkins.sql` : `athletes.weekly_checkin`, table `athlete_checkins`, règle `checkin_drop`. Deux routes au contrat OpenAPI. Dans l’export, effacé avec le dossier. Politique de confidentialité complétée.
- **Vérifié / non vérifié.** Vérifié : tests du domaine et du serveur (éteint par défaut, droits : élève seul écrit, coach affecté seul règle et lit, autre espace refusé, champs inconnus refusés, export, effacement), matrice des droits, contrat, typecheck, parcours `point-de-la-semaine` à 1440 et 390 px. Non vérifié : en ligne (attend la migration) ; un rappel push n’est pas envoyé.
- **Réexamen.** Sommeil, courbatures, moral : seulement si le fondateur ouvre le jalon santé (consentement par élève, avis juridique). Possible ensuite : activer pour tout un groupe, rappel push le vendredi.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Point de la semaine** : quatre questions sans donnée de santé, activé par le coach, suivi « en baisse » (décision 2026-12-08-point-de-la-semaine).
- En cours et à suivre : plan concurrentiel : montres dès l’accord de Garmin.
- Pour le fondateur : essayer le point de la semaine avec un vrai élève (l’activer dans son dossier › Progression).
