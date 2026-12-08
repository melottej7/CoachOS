# Assistant qui agit, avec avant et après à valider · 2026-12-08

- **Problème ou demande.** Tranche 10 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : grouper en une phrase les petits changements (« décale… », « allège… », « retire… ») au lieu d’ouvrir chaque séance.
- **Décision.** Nouvel outil de l’assistant `proposerChangement` (séance lue avec `lireSemaine`, décaler à une date, alléger de 10 à 50 %, retirer ; dix au plus). Le serveur relit chaque séance (droits du coach, ni faite, ni passée, ni annulée) et calcule l’avant et l’après ; « Demander à CoachOS » les affiche, cochés, avec « Valider ». Validé : nouvelles révisions, séances déjà publiées republiées (l’élève prévenu une fois), demande notée appliquée dans `ai_suggestions` (`kind: assistant`) donc visible au journal de l’IA et annulable 7 jours. Refus si la séance a changé depuis la proposition. Consigne `assistant-v2`.
- **Confidentialité.** Rien de nouveau ne part vers l’IA : elle lisait déjà la semaine par références (S1, E1).
- **Vérifié.** Typecheck ; tests serveur (alléger : proposé sans rien changer, refus d’un changement non proposé, droits, appliqué une fois, journal, annulé ; décaler ; proposition périmée refusée) ; tests de l’assistant existants ; contrat ; parcours `assistant-agit` (390 puis 1440 px) et `ia-assistant`. **Non vérifié** : avec la vraie IA, en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : l’assistant propose de décaler, alléger ou retirer des séances ; le coach valide l’avant et l’après ; journalisé et annulable (décision 2026-12-08-assistant-qui-agit).
- En cours et à suivre : tranche 11, réponses dans sa voix et bilan mensuel.
