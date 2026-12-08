# Retour de séance : ouvert depuis la conversation, le réalisé en premier · 2026-12-08

- **Demande.** Jérôme (captures, 8 déc.) : toucher la séance faite dans la conversation ouvrait le prévu ; la page « Retour de … » affichait aussi le prévu en grand avant ce que l’élève a fait.
- **Décision.** Dans la conversation du coach, le titre d’un retour (et « Détail ») mène au retour (`/review/{id}?from=messages`), plus à la séance. Le retour ouvert ainsi ramène à la conversation (« Conversation avec … ») et n’enchaîne pas sur la file. Sur la page du retour, « Fait par … » vient d’abord : état, durée, distance, allure, effort en chiffres, avec le prévu en repère (« prévu 40 min ») ; le prévu complet est replié en une ligne dessous (titre · durée · distance · zone), à déplier. À 1440 px, le réalisé à gauche, le prévu à droite.
- **Vérifié.** Typecheck, tests serveur des messages, parcours `retour-depuis-messages` (390 et 1440 px, sans débordement), `messages-retours`, `journee-reelle`, `messages-a-traiter`. Aucune migration, aucun changement de droits (mêmes lectures).
- **Non vérifié.** Sur le téléphone de Jérôme en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Retour de séance** : ouvert depuis la conversation, le réalisé d’abord, le prévu replié (décision 2026-12-08-retour-depuis-messages).
