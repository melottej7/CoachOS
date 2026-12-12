# Rappels et e-mails envoyés avec `after()`

**Constat** : après chaque commande, les rappels push et e-mails partaient « sans attendre » (`void flush…()`) une fois la réponse renvoyée. Sur Vercel, la fonction peut être gelée dès la réponse partie : la notification, déjà marquée « envoyée » en base, ne part jamais. Un élève signalait ne rien recevoir application fermée.

**Décision** : `server/http.ts` confie les envois à `after()` de Next (comme `join-register`, D-218) ; Vercel garde la fonction active jusqu’à leur fin. Hors requête (tests), envoi direct comme avant.

**Vérifié** : typecheck, tests unitaires. **Non vérifié** : réception sur un vrai téléphone.

## Pour ETAT.md après la fusion

- Rappels push et e-mails : envoyés avec `after()` après chaque commande, pour qu’ils partent vraiment sur Vercel (décision 2026-12-08-rappels-apres-reponse).
