# Une notification regroupée prévient quand même le téléphone

**Constat** (le fondateur ne reçoit rien sur son téléphone, 12 décembre) : tant qu’une notification du même type et du même élève reste non lue, les suivantes s’y regroupent (« 3 nouveaux messages ») sans nouvelle alerte push. Un coach qui ne vide pas sa liste Notifications ne reçoit donc plus jamais d’alerte.

**Décision** : chaque événement regroupé repasse la notification en `push_state = 'pending'` si un appareil est abonné (messages directs, retours, bilans, groupes). Le téléphone ne s’encombre pas : l’alerte porte le type en `tag` et remplace la précédente du même type. E-mails inchangés (au plus un par type toutes les 3 heures).

**Vérifié** : typecheck, 1063 tests (nouveau cas dans `push.test.ts`). **Non vérifié** : réception sur un vrai téléphone.

## Pour ETAT.md après la fusion

- Notifications regroupées : chaque nouveau message, retour ou bilan prévient le téléphone, même si la notification précédente n’est pas lue (décision 2026-12-12-notifications-regroupees).
