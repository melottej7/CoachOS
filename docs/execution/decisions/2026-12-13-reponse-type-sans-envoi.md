# Réponse du coach : une réponse type n’envoie plus rien · 2026-12-13

- **Problème.** Audit UX externe (priorité 6) : toucher une réponse rapide envoyait aussitôt le message et clôturait le retour ; un « Bravo ! » pouvait partir à la place d’une vraie réponse à une question.
- **Décision.** Une réponse type remplit le champ, modifiable, et le panneau se referme ; rien ne part avant « Envoyer et traiter » (libellé du bouton quand la réponse clôt un retour ; « Envoyer » ailleurs). « Marquer comme traité » passe en bouton secondaire. L’IA remplissait déjà un brouillon à relire.
- **Vérifié.** Typecheck ; parcours repondre-traiter (le champ reçoit la réponse type, puis « Envoyer et traiter »), messages-retours, journee-reelle, ia-reponse ; vu au navigateur à 390 et 1440 px. **Non vérifié** : suite complète (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : réponses types qui remplissent le champ, « Envoyer et traiter » (audit UX, tranche 4).
- En cours et à suivre : audit UX, durée estimée et sortie libre à part, puis Aujourd’hui de l’élève.
- Pour le fondateur : rien.
