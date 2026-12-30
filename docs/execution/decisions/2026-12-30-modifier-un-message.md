# Modifier un message déjà envoyé · 2026-12-30

- **Demande.** Le fondateur, 29 décembre : impossible de corriger un message envoyé.
- **Décision.** L’auteur, et lui seul, corrige un message écrit, au fil privé comme au groupe : crayon au survol, « Modifier » dans le menu d’un appui long. Le texte prend la place du champ, un message commencé attend. « Modifié » s’affiche dans la bulle pour les deux personnes. Pas de limite de temps, pas de nouvelle notification, l’ancien texte n’est pas gardé. Ni vocal, ni annonce de rendez-vous.
- **Technique.** Colonne `edited_at` sur `messages` et `team_messages` (migration `20261230200000_message_edits.sql`, additive) ; `PATCH …/messages/{mid}` (`editMessage`, `editTeamMessage`), contrat à jour.
- **Vérifié.** 1 104 tests (droits : auteur, autre membre, non-membre, autre fil), typecheck, construction, parcours `modifier-message` et `messagerie`, deux rôles vus à 390 et 1440 px.
- **Migration en ligne** : appliquée le 30 décembre 2026 (« Target: project CoachOS · production », « Finished supabase db push. »).
- **Non vérifié.** Un vrai téléphone.
- **Réexamen.** Limiter dans le temps si une correction tardive crée un malentendu ; ajouter « Supprimer » si le besoin revient.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Modifier un message envoyé**, coach et élève, avec « Modifié » dans la bulle ; migration `20261230200000_message_edits.sql` (décision 2026-12-30-modifier-un-message).
- En cours et à suivre : retirer « modifier un message déjà envoyé » des retours du 29 décembre.
- Pour le fondateur : rien.
