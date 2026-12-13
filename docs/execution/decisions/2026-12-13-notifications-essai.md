# Notifications : visibles, testées dès l’activation, raison exacte d’un échec

**Constat** (13 décembre, le fondateur n’a toujours rien sur son téléphone) : le réglage était replié dans « Réglages · alertes… » ; aucun moyen de savoir si l’envoi part ni pourquoi il échoue ; l’abonnement est par espace, et un téléphone déjà abonné ailleurs affichait « activées » sans que le serveur le connaisse ici.

**Décision** : « Sur cet appareil » toujours visible en haut de Notifications (coach et élève), seuls les e-mails repliés. « Activer » envoie aussitôt une notification d’essai ; bouton « Tester » ensuite. Nouvelle commande `testPushSubscription` (`POST …/push-subscriptions/test`) : envoie à cet appareil seulement et rend la réponse du service push (code, raison Apple ou Google), affichée en clair. À chaque visite, l’abonnement du téléphone est redonné au serveur (sans effet s’il le connaît).

**Vérifié** : typecheck, 1077 tests (essai, refus 403 BadJwtToken, appareil d’un autre refusé), contrat OpenAPI, parcours `notifications-trouvables` à 390 et 1440 px, capture à 390 px de l’état activé avec un abonnement simulé. **Non vérifié** : vrai téléphone.

## Pour ETAT.md après la fusion

- Notifications : réglage du téléphone toujours visible, notification d’essai à l’activation et bouton « Tester » qui affiche la raison d’un refus (décision 2026-12-13-notifications-essai).
