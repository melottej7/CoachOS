# Bilan d’arrivée : « Suivant » sous le pouce · 2026-12-08

- **Constat.** Audit des parcours : Campus Coach et Runna posent une question par écran avec le bouton collé en bas. Notre bilan pose déjà une question par écran, mais à 390 px le titre et la phrase d’accueil revenaient à chaque question et « Suivant » passait sous la barre de navigation quand la liste était longue (sports, jours, matériel).
- **Décision.** `BilanFlow` reçoit `intro` (titre, phrase d’accueil ou de reprise), montré à l’arrivée seulement ; « Suivant » est collé au bas de l’écran, au-dessus de la barre de navigation ; le rappel « tu peux t’arrêter » ne s’affiche qu’à l’arrivée (« Réponses enregistrées » le dit ensuite).
- **Raison.** Moins de texte répété, le geste principal toujours visible. Aucune question ni donnée changée ; le bilan mené par le coach n’a pas d’accueil et garde le même bouton.
- **Vérifié.** Élève au navigateur à 390 et 1440 px (première question, passage à la suivante), typecheck. **Non vérifié.** Bilan côté coach au navigateur ; parcours de bout en bout lus sur les contrôles de la PR.
- **Réexamen.** Si un élève ne retrouve plus le nom de son coach en cours de bilan.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Bilan d’arrivée** : « Suivant » collé en bas de l’écran, accueil montré une seule fois (décision 2026-12-08-bilan-bouton-colle).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
