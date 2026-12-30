# Notifications du téléphone : causes corrigées, essai prouvé, invitation en un geste · 2026-12-30

- **Constat.** Le fondateur ne reçoit rien sur son appareil, seulement dans l’application (29 décembre). Le serveur en ligne est réglé (`/api/health` : `push: true`). Défauts trouvés : une alerte du même type remplaçait la précédente sans sonner ; un vocal ne prévenait personne avant l’action suivante ; un abonnement perdu par le téléphone, ou lié à une ancienne clé, n’était jamais refait ; « Tester » disait « envoyée » sans savoir si l’appareil l’avait reçue ; rien n’invitait à activer hors de la page Notifications.
- **Décision.** Chaque alerte sonne (`renotify`), part tout de suite (`urgency: high`, avant les e-mails, tous les appareils à la fois, 8 s au plus) et aussi pour les vocaux. À l’ouverture, `PushKeeper` revérifie l’abonnement et le refait sans rien demander. « Tester » attend l’accusé de réception de l’appareil et distingue reçu, reçu mais affichage bloqué, parti mais pas arrivé, refusé (code), avec le chemin des réglages. Invitation « Reçois les alertes ici » sur l’Accueil et Aujourd’hui, « Plus tard » la range 30 jours.
- **Vie privée.** Un appareil prévient une seule personne, la dernière qui l’a demandé ; se déconnecter coupe les alertes de cet appareil (elles reviennent à sa reconnexion).
- **Réglages.** Clés et contact VAPID remis en forme s’ils sont mal collés (Apple refuse un contact mal écrit). Aucune migration, contrat inchangé.
- **Vérifié.** 1 106 tests, typecheck, construction, 17 parcours dont `notifications-appareil` (activer, essai reçu, abonnement perdu puis refait, affichage bloqué, refus), deux rôles à 390 et 1440 px ; affichage réel de deux alertes de suite dans un Chromium complet.
- **Non vérifié.** La réception sur le vrai appareil du fondateur : à lui de toucher « Activer », puis de dire ce qui s’affiche.
- **Réexamen.** Si « parti mais pas arrivé » apparaît sur iPhone, regarder le journal Vercel `push / send_failed`.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Notifications du téléphone fiabilisées** : chaque alerte sonne, vocaux compris ; abonnement refait seul ; « Tester » dit si l’appareil a reçu ; invitation en un geste à l’accueil (décision 2026-12-30-notifications-fiables).
- Pour le fondateur : B7, ouvrir CoachOS sur son appareil, toucher « Activer » dans « Reçois les alertes ici », et dire la phrase affichée.
