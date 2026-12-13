# Retour de l’élève : « Ajouter un mot au coach » · 2026-12-13

- **Problème.** Audit UX externe (priorité 5) : après « Faite · Dur », écrire une phrase à son coach demandait « Compléter », puis tout le formulaire (montre, Strava, effort, état, sept difficultés) avant le champ.
- **Décision.** Le retour envoyé s’affiche « Retour envoyé · Faite · Dur » avec « Ajouter un mot au coach » : le champ s’ouvre sur place, « Envoyer mon mot ». Le mot s’ajoute au commentaire du même retour (une ligne vide entre deux mots), le ressenti ne bouge pas, un retour déjà traité est rouvert (un seul dossier) et le coach est prévenu. Le reste passe sous « Modifier les détails ».
- **Comment.** Nouvelle opération `addFeedbackComment` (POST …/feedback/comment, rôle élève, 1000 caractères en tout), décrite dans le contrat OpenAPI. Aucune migration.
- **Vérifié.** Test de contrat (réponse, mot ajouté, rouvert, un seul dossier, refus pour le coach, un autre élève, un mot vide ou trop long), typecheck ; parcours journee-reelle, aa-fluidite, actions-semaine, kilos-reels ; vu au navigateur, élève à 390 px et Accueil du coach à 1440 px (le mot cité). **Non vérifié** : suite complète (sur GitHub). **Reste** (audit, priorité 4) : durée « estimée d’après le programme » et sortie libre comptée à part.

## Pour ETAT.md après la fusion

- Fait et en ligne : « Ajouter un mot au coach » sous le retour envoyé, sans repasser par le formulaire (audit UX, tranche 3).
- En cours et à suivre : audit UX, durée estimée et sortie libre à part, puis réponse du coach sans envoi au toucher.
- Pour le fondateur : rien.
