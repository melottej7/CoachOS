# Semaine d’un groupe : bilan par jour et « À regarder » · 2026-12-08

- **Problème ou demande.** Tranche 4 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à l’échelle, on planifie et on suit par groupe ; la semaine du groupe existait mais ne disait pas qui regarder.
- **Décision.** Dans la semaine d’un groupe : une ligne « Le groupe » en pied de tableau (« 3/5 faites · 1 à regarder » par jour), une séance publiée, passée et sans retour marquée « Sans nouvelle », un filtre « Tous / À regarder ». Depuis « Mon calendrier » filtré sur un groupe, un lien ouvre la semaine du groupe.
- **Raison.** Gestion par exception au niveau du groupe, sans ouvrir chaque élève.
- **Vérifié.** Typecheck ; nouveau parcours `semaine-groupe` à 1440 et 390 px (chemin depuis Mon calendrier, filtre, pas de débordement, élève sans accès) ; `calendrier-choix` vert. **Non vérifié** : en ligne ; filtre « À regarder » non vide (pas de séance sans nouvelle dans le jeu fictif cette semaine).

## Pour ETAT.md après la fusion

- Fait et en ligne : semaine d’un groupe avec bilan par jour, séances sans nouvelle marquées et filtre « À regarder » (décision 2026-12-08-semaine-du-groupe).
- En cours et à suivre : tranche 5, brief du matin par l’IA.
