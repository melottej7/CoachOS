# Google Agenda : heures occupées de toute la semaine en cours · 2026-12-13

- **Problème ou demande.** Depuis la fusion (décision 2026-12-12-google-agenda), le parcours `google-agenda` échouait sur `main` le dimanche : les plages « occupé » n’étaient lues qu’à partir d’aujourd’hui, donc la semaine affichée n’en montrait plus aucune passée.
- **Décision.** Lire les plages occupées depuis le lundi de la semaine en cours (jusqu’à 4 semaines après aujourd’hui) : la semaine affichée reste complète, côté coach comme pour l’élève. Sans migration.
- **Vérifié / non vérifié.** Test ajouté (fenêtre demandée à Google depuis le lundi) ; tests Google et typecheck ; parcours `google-agenda` vert un dimanche. **Non vérifié :** un vrai compte Google.

## Pour ETAT.md après la fusion

- Rien.
