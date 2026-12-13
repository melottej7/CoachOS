# Accueil du coach : la première décision en haut · 2026-12-13

- **Problème.** Audit UX externe (priorités 2 et 3) : au téléphone, « À décider » commençait à 833 px, sous les tuiles, le brief IA, les gestes rapides et les premiers pas ; un seul retour demandait trois écrans.
- **Décision.** Sous « Bonjour », une carte « À décider » : le retour qui le mérite (pas fait, dur ou commenté), cité tel quel (« Faite · Dur · « J’ai ralenti… » »), et « Lire et répondre » ; puis deux suivis au plus et « Voir les autres suivis (n) ». Sans retour, le premier suivi ; sans rien, « Préparer la semaine ». La file complète devient « Tous les suivis ». Au téléphone, « Préparer mon brief » et « Premiers pas » sont repliés en une ligne (les premiers pas restent ouverts tant qu’il n’y a aucun élève). La tuile « Messages » ouvre directement le retour quand c’est le seul.
- **Comment.** `openReviews` renvoie les 160 premiers caractères du commentaire ; `effortWord` redonne le mot choisi par l’élève. Aucune IA, aucune migration.
- **Vérifié.** Typecheck ; parcours accueil-compact, brief-matin, messages-retours, ajustements-regles, aa-fluidite ; vu au navigateur à 390 px (carte et bouton visibles avant la barre basse) et 1440 px. **Non vérifié** : la mise en page en deux tiers à 1440 px proposée par l’audit (pas faite), suite complète (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : Accueil du coach, la première décision en haut avec les mots de l’élève et « Lire et répondre » ; brief et premiers pas repliés au téléphone (audit UX, tranche 2).
- En cours et à suivre : audit UX, tranche 3 (retour de l’élève : « Ajouter un mot au coach », durée estimée).
- Pour le fondateur : rien.
