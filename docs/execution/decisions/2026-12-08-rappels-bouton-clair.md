# Bouton « Activer les rappels » : chaque échec dit quoi faire

**Constat** : un échec de l’activation (demande fermée sans réponse, service worker pas prêt, abonnement refusé par le téléphone, erreur imprévue) laissait le bouton sans réponse ou affichait « navigateur non pris en charge », trompeur.

**Décision** : `PushSettings` (coach et élève) affiche sous le bouton une phrase d’action pour chaque cas ; « bloquées » seulement si le navigateur répond vraiment « refusé ». Aucun changement serveur.

**Vérifié** : typecheck ; au navigateur à 390 px (coach, clé VAPID de test, permission accordée, abonnement refusé par Chromium sans service push) : la phrase « Ton téléphone a refusé l’abonnement… » s’affiche une fois. **Non vérifié** : un vrai iPhone.

## Pour ETAT.md après la fusion

- Rappels : le bouton d’activation explique chaque échec (demande fermée, appli pas prête, abonnement refusé) au lieu de rester muet (décision 2026-12-08-rappels-bouton-clair).
