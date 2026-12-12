# Préparer la semaine pour tout l’effectif · 2026-12-08

- **Problème ou demande.** Tranche 6 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à 50 élèves, préparer la semaine suivante élève par élève prend 3 à 4 h ; « À préparer » ne listait que les élèves sans séance sur 7 jours.
- **Décision.** « À préparer » devient « Préparer la semaine » (même adresse `/to-plan`, onglet « Préparer », palette « Préparer la semaine »). Semaine visée : la suivante par défaut, ou cette semaine, ou dans 2 semaines ; filtre par groupe. Chaque élève dans un seul état : **À regarder d’abord** (sa semaine en cours a une séance sans nouvelle, non faite ou en partie : on l’ouvre seul), **À préparer** (rien de prévu), **Prête à publier** (brouillons), **Déjà publiée** (repliée). Deux gestes en lot, explicites : « Reprendre la semaine d’avant pour N élèves » (brouillons, semaines vides seulement) et « Publier les N semaines », collé en bas (tout ou rien, refus si une séance a changé ; chaque élève prévenu une fois). Routes `POST /week-prep/copy` et `/week-prep/publish`.
- **Écart au plan.** Pas de migration ni de calcul de nuit : les brouillons sont les révisions de travail existantes. L’IA qui ajuste ces brouillons selon retours, charge et forme arrive avec les tranches 7 (journal annulable) et 8 (ajustements et règles) ; le calcul de nuit avec la tranche 12 (budget).
- **Vérifié.** Typecheck ; tests domaine (3) et serveur (2 : reprise, idempotence, semaine non vide ignorée, conflit de révision, publication ; droits élève, autre espace, élève d’un autre espace, lot invalide) ; contrat OpenAPI ; parcours `preparer-semaine` à 1440 (reprendre puis publier) et 390 px, élève refusé (404). **Non vérifié** : en ligne ; section « À regarder » non vide (aucune séance en retard dans le jeu fictif).

## Pour ETAT.md après la fusion

- Fait et en ligne : « Préparer la semaine » pour tout l’effectif, reprise de la semaine d’avant et publication en lot (décision 2026-12-08-preparer-la-semaine).
- En cours et à suivre : tranche 7, journal des changements de l’IA, annulables 7 jours.
