# Brief du matin par l’IA · 2026-12-08

- **Problème ou demande.** Tranche 5 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à 50 élèves, le coach doit savoir en deux minutes qui va mal, qui décroche, qui progresse et quoi décider.
- **Décision.** Sur l’Accueil, carte « Mon brief du matin » (IA allumée et au moins un élève actif) : bouton « Préparer avec l’IA », une phrase sur l’effectif, six lignes au plus (Urgent, À décider, Pour info), chacune menant au dossier de l’élève. Route `POST /ai-brief`, journalisée dans `ai_suggestions` (module `summary`, sans nom). Brief gardé sur l’appareil pour la journée (localStorage) : **pas de migration**, contrairement au plan qui prévoyait un stockage en base ; préparation de nuit plus tard (tranche 12, budget).
- **Confidentialité.** L’IA ne reçoit que des faits chiffrés de la semaine par référence (E1…) : sport, niveau, séances faites, en partie, non faites, sans nouvelle, à venir, retours à traiter (nombre), régularité et effort moyen sur 4 semaines, objectif proche. Jamais de nom, de texte de retour ou de message, de point de la semaine, ni rien de Strava. Couvert par la notice v8 (faits d’entraînement, référence anonyme) ; références inventées par l’IA retirées.
- **Vérifié.** Typecheck ; tests domaine (4) et serveur (3 : droits élève et autre espace, corps invalide, journal sans nom) ; contrat OpenAPI ; parcours `brief-matin` à 1440 et 390 px (IA simulée, gardé après rechargement, pas de débordement). **Non vérifié** : avec la vraie IA, en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : brief du matin par l’IA sur l’Accueil, à la demande, gardé pour la journée sur l’appareil (décision 2026-12-08-brief-du-matin).
- En cours et à suivre : tranche 6, « Préparer la semaine ».
