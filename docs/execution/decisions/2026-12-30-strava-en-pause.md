# Strava en pause : le dire clairement, garder le lien des élèves

- **Retour du fondateur** (30 décembre 2026) : « on n’arrivait plus à synchroniser de Strava ».
- **Cause probable** : depuis juin 2026, Strava exige un abonnement actif du propriétaire de l’application ; sans lui, il répond `403 Application/Status/Inactive` à tout le monde. Le fondateur dit que le sien s’est arrêté. Le code de lecture n’a pas changé depuis le 12 décembre.
- **Défauts corrigés** : ce refus s’affichait « Strava ne répond pas » ; un refus 400 ou 401 visant l’application effaçait le lien de l’élève. Maintenant : message « Strava a mis en pause l’accès de CoachOS », lien gardé, même chose pour la limite d’élèves reliés ; motif journalisé (`STRAVA_REFUSED`), sans donnée d’élève ni jeton.
- **À savoir** : une application neuve n’accepte qu’un compte relié ; passage à 10 depuis strava.com/settings/api, au-delà sur dossier (B10). Avant juin 2027 : nouvelle adresse de l’API et `oauth/revoke` à la place de `oauth/deauthorize`.
- **Vérifié** : 1 146 tests (dont refus de l’application, limite, lien gardé, aucun jeton au journal), typecheck, construction, parcours `strava` (élève à 390 px, coach à 1440 px). **Non vérifié** : la réponse exacte de Strava pour CoachOS en ligne (journal Vercel), la limite réglée sur l’application du fondateur.

## Pour ETAT.md après la fusion

- Ajouter à « Pour le fondateur » : **Strava** · réabonner le compte propriétaire de l’application, puis ouvrir strava.com/settings/api : application active, accès porté à 10 élèves.
- Strava refuse CoachOS (pause ou limite) : message clair à l’élève, lien gardé (décision 2026-12-30-strava-en-pause).
