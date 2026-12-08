# Bilan du mois et réponses dans la voix du coach · 2026-12-08

- **Problème ou demande.** Tranche 11 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à 50 élèves, écrire un bilan mensuel à chacun prend des heures ; les brouillons de l’IA doivent sonner comme le coach.
- **Décision.** Onglet Progression du dossier : « Bilan du mois » (IA allumée). L’IA rédige 4 à 7 phrases au tutoiement à partir des faits chiffrés du mois (séances prévues, faites, non faites, sans retour, régularité et effort déclaré comparés au mois d’avant, volume prévu, semaines d’affilée, sports, jours avant l’objectif), avec la méthode et le style du coach. Le coach corrige, puis « Mettre dans la conversation » : le texte arrive dans le champ et ne part qu’avec « Envoyer ». Mois proposé : le précédent jusqu’au 10, sinon le mois en cours. Journal `ai_suggestions` (module summary, `kind: month-report`), sans nom.
- **Voix du coach.** Déjà en place : la réponse à un retour et à un message reçoivent la méthode du coach (philosophie, style, règles). Rien de plus à coder.
- **Écart au plan.** Pas de brouillons « préparés d’avance » sans demande du coach : le fondateur n’en veut pas (8 décembre). Ni Strava (volumes réalisés exclus), ni point de la semaine, ni texte. Couvert par la notice v8 (faits d’entraînement, référence anonyme). Pas de migration.
- **Vérifié.** Typecheck ; tests domaine et serveur (droits, contrat, journal sans nom, mois vide sans appel, mois à venir refusé, rien d’envoyé) ; parcours `bilan-du-mois` à 1440 et 390 px. **Non vérifié** : en ligne ; avec la vraie IA.

## Pour ETAT.md après la fusion

- Fait et en ligne : bilan du mois rédigé par l’IA dans la voix du coach (onglet Progression), relu puis mis dans la conversation, envoyé par le coach seul (décision 2026-12-08-bilan-du-mois).
- En cours et à suivre : tranche 12, budget IA par élève.
