# Migrations : toujours `--remote` · 2026-12-08

- **Problème.** Le 8 décembre vers 12 h 27, la page Aujourd’hui de l’élève renvoyait une erreur serveur (`column "weekly_checkin" does not exist`). Les migrations `20261208100000_weekly_checkins.sql` et `20261208200000_workout_seen.sql` étaient notées « appliquées en ligne » alors que `npx supabase db push` sans option avait visé la base locale (« Target: local stack · default »). Le code qui en dépendait était déjà fusionné.
- **Décision.** Toute instruction de migration donnée au fondateur est `npx supabase db push --remote`. Une migration n’est notée « appliquée en ligne » que si le Terminal a affiché « Target: project CoachOS · production » puis « Finished supabase db push. ». Règle ajoutée à CLAUDE.md.
- **Réparation.** Le fondateur a lancé `npx supabase db push --remote` à 12 h 36 : les deux migrations sont passées, `/api/health` répond `db ok` et il n’y a plus d’erreur dans les journaux Vercel.
- **Vérifié / non vérifié.** Vérifié : journaux Vercel, `/api/health`, sortie du Terminal (capture). Non vérifié : la page Aujourd’hui ouverte par un élève connecté.
- **Réexamen.** Le point B3 (migrations automatiques à la construction) supprimerait ce risque.

## Pour ETAT.md après la fusion

- Fait et en ligne : migrations `weekly_checkins` et `workout_seen` appliquées en ligne le 8 décembre à 12 h 36 (`--remote`) ; panne de la page Aujourd’hui de l’élève de 12 h 27 à 12 h 36 corrigée.
- En cours et à suivre : rien.
- Pour le fondateur : B3 (migrations automatiques) devient prioritaire, il évite ce genre de panne.
