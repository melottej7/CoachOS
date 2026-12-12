# Plusieurs conversations sans conflit : une décision par fichier, ETAT.md après fusion, fusion automatique · 2026-12-07

- **Demande du fondateur** (7 décembre) : « il y a toujours des conflits parce que je fais plusieurs choses en même temps ». Les conflits ne venaient pas du code : chaque PR écrivait à la fin de DECISIONS.md, prenait le numéro suivant (les PR 99 et 100 ont toutes deux pris D-282) et réécrivait ETAT.md.
- **Décision 1.** Une décision par fichier dans `docs/execution/decisions/`, nommé `AAAA-MM-JJ-sujet.md`, sans numéro. DECISIONS.md devient l’archive de D-001 à D-282.
- **Décision 2.** Une PR de tranche ne touche plus à ETAT.md. Son fichier de décision dit ce qu’il faudra y reporter. Après « c’est fusionné », la conversation repart de `main` à jour et ouvre une petite PR qui ne modifie qu’ETAT.md, avec fusion automatique.
- **Décision 3.** Fusion automatique : la conversation l’active quand la tranche est faite (vérifications au navigateur comprises) ; la PR se fusionne seule dès que les contrôles exigés sont verts. Jamais pour une PR qui attend une migration à appliquer en ligne, ni pour une PR encore en brouillon.
- **Contrôle exigé sur `main`** : « Tests, types et construction ». « Parcours de bout en bout » n’est pas exigé tant qu’il échoue sur `main` (11 échecs sur les 30 derniers passages) ; l’exiger aussi dès qu’il est rétabli.
- **Non fait par Claude** : les réglages du dépôt (« Allow auto-merge », règle sur `main`) sont refusés aux conversations ; le fondateur les active lui-même.
- Documentation seulement : ni code, ni contrat, ni migration.

## Pour ETAT.md après la fusion

- Fait et en ligne : « Conversations en parallèle : une décision par fichier dans decisions/, ETAT.md mis à jour après fusion, fusion automatique (2026-12-07-conflits-entre-conversations) ».
- En cours et à suivre : rétablir « Parcours de bout en bout » sur `main`, puis l’ajouter aux contrôles exigés.
- Pour le fondateur (B, réglages) : activer « Allow auto-merge » et la règle « Tests, types et construction » sur `main`, si ce n’est pas fait.
- En tête d’ETAT.md, remplacer « décisions jusqu’à D-281 » par « décisions : DECISIONS.md jusqu’à D-282, puis le dossier decisions/ ».
