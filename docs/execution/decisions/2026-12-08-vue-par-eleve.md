# Pastille « Vue par l’élève » · 2026-12-08

- **Problème ou demande.** Quatrième amélioration de l’audit d’interface (décision 2026-12-08-audit-interface) : le coach ne savait pas si l’élève avait ouvert la séance publiée ou modifiée.
- **Décision.** Quand l’élève affiche sa séance (Aujourd’hui ou sa page), l’app retient la version publiée vue (`workouts.athlete_seen_revision`, `athlete_seen_at`, migration additive `20261208200000_workout_seen.sql`, route `POST …/athlete-sessions/{sid}/seen`). Le calendrier du coach montre « Vue par l’élève » sur la carte tant qu’aucun retour n’est arrivé. Une nouvelle publication remet la pastille à zéro.
- **Raison.** Aucune fiche concurrente regardée ne le montre ; le coach évite de relancer pour rien. Rien n’est envoyé si la page est seulement gardée hors ligne ou en arrière-plan.
- **Vérifié.** Tests (droits : seul l’élève, version publiée seulement, jamais en arrière ; contrat), parcours `vue-par-eleve` à 1440 et 390 px. **Non vérifié** : en ligne.
- **Plus tard.** « Sur la montre », quand l’accès Garmin sera accordé.

## Pour ETAT.md après la fusion

- Fait et en ligne : pastille « Vue par l’élève » dans le calendrier du coach ; migration `20261208200000_workout_seen.sql` appliquée en ligne par le fondateur (décision 2026-12-08-vue-par-eleve).
- En cours et à suivre : rien.
- Pour le fondateur (E) : ouvrir une séance avec ton compte élève de test, puis la voir « Vue par l’élève » dans ton calendrier.
