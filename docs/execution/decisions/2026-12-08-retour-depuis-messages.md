# Retour de séance : ouvert depuis la conversation, le réalisé en premier · 2026-12-08

- **Demande.** Jérôme (captures, 8 déc.) : toucher la séance faite dans la conversation ouvrait le prévu ; la page « Retour de … » affichait aussi le prévu en grand avant ce que l’élève a fait.
- **Décision.** Dans la conversation du coach, le titre d’un retour (et « Détail ») mène au retour (`/review/{id}?from=messages`), plus à la séance. Le retour ouvert ainsi ramène à la conversation (« Conversation avec … ») et n’enchaîne pas sur la file. Sur la page du retour, « Fait par … » vient d’abord : état, durée, distance, allure, effort en chiffres, avec le prévu en repère (« prévu 40 min ») ; le prévu complet est replié en une ligne dessous (titre · durée · distance · zone), à déplier. À 1440 px, le réalisé à gauche, le prévu à droite.
- **Face au prévu** (Jérôme : « le prévu en indicatif, un outil pour comparer, vitesse suivie »). Sous les chiffres du réalisé : durée, distance et allure moyenne avec le prévu et l’écart (signalé au-delà de 10 %) ; quand un effort domine la séance (≥ 60 % du temps), l’allure moyenne face à la cible de la zone (« dans la cible », « 12 s/km trop vite »). Calcul pur `compareToPlan` (domaine, testé). Pas de comparaison si l’élève a changé de sport.
- **Limite.** Échelle de la séance entière : l’allure intervalle par intervalle demande d’enregistrer les tours des montres et de Strava (migration), prochaine étape si utile.
- **Vérifié.** Typecheck, tests du domaine (`plan-compare`) et serveur des messages, parcours `retour-depuis-messages` (390 et 1440 px, sans débordement), `messages-retours`, `journee-reelle`, `messages-a-traiter`. Aucune migration, aucun changement de droits (mêmes lectures).
- **Non vérifié.** Sur le téléphone de Jérôme en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Retour de séance** : ouvert depuis la conversation, le réalisé d’abord avec « Face au prévu » (écarts, allure face à la cible), le prévu replié (décision 2026-12-08-retour-depuis-messages).
- En cours et à suivre : allure intervalle par intervalle (tours des montres et de Strava, migration) si Jérôme le juge utile.
